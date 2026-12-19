// Aufgaben am Wohnobjekt oder an einer Wohnung (genau ein Ort, nach dem Anlegen fest). Optional ein Mietverhältnis
// (nur bei Wohnungen, nur eines dieser Wohnung), ein zuständiger Kontakt (nur ein Kontakt des Wohnobjekts) und die
// E-Mail als Anlass. Lesen ab VIEWER, Anlegen, Ändern und Statuswechsel ab EDITOR, Löschen als Unterangabe
// (Web-Sitzung ab EDITOR, nie über Keys). Für Mieter nicht sichtbar.

import type { Prisma } from "@/generated/prisma/client";
import { erledigtAmNach } from "@/lib/aufgaben";
import { heute as heuteBerechnen } from "@/lib/datum";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { type AufgabenFilter, aufgabenBedingung } from "./aufgaben-filter";
import { aufgabeSchema, aufgabenStatusSchema, type AufgabeDaten } from "./aufgaben-schemata";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

export type { AufgabenFilter } from "./aufgaben-filter";

const UNBEKANNT = "Diese Aufgabe gibt es nicht.";
export const PRO_SEITE = 50;
export const MELDUNG_MV_FREMD = "Dieses Mietverhältnis gehört nicht zu dieser Wohnung.";
export const MELDUNG_MV_OBJEKT = "Ein Mietverhältnis lässt sich nur bei Aufgaben an einer Wohnung angeben.";
export const MELDUNG_KONTAKT_FREMD = "Zuständig kann nur ein Kontakt dieses Wohnobjekts sein.";
export const MELDUNG_EMAIL_UNBEKANNT = "Diese E-Mail gibt es nicht.";

const MIT_BEZUG = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  mietverhaeltnis: { select: { id: true, beginn: true, mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } } } },
  kontakt: { select: { id: true, name: true, firma: true, rolle: true } },
  email: { select: { id: true, betreff: true } },
} satisfies Prisma.AufgabeInclude;

/** Fälligste zuerst (ohne Datum zuletzt), dann dringendste, dann älteste. */
const REIHENFOLGE: Prisma.AufgabeOrderByWithRelationInput[] = [
  { faelligAm: { sort: "asc", nulls: "last" } },
  { prioritaet: "desc" },
  { erstelltAm: "asc" },
];

/** Aufgaben nach Filter, seitenweise. */
export async function listeAufgaben(akteur: Akteur, f: AufgabenFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) await pruefeFinanzOrt(db, f.ort);
  const where = aufgabenBedingung(f, heuteBerechnen());
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = await db.aufgabe.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const seite = Math.min(Math.max(Math.floor(f.seite ?? 1), 1), seiten);
  const eintraege = await db.aufgabe.findMany({ where, include: MIT_BEZUG, orderBy: REIHENFOLGE, skip: (seite - 1) * proSeite, take: proSeite });
  return { eintraege, gesamt, seite, seiten };
}

export async function holeAufgabe(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const a = await db.aufgabe.findUnique({ where: { id }, include: MIT_BEZUG });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  return a;
}

/** Wohnobjekt eines Orts (bei einer Wohnung das Wohnobjekt, zu dem sie gehört). */
async function objektVon(tx: Tx | typeof db, ort: FinanzOrt): Promise<string | null> {
  if (ort.art === "wohnobjekt") return ort.id;
  const w = await tx.wohnung.findUnique({ where: { id: ort.id }, select: { wohnobjektId: true } });
  return w?.wohnobjektId ?? null;
}

/** Prüft Mietverhältnis, Kontakt und E-Mail gegen den Ort; unbekannte Ids gelten als „gehört nicht dazu“. */
async function pruefeBezuege(tx: Tx, ort: FinanzOrt, daten: AufgabeDaten) {
  if (daten.mietverhaeltnisId) {
    if (ort.art !== "wohnung") throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_OBJEKT });
    const mv = await tx.mietverhaeltnis.findUnique({ where: { id: daten.mietverhaeltnisId }, select: { wohnungId: true } });
    if (mv?.wohnungId !== ort.id) throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_FREMD });
  }
  if (daten.kontaktId) {
    const [k, objektId] = await Promise.all([
      tx.kontakt.findUnique({ where: { id: daten.kontaktId }, select: { wohnobjektId: true } }),
      objektVon(tx, ort),
    ]);
    if (!k?.wohnobjektId || k.wohnobjektId !== objektId) throw new EingabeFehler({ kontaktId: MELDUNG_KONTAKT_FREMD });
  }
  if (daten.emailId) {
    const e = await tx.email.findUnique({ where: { id: daten.emailId }, select: { id: true } });
    if (!e) throw new EingabeFehler({ emailId: MELDUNG_EMAIL_UNBEKANNT });
  }
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeAufgabeAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(aufgabeSchema, eingabe);
  const status = daten.status ?? "OFFEN";
  return db.$transaction(async (tx) => {
    await pruefeFinanzOrt(tx, ort);
    await pruefeBezuege(tx, ort, daten);
    const a = await tx.aufgabe.create({
      data: {
        ...daten,
        status,
        prioritaet: daten.prioritaet ?? "MITTEL",
        erledigtAm: status === "ERLEDIGT" ? heuteBerechnen() : null,
        ...finanzOrtFelder(ort),
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Aufgabe", a.id, {
      ...finanzOrtFelder(ort),
      titel: a.titel,
      status: a.status,
      prioritaet: a.prioritaet,
      ...(a.emailId ? { emailId: a.emailId } : {}),
    });
    return a;
  });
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
    await pruefeBezuege(tx, finanzOrtVon(alt), daten);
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
    const alt = await tx.aufgabe.findUnique({ where: { id }, select: { status: true, erledigtAm: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    const neu = status!;
    const { count } = await tx.aufgabe.updateMany({
      where: { id, version },
      data: { status: neu, erledigtAm: erledigtAmNach(alt, neu, heuteBerechnen()), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.aufgabe.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "status", "Aufgabe", id, { von: alt.status, nach: neu });
    return tx.aufgabe.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheAufgabe(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const a = await tx.aufgabe.findUnique({ where: { id } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.aufgabe.delete({ where: { id } });
    const ort = finanzOrtVon(a);
    await auditEintrag(tx, akteur, "loeschen", "Aufgabe", id, { ...finanzOrtFelder(ort), titel: a.titel });
    return ort;
  });
}

/**
 * Auswahl für den Dialog: Orte, Mietverhältnisse je Wohnung, Kontakte je Wohnobjekt. Mit `ort` nur dieser Ort
 * (bei einer Wohnung zusätzlich die Kontakte ihres Wohnobjekts).
 */
export async function aufgabenAuswahl(akteur: Akteur, ort?: FinanzOrt) {
  verlangeLesen(akteur);
  const objektId = ort ? await objektVon(db, ort) : undefined;
  if (ort && !objektId) throw new NichtGefundenFehler("Diesen Ort gibt es nicht.");
  const [objekte, wohnungen, mvs, kontakte] = await Promise.all([
    ort?.art === "wohnung"
      ? Promise.resolve([])
      : db.wohnobjekt.findMany({ where: ort ? { id: ort.id } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.wohnung.findMany({
          where: ort ? { id: ort.id } : {},
          select: { id: true, bezeichnung: true, wohnobjektId: true, wohnobjekt: { select: { name: true } } },
          orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
        }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.mietverhaeltnis.findMany({
          where: ort ? { wohnungId: ort.id } : {},
          select: { id: true, wohnungId: true, beginn: true, ende: true, mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } } },
          orderBy: { beginn: "desc" },
        }),
    db.kontakt.findMany({
      where: objektId ? { wohnobjektId: objektId } : { wohnobjektId: { not: null } },
      select: { id: true, wohnobjektId: true, name: true, firma: true, rolle: true },
      orderBy: [{ rolle: "asc" }, { name: "asc" }],
    }),
  ]);
  return { objekte, wohnungen, mvs, kontakte };
}

export type AufgabenAuswahl = Awaited<ReturnType<typeof aufgabenAuswahl>>;

/**
 * Vorbelegung für „Aufgabe aus dieser E-Mail“: Titel aus dem Betreff, Ort aus der Zuordnung (Mietverhältnis →
 * seine Wohnung und das Mietverhältnis; Abrechnung → ihre Wohnung), dazu `emailId`.
 */
export async function aufgabenVorlageAusEmail(akteur: Akteur, emailId: string) {
  verlangeLesen(akteur);
  const e = await db.email.findUnique({
    where: { id: emailId },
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
