// Aufgaben am Wohnobjekt oder an einer Wohnung (genau ein Ort, nach dem Anlegen fest). Optional ein Mietverhältnis
// (nur bei Wohnungen, nur eines dieser Wohnung), ein zuständiger Kontakt (dem Wohnobjekt zugeordnet oder allgemein) und die
// E-Mail als Anlass. Lesen ab VIEWER, Anlegen, Ändern und Statuswechsel ab EDITOR, Löschen als Unterangabe
// (Web-Sitzung ab EDITOR, nie über Keys). Für Mieter nicht sichtbar.

import { auswahlObjektBedingung, auswahlWohnungBedingung } from "@/server/access/bestand";
import type { Prisma } from "@/generated/prisma/client";
import { erledigtAmNach } from "@/lib/aufgaben";
import { heute as heuteBerechnen } from "@/lib/datum";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  ALLGEMEINER_KONTAKT,
  anWohnungBedingung,
  dokumentBedingung,
  emailBedingung,
  kontaktBedingung,
  kontaktObjektBedingung,
  ladeSicht,
  objektEintraegeBedingung,
  objektOderWohnungBedingung,
  undBereich,
  verlangeOrt,
  wohnungBedingung,
  type Sicht,
} from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { fuehreAufgabenHinweisNachInTx } from "@/server/erinnerungen/aufgabe-status";
import { waehlbarAmObjekt } from "@/server/kontakte/zuordnung";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { type AufgabenFilter, aufgabenBedingung } from "./aufgaben-filter";
import { aufgabeSchema, aufgabenStatusSchema, type AufgabeDaten } from "./aufgaben-schemata";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, type FinanzOrt, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { seitenLage } from "./blatt";
import { verknuepfeMitAufgabeInTx } from "./emails";

export type { AufgabenFilter } from "./aufgaben-filter";

const UNBEKANNT = "Diese Aufgabe gibt es nicht.";
export const PRO_SEITE = 50;
export const MELDUNG_MV_FREMD = "Dieses Mietverhältnis gehört nicht zu dieser Einheit.";
export const MELDUNG_MV_OBJEKT = "Ein Mietverhältnis lässt sich nur bei Aufgaben an einer Einheit angeben.";
export const MELDUNG_KONTAKT_FREMD = "Zuständig kann nur ein Kontakt dieses Wohnobjekts oder ein allgemeiner Kontakt sein.";
export const MELDUNG_EMAIL_UNBEKANNT = "Diese E-Mail gibt es nicht.";

const MIT_BEZUG = (s: Sicht) => ({
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  mietverhaeltnis: { select: { id: true, beginn: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } },
  kontakt: { select: { id: true, name: true, firma: true, rolle: true } },
  email: { select: { id: true, betreff: true } },
  // Paket „vorgang“: zugeordnete E-Mails und Dokumente, soweit die Person sie sehen darf
  _count: { select: { emails: { where: emailBedingung(s) }, dokumente: { where: dokumentBedingung(s) } } },
}) satisfies Prisma.AufgabeInclude;

/** Fälligste zuerst (ohne Datum zuletzt), dann dringendste, dann älteste. */
const REIHENFOLGE: Prisma.AufgabeOrderByWithRelationInput[] = [
  { faelligAm: { sort: "asc", nulls: "last" } },
  { prioritaet: "desc" },
  { erstelltAm: "asc" },
  { id: "asc" },
];


/**
 * Eingeschränkte Sicht (Paket „zugang“): Zuständiger Kontakt (am Wohnobjekt) und Anlass-E-Mail können außerhalb des
 * Bereichs liegen (Einheit in einem fremden Objekt, umgehängte E-Mail) – dann ohne Verweis.
 */
async function ohneFremdeBezuege<T extends { kontakt: { id: string } | null; email: { id: string } | null }>(s: Sicht, liste: T[]): Promise<T[]> {
  if (!s.bereich) return liste;
  const kIds = liste.map((a) => a.kontakt?.id).filter((x): x is string => !!x);
  const eIds = liste.map((a) => a.email?.id).filter((x): x is string => !!x);
  const [k, e] = await Promise.all([
    kIds.length ? db.kontakt.findMany({ where: undBereich({ id: { in: kIds } }, kontaktBedingung(s)), select: { id: true } }) : [],
    eIds.length ? db.email.findMany({ where: undBereich({ id: { in: eIds } }, emailBedingung(s)), select: { id: true } }) : [],
  ]);
  const kOk = new Set(k.map((x) => x.id));
  const eOk = new Set(e.map((x) => x.id));
  return liste.map((a) => ({
    ...a,
    kontakt: a.kontakt && kOk.has(a.kontakt.id) ? a.kontakt : null,
    email: a.email && eOk.has(a.email.id) ? a.email : null,
  }));
}

/** Aufgaben nach Filter, seitenweise. */
export async function listeAufgaben(akteur: Akteur, f: AufgabenFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) {
    await verlangeFinanzOrt(akteur, f.ort, "lesen");
  }
  if (f.mietverhaeltnisId) await verlangeOrt(akteur, { mietverhaeltnisId: f.mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  const s = await ladeSicht(akteur);
  const where = undBereich(aufgabenBedingung(f, heuteBerechnen()), objektOderWohnungBedingung(s));
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = await db.aufgabe.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const eintraege = await db.aufgabe.findMany({ where, include: MIT_BEZUG(s), orderBy: REIHENFOLGE, skip: ab, take: proSeite });
  return { eintraege: await ohneFremdeBezuege(s, eintraege), gesamt, seite, seiten, ab, proSeite };
}

export async function holeAufgabe(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const a = await db.aufgabe.findUnique({ where: { id }, include: MIT_BEZUG(s) });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, a, "lesen", UNBEKANNT);
  return (await ohneFremdeBezuege(s, [a]))[0];
}

/** Wohnobjekt eines Orts (bei einer Wohnung das Wohnobjekt, zu dem sie gehört). */
async function objektVon(tx: Tx | typeof db, ort: FinanzOrt): Promise<string | null> {
  if (ort.art === "wohnobjekt") return ort.id;
  const w = await tx.wohnung.findUnique({ where: { id: ort.id }, select: { wohnobjektId: true } });
  return w?.wohnobjektId ?? null;
}

/**
 * Prüft Mietverhältnis, Kontakt und E-Mail gegen den Ort; unbekannte Ids gelten als „gehört nicht dazu“. Der bisherige
 * Kontakt (`altKontaktId`) bleibt erlaubt, auch wenn er dem Objekt inzwischen nicht mehr zugeordnet ist.
 */
async function pruefeBezuege(tx: Tx, akteur: Akteur, ort: FinanzOrt, daten: AufgabeDaten, altKontaktId: string | null = null) {
  const s = await ladeSicht(akteur);
  if (daten.mietverhaeltnisId) {
    if (ort.art !== "wohnung") throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_OBJEKT });
    const mv = await tx.mietverhaeltnis.findUnique({ where: { id: daten.mietverhaeltnisId }, select: { wohnungId: true } });
    if (mv?.wohnungId !== ort.id) throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_FREMD });
  }
  if (daten.kontaktId && daten.kontaktId !== altKontaktId) {
    // nacheinander: Eine Transaktion hat nur eine Verbindung (pg 9 lehnt gleichzeitige Abfragen darauf ab)
    const objektId = await objektVon(tx, ort);
    const k = objektId && (await tx.kontakt.findFirst({ where: undBereich<Prisma.KontaktWhereInput>({ AND: [{ id: daten.kontaktId }, waehlbarAmObjekt(objektId)] }, kontaktBedingung(s)), select: { id: true } }));
    if (!k) throw new EingabeFehler({ kontaktId: MELDUNG_KONTAKT_FREMD });
  }
  if (daten.emailId) {
    const e = await tx.email.findFirst({ where: undBereich({ id: daten.emailId }, emailBedingung(s)), select: { id: true } });
    if (!e) throw new EingabeFehler({ emailId: MELDUNG_EMAIL_UNBEKANNT });
  }
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeAufgabeAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(aufgabeSchema, eingabe);
  const status = daten.status ?? "OFFEN";
  await verlangeFinanzOrt(akteur, ort, "aendern");
  return db.$transaction((tx) => legeAufgabeAnInTx(tx, akteur, ort, { ...daten, status }));
}

/** Aufgabe zum Auszug (Paket „kuendigung“): Schritt und Vorgang, aus dem sie entstand. */
export interface AuszugVerweis {
  auszugSchritt: string;
  kuendigungId: string | null;
  aufhebungsvertragId: string | null;
}

/** Aufgabe eines Interessenten bzw. zum Einzug (Paket „interessenten“). */
export type AufgabenVerweis = AuszugVerweis | { interessentId: string } | { einzugSchritt: string };

/** Anlegen in der Transaktion des Aufrufers, der den Ort geprüft hat (Paket „kuendigung“: mehrere Aufgaben auf einmal). */
export async function legeAufgabeAnInTx(tx: Tx, akteur: Akteur, ort: FinanzOrt, daten: AufgabeDaten, verweis?: AufgabenVerweis) {
  verlangeSchreiben(akteur);
  const status = daten.status ?? "OFFEN";
  await pruefeFinanzOrt(tx, ort);
  await pruefeBezuege(tx, akteur, ort, daten);
  const a = await tx.aufgabe.create({
    data: {
      ...daten,
      status,
      prioritaet: daten.prioritaet ?? "MITTEL",
      erledigtAm: status === "ERLEDIGT" ? heuteBerechnen() : null,
      ...finanzOrtFelder(ort),
      ...verweis,
    },
  });
  await auditEintrag(tx, akteur, "anlegen", "Aufgabe", a.id, {
    ...finanzOrtFelder(ort),
    titel: a.titel,
    status: a.status,
    prioritaet: a.prioritaet,
    ...(a.emailId ? { emailId: a.emailId } : {}),
    ...verweis,
  });
  if (a.emailId) await verknuepfeMitAufgabeInTx(tx, akteur, a.emailId, a.id);
  return a;
}

/**
 * Ersetzt alle Felder außer dem Ort; Mietverhältnis, Kontakt und E-Mail werden gegen den gespeicherten Ort geprüft.
 * Leerer Status bzw. leere Priorität lassen den gespeicherten Wert. `erledigtAm` folgt dem Status.
 */
export async function aendereAufgabe(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(aufgabeSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.aufgabe.findUnique({ where: { id } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    await pruefeBezuege(tx, akteur, finanzOrtVon(alt), daten, alt.kontaktId);
    const status = daten.status ?? alt.status;
    const { count } = await tx.aufgabe.updateMany({
      where: { id, version },
      data: {
        ...daten,
        status,
        prioritaet: daten.prioritaet ?? alt.prioritaet,
        erledigtAm: erledigtAmNach(alt, status, heuteBerechnen()),
        version: { increment: 1 },
      },
    });
    await pruefeAktualisiert(count, () => tx.aufgabe.findUnique({ where: { id } }), UNBEKANNT);
    await fuehreAufgabenHinweisNachInTx(tx, alt, { status, faelligAm: daten.faelligAm === undefined ? alt.faelligAm : daten.faelligAm });
    await auditEintrag(tx, akteur, "aendern", "Aufgabe", id, {
      felder: Object.keys(daten),
      ...(status !== alt.status ? { von: alt.status, nach: status } : {}),
    });
    return tx.aufgabe.findUniqueOrThrow({ where: { id } });
  });
}

/** Nur den Status wechseln (z. B. direkt in der Liste); setzt bzw. leert `erledigtAm`. */
export async function setzeAufgabenStatus(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { status } = pruefe(aufgabenStatusSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.aufgabe.findUnique({ where: { id }, select: { id: true, status: true, faelligAm: true, erledigtAm: true, wohnobjektId: true, wohnungId: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    const neu = status!;
    const { count } = await tx.aufgabe.updateMany({
      where: { id, version },
      data: { status: neu, erledigtAm: erledigtAmNach(alt, neu, heuteBerechnen()), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.aufgabe.findUnique({ where: { id } }), UNBEKANNT);
    await fuehreAufgabenHinweisNachInTx(tx, alt, { status: neu, faelligAm: alt.faelligAm });
    await auditEintrag(tx, akteur, "status", "Aufgabe", id, { von: alt.status, nach: neu });
    return tx.aufgabe.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheAufgabe(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const a = await tx.aufgabe.findUnique({ where: { id } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, a, "aendern", UNBEKANNT);
    await tx.aufgabe.delete({ where: { id } });
    const ort = finanzOrtVon(a);
    await auditEintrag(tx, akteur, "loeschen", "Aufgabe", id, { ...finanzOrtFelder(ort), titel: a.titel });
    return ort;
  });
}

/**
 * Auswahl für den Dialog: Orte, Mietverhältnisse je Wohnung, Kontakte je Wohnobjekt und die allgemeinen. Mit `ort` nur
 * dieser Ort (bei einer Wohnung zusätzlich die Kontakte ihres Wohnobjekts).
 */
export async function aufgabenAuswahl(akteur: Akteur, ort?: FinanzOrt, optionen: { auchKandidaten?: boolean } = {}) {
  verlangeLesen(akteur);
  const objektId = ort ? await objektVon(db, ort) : undefined;
  if (ort && !objektId) throw new NichtGefundenFehler("Diesen Ort gibt es nicht.");
  if (ort) await verlangeOrt(akteur, finanzOrtFelder(ort), "lesen", "Diesen Ort gibt es nicht.");
  const s = await ladeSicht(akteur);
  // Paket „kaufrechner“: ohne Ort nur Bestand, mit „auch Kandidaten“ zusätzlich die Kaufkandidaten.
  const auch = optionen.auchKandidaten === true;
  const [objekte, wohnungen, mvs, kontakteRoh] = await Promise.all([
    ort?.art === "wohnung"
      ? Promise.resolve([])
      : db.wohnobjekt.findMany({ where: undBereich(ort ? { id: ort.id } : auswahlObjektBedingung(auch), objektEintraegeBedingung(s)), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.wohnung.findMany({
          where: undBereich(ort ? { id: ort.id } : auswahlWohnungBedingung(auch), wohnungBedingung(s)),
          select: { id: true, bezeichnung: true, wohnobjektId: true, wohnobjekt: { select: { name: true } } },
          orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
        }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.mietverhaeltnis.findMany({
          where: undBereich(ort ? { wohnungId: ort.id } : { wohnung: auswahlWohnungBedingung(auch) }, anWohnungBedingung(s)),
          select: { id: true, wohnungId: true, beginn: true, ende: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
          orderBy: { beginn: "desc" },
        }),
    db.kontakt.findMany({
      where: undBereich<Prisma.KontaktWhereInput>(
        objektId ? waehlbarAmObjekt(objektId) : { OR: [{ objekte: { some: { wohnobjekt: auswahlObjektBedingung(auch) } } }, ALLGEMEINER_KONTAKT] },
        kontaktBedingung(s),
      ),
      select: { id: true, fuerAlleObjekte: true, name: true, firma: true, rolle: true, objekte: { where: kontaktObjektBedingung(s), select: { wohnobjektId: true } } },
      orderBy: [{ rolle: "asc" }, { name: "asc" }, { id: "asc" }],
    }),
  ]);
  const kontakte = kontakteRoh.map(({ fuerAlleObjekte, objekte: an, ...k }) => ({ ...k, allgemein: fuerAlleObjekte, wohnobjektIds: an.map((o) => o.wohnobjektId) }));
  return { objekte, wohnungen, mvs, kontakte };
}

export type AufgabenAuswahl = Awaited<ReturnType<typeof aufgabenAuswahl>>;

/**
 * Vorbelegung für „Aufgabe aus dieser E-Mail“: Titel aus dem Betreff, Ort aus der Zuordnung (Mietverhältnis →
 * seine Wohnung und das Mietverhältnis; Abrechnung → ihre Wohnung), dazu `emailId`.
 */
export async function aufgabenVorlageAusEmail(akteur: Akteur, emailId: string) {
  verlangeLesen(akteur);
  const e = await db.email.findFirst({
    where: undBereich({ id: emailId }, emailBedingung(await ladeSicht(akteur))),
    select: {
      id: true,
      betreff: true,
      wohnobjektId: true,
      wohnungId: true,
      mietverhaeltnis: { select: { id: true, wohnungId: true } },
      abrechnung: { select: { wohnungId: true, mietverhaeltnisId: true } },
    },
  });
  if (!e) throw new NichtGefundenFehler(MELDUNG_EMAIL_UNBEKANNT);
  const wohnungId = e.wohnungId ?? e.mietverhaeltnis?.wohnungId ?? e.abrechnung?.wohnungId ?? null;
  const ort = e.wohnobjektId ? `wohnobjekt:${e.wohnobjektId}` : wohnungId ? `wohnung:${wohnungId}` : "";
  const mietverhaeltnisId = e.mietverhaeltnis?.id ?? e.abrechnung?.mietverhaeltnisId ?? "";
  return { titel: (e.betreff.trim() || "Aufgabe aus E-Mail").slice(0, 200), ort, mietverhaeltnisId, emailId: e.id };
}
