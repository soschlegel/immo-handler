// E-Mails (aus Gmail abgerufen): lesen ab VIEWER, von Hand zuordnen ab EDITOR, löschen nur ADMIN.
// Betreff, Absender und Text sind fremde Inhalte; sie werden nur als Text gespeichert und angezeigt.

import type { Prisma } from "@/generated/prisma/client";
import { hatOrtAngabe, leseOrt, ORT_FELD, ortFelder, ortVon, type Ort, type OrtFelder } from "@/lib/dokument-ort";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  dokumentBedingung as dokumentImBereich,
  emailBedingung as emailImBereich,
  hausverwaltungBedingung,
  istEingeschraenkt,
  kontaktBedingung,
  ladeSicht,
  undBereich,
  verlangeOrt,
  verlangeTreffer,
  type OrtRecht,
  type Sicht,
} from "@/server/access/sicht";
import { leseVermerke, vermerkGrundOhneTitel, type AnhangVermerk } from "@/lib/email-vermerke";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { JOB_KI_AUSWERTUNG, JOB_TEXT_AUSLESEN } from "@/server/jobs/warteschlange";
import { raeumeDateiAuf } from "./dokumente";
import { pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diese E-Mail gibt es nicht.";
export const PRO_SEITE = 25;

const KEIN_ORT = { wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null, abrechnungId: null } as const;

/** Ort einer E-Mail für Listen: Wohnobjekt, Wohnung, Mietverhältnis (mit Mietern), Abrechnung. */
const ORT_AUSWAHL = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } },
  mietverhaeltnis: {
    select: {
      id: true,
      wohnung: { select: { id: true, bezeichnung: true } },
      mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
    },
  },
  abrechnung: { select: { id: true, art: true, jahr: true, wohnung: { select: { bezeichnung: true } } } },
  hausverwaltung: { select: { id: true, name: true } },
} as const;

const LISTEN_FELDER = {
  id: true,
  datum: true,
  von: true,
  vonAdresse: true,
  betreff: true,
  zuordnungVonHand: true,
  ...ORT_AUSWAHL,
  _count: { select: { anhaenge: true } },
} as const;

export interface EmailFilter {
  /** true: nur nicht zugeordnete, false: nur zugeordnete */
  nichtZugeordnet?: boolean;
  /** Ort; bei einer Wohnung zählen auch die Mails ihrer Mietverhältnisse (nicht die des Wohnobjekts). */
  ort?: Ort | null;
  absender?: string;
  /** Datum ab (einschließlich) bzw. bis (einschließlich, ganzer Tag) */
  von?: Date | null;
  bis?: Date | null;
  /** Freitext: Betreff oder Absender (ILIKE) */
  q?: string;
  seite?: number;
  proSeite?: number;
  /** statt `seite`: ab diesem Eintrag (REST und MCP blättern mit offset) */
  offset?: number;
}

/** ILIKE-Suche; % und _ gelten als Zeichen, nicht als Platzhalter. */
function enthaelt(text: string): Prisma.StringFilter {
  return { contains: text.slice(0, 200).replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
}

export function emailBedingung(f: EmailFilter): Prisma.EmailWhereInput {
  const und: Prisma.EmailWhereInput[] = [];
  if (f.nichtZugeordnet === true) und.push(KEIN_ORT);
  if (f.nichtZugeordnet === false) {
    und.push({ OR: [{ wohnobjektId: { not: null } }, { wohnungId: { not: null } }, { mietverhaeltnisId: { not: null } }, { abrechnungId: { not: null } }] });
  }
  if (f.ort) {
    if (f.ort.art === "wohnung") und.push({ OR: [{ wohnungId: f.ort.id }, { mietverhaeltnis: { wohnungId: f.ort.id } }] });
    else und.push({ [ORT_FELD[f.ort.art]]: f.ort.id } as Prisma.EmailWhereInput);
  }
  if (f.absender?.trim()) und.push({ von: enthaelt(f.absender.trim()) });
  if (f.q?.trim()) und.push({ OR: [{ betreff: enthaelt(f.q.trim()) }, { von: enthaelt(f.q.trim()) }] });
  if (f.von) und.push({ datum: { gte: f.von } });
  if (f.bis) und.push({ datum: { lt: new Date(f.bis.getTime() + 24 * 60 * 60 * 1000) } });
  return und.length ? { AND: und } : {};
}

/** Eingeschränkte Sicht (Paket „zugang“): E-Mail mit diesem Recht im Bereich, sonst 404 bzw. 403. */
function verlangeEmail(akteur: Akteur, id: string, recht: OrtRecht) {
  return verlangeTreffer(akteur, recht, (s, r) => db.email.count({ where: undBereich({ id }, emailImBereich(s, r)) }), UNBEKANNT);
}

/** Eingeschränkte Sicht: erkannte Hausverwaltungen nur nennen, wenn sie im Bereich sichtbar sind. */
async function ohneFremdeHausverwaltung<T extends { hausverwaltung: { id: string; name: string } | null }>(s: Sicht, liste: T[]): Promise<T[]> {
  if (!s.bereich) return liste;
  const ids = [...new Set(liste.map((e) => e.hausverwaltung?.id).filter((x): x is string => !!x))];
  if (ids.length === 0) return liste;
  const sichtbar = new Set(
    (await db.hausverwaltung.findMany({ where: undBereich({ id: { in: ids } }, hausverwaltungBedingung(s)), select: { id: true } })).map((h) => h.id),
  );
  return liste.map((e) => (e.hausverwaltung && !sichtbar.has(e.hausverwaltung.id) ? { ...e, hausverwaltung: null } : e));
}

export async function listeEmails(akteur: Akteur, f: EmailFilter = {}) {
  verlangeLesen(akteur);
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const s = await ladeSicht(akteur);
  if (f.ort) await verlangeOrt(akteur, ortFelder(f.ort), "lesen", "Diesen Ort gibt es nicht.");
  const where = undBereich(emailBedingung(f), emailImBereich(s));
  const gesamt = await db.email.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const seite = Math.min(Math.max(Math.floor(f.seite ?? 1), 1), seiten);
  const eintraege = await db.email.findMany({
    where,
    select: LISTEN_FELDER,
    orderBy: [{ datum: "desc" }, { id: "asc" }],
    skip: f.offset !== undefined ? Math.max(Math.floor(f.offset), 0) : (seite - 1) * proSeite,
    take: proSeite,
  });
  return { eintraege: await ohneFremdeHausverwaltung(s, eintraege), gesamt, seite, seiten };
}

export type EmailListenEintrag = Awaited<ReturnType<typeof listeEmails>>["eintraege"][number];

/** Die neuesten E-Mails (Karte auf der Übersicht). */
export async function neuesteEmails(akteur: Akteur, anzahl = 5) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const bereich = emailImBereich(s);
  const [eintraege, nichtZugeordnet] = await Promise.all([
    db.email.findMany({ where: bereich, select: LISTEN_FELDER, orderBy: [{ datum: "desc" }, { id: "asc" }], take: anzahl }),
    db.email.count({ where: undBereich<Prisma.EmailWhereInput>(KEIN_ORT, bereich) }),
  ]);
  return { eintraege: await ohneFremdeHausverwaltung(s, eintraege), nichtZugeordnet };
}

export async function holeEmail(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeEmail(akteur, id, "lesen");
  const s = await ladeSicht(akteur);
  const e = await db.email.findUnique({
    where: { id },
    include: {
      ...ORT_AUSWAHL,
      kontakt: { select: { id: true, name: true, firma: true, wohnobjektId: true, mietverhaeltnisId: true } },
      anhaenge: {
        // Eingeschränkte Sicht: umgehängte Anhänge an fremden Orten bleiben verborgen.
        where: dokumentImBereich(s),
        select: {
          id: true,
          titel: true,
          kategorie: true,
          datum: true,
          dateiname: true,
          mimeTyp: true,
          groesse: true,
          kiStatus: true,
          erstelltAm: true,
        },
        orderBy: { erstelltAm: "asc" },
      },
    },
  });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  const [mitHv] = await ohneFremdeHausverwaltung(s, [e]);
  const kontaktSichtbar =
    !e.kontakt || !s.bereich || (await db.kontakt.count({ where: undBereich({ id: e.kontakt.id }, kontaktBedingung(s)) })) > 0;
  return {
    ...mitHv,
    kontakt: kontaktSichtbar ? e.kontakt : null,
    uebersprungeneAnhaenge: await mitVerweisen(s, leseVermerke(e.uebersprungeneAnhaenge)),
  };
}

/**
 * Vermerke mit dem verwiesenen Dokument (Titel); gelöschte (und außerhalb des Bereichs liegende) Dokumente → null.
 * Ältere Vermerke nennen den Titel im Text: für eingeschränkte Leser ohne ihn (Regel „Verweise nur im Bereich“).
 */
async function mitVerweisen(s: Sicht, roh: AnhangVermerk[]) {
  const vermerke = s.bereich ? roh.map((v) => ({ ...v, grund: vermerkGrundOhneTitel(v.grund) })) : roh;
  const ids = [...new Set(vermerke.map((v) => v.dokumentId).filter((x): x is string => x !== null))];
  const docs = ids.length
    ? await db.dokument.findMany({ where: undBereich({ id: { in: ids } }, dokumentImBereich(s)), select: { id: true, titel: true } })
    : [];
  const nachId = new Map(docs.map((d) => [d.id, d]));
  return vermerke.map((v) => ({ ...v, dokument: v.dokumentId ? (nachId.get(v.dokumentId) ?? null) : null }));
}

function gleicherOrt(a: Ort | null, b: Ort | null): boolean {
  return a === null ? b === null : b !== null && a.art === b.art && a.id === b.id;
}

/**
 * Hängt die Anhänge einer E-Mail mit um: Dokumente, die noch am bisherigen Ort der E-Mail (oder nur an der E-Mail)
 * hängen, kommen an den neuen Ort. Von Hand umgehängte Anhänge bleiben, wo sie sind.
 */
export async function haengeAnhaengeUm(tx: Tx, emailId: string, alt: Ort | null, neu: Ort | null): Promise<number> {
  if (gleicherOrt(alt, neu)) return 0;
  const where: Prisma.DokumentWhereInput = { emailId, ...(alt ? ortFelder(alt) : KEIN_ORT) };
  const { count } = await tx.dokument.updateMany({
    where,
    data: { ...(neu ? ortFelder(neu) : KEIN_ORT), version: { increment: 1 } },
  });
  return count;
}

async function pruefeOrt(tx: Tx, ort: Ort): Promise<void> {
  const where = { where: { id: ort.id }, select: { id: true } } as const;
  const da =
    ort.art === "wohnobjekt"
      ? await tx.wohnobjekt.findUnique(where)
      : ort.art === "wohnung"
        ? await tx.wohnung.findUnique(where)
        : ort.art === "mietverhaeltnis"
          ? await tx.mietverhaeltnis.findUnique(where)
          : await tx.abrechnung.findUnique(where);
  if (!da) throw new NichtGefundenFehler("Diesen Ort gibt es nicht.");
}

/**
 * Von Hand zuordnen (ab EDITOR): `ort` = „art:id“ oder leer für „nicht zugeordnet“. Die Zuordnung gilt danach als
 * von Hand gesetzt; kein späterer Lauf und keine Regel ändert sie.
 */
export async function ordneEmailZu(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const roh = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  let ort: Ort | null = null;
  if (hatOrtAngabe(roh)) {
    ort = leseOrt(roh);
    if (!ort) throw new EingabeFehler({ ort: "Bitte einen Ort wählen." });
  }
  // Quelle und Ziel im Bereich mit Änderungsrecht (eingeschränkte Sicht). „Nicht zugeordnet“ als Ziel nur für
  // E-Mails der eigenen Verbindung (sonst verschwände die Mail aus dem Bereich in den fremder Personen).
  await verlangeEmail(akteur, id, "aendern");
  if (ort) await verlangeOrt(akteur, ortFelder(ort), "aendern", "Diesen Ort gibt es nicht.");
  else if (istEingeschraenkt(akteur)) {
    const eigene = await db.email.count({ where: { id, abgerufenVonId: akteur.nutzer.id } });
    if (eigene === 0) throw new EingabeFehler({ ort: "Bitte einen Ort wählen." });
  }
  return db.$transaction(async (tx) => {
    const alt = await tx.email.findUnique({ where: { id } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    if (ort) await pruefeOrt(tx, ort);
    const felder: OrtFelder = ort ? ortFelder(ort) : { ...KEIN_ORT };
    const { count } = await tx.email.updateMany({
      where: { id, version },
      data: { ...felder, zuordnungVonHand: true, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.email.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    const vorher = ortVon(alt);
    const dokumente = await haengeAnhaengeUm(tx, id, vorher, ort);
    await auditEintrag(tx, akteur, "zuordnen", "Email", id, {
      von: vorher ? `${vorher.art}:${vorher.id}` : null,
      nach: ort ? `${ort.art}:${ort.id}` : null,
      dokumente,
    });
    return tx.email.findUniqueOrThrow({ where: { id }, select: { id: true, version: true } });
  });
}

/**
 * Löschen nur ADMIN (eingeschränkte Bearbeiter an eigenen Orten, Zusatzrecht): mit den nur an der E-Mail hängenden
 * Dokumenten; zugeordnete Dokumente bleiben.
 */
export async function loescheEmail(akteur: Akteur, id: string) {
  if (istEingeschraenkt(akteur)) await verlangeEmail(akteur, id, "zusatz");
  else verlangeVerwalten(akteur);
  const { hashes } = await db.$transaction(async (tx) => {
    const e = await tx.email.findUnique({ where: { id }, select: { id: true, betreff: true, von: true } });
    if (!e) throw new NichtGefundenFehler(UNBEKANNT);
    const nurAnEmail = await tx.dokument.findMany({ where: { emailId: id, ...KEIN_ORT }, select: { id: true, sha256: true } });
    const ids = nurAnEmail.map((d) => d.id);
    await tx.dokument.deleteMany({ where: { id: { in: ids } } });
    await tx.job.deleteMany({
      where: { status: "OFFEN", typ: { in: [JOB_TEXT_AUSLESEN, JOB_KI_AUSWERTUNG] }, OR: ids.map((d) => ({ nutzlast: { path: ["objekt"], equals: d } })) },
    });
    await tx.email.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Email", id, { betreff: e.betreff.slice(0, 200), dokumente: ids.length });
    return { hashes: [...new Set(nurAnEmail.map((d) => d.sha256))] };
  });
  for (const h of hashes) await raeumeDateiAuf(h);
}
