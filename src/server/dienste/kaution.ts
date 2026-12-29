// Kaution am Mietverhältnis (Paket „kaution“): Angaben (Anlage, Bank, Konto), Bewegungen (Einzahlung, Zinsen, Einbehalt,
// Rückzahlung) und der gerechnete Stand. Rechenregeln in src/lib/kaution/regeln.ts. Die Abrechnung beim Auszug mit
// Schreiben steht in ./kaution-abrechnung.ts.
//
// Regeln:
// - Rechte wie am Mietverhältnis: Lesen ab VIEWER im Bereich, Angaben und Bewegungen ab EDITOR (auch per Schreib-Key),
//   Bewegung löschen als Unterangabe. Kaufkandidaten haben keine Kaution (422 beim Schreiben).
// - Bank und Konto stehen wie die Bankverbindung der Eigentümer im Klartext und gehen nie ins AuditLog (nur
//   „hinterlegt“/„keine“); die Suche kennt sie nicht.
// - Kautionsbewegungen sind keine Buchungen: Sie zählen weder im Steuer-Report noch im Mietkonto. Ein Einbehalt für
//   offene Miete bzw. eine Nebenkosten-Nachzahlung erzeugt auf ausdrücklichen Wunsch (`buchungAnlegen`, in der
//   Oberfläche eine Rückfrage) eine Einnahme am Mietverhältnis der Kategorie Miete bzw. Nebenkosten-Abrechnung, damit das
//   Mietkonto ausgeglichen wird; ein Einbehalt für Schäden eine Einnahme „Sonstige“ (steuerrelevant; bitte prüfen).
//   Die Buchung trägt den Betrag, das Datum und den Hinweis „Verrechnung mit der Kaution“.
// - Einbehalt und Rückzahlung höchstens bis zum Guthaben der Kaution (eingezahlt + Zinsen − Einbehalte − Rückzahlungen);
//   geprüft unter einer Sperre auf das Mietverhältnis.
// - Ändern: Datum, Betrag und Text (mit baseVersion); Art und Grund bleiben. Hat ein Einbehalt eine Buchung, bleibt sein
//   Betrag fest (sonst stimmte die Buchung nicht mehr). Löschen lässt eine erzeugte Buchung stehen.

import { z } from "zod";
import { datumZuEingabe, heute } from "@/lib/datum";
import {
  BEWEGUNG_ARTEN,
  EINBEHALT_GRUENDE,
  ersteKaltmiete,
  hoechstbetrag,
  istGeldkaution,
  KAUTION_ANLAGEN,
  kautionRueckstand,
  kautionsStand,
  kautionStatus,
  nochAbzurechnen,
  ratenplan,
  schwelleSicherheit,
  verjaehrungNachRueckgabe,
  type BewegungArt,
  type EinbehaltGrund,
} from "@/lib/kaution/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { ladeSchonfrist } from "@/server/mietkonto/laden";
import { ladeMvImBestand } from "@/server/mietkonto/mv";
import { erledigeAppAufgabenInTx } from "./aufgaben-erledigen";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { legeBuchungAnInTx } from "./buchungen";
import type { BuchungDaten } from "./finanz-schemata";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumPflicht, euroPflicht, jaNeinOpt, optText } from "./schemata";

export const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
const BEWEGUNG_UNBEKANNT = "Diese Kautionsbewegung gibt es nicht.";
export const MELDUNG_UEBER_GUTHABEN = "Der Betrag ist höher als das Guthaben der Kaution.";
export const MELDUNG_BETRAG_MIT_BUCHUNG = "Der Betrag dieses Einbehalts steht in einer Buchung. Bitte den Einbehalt löschen und neu erfassen.";

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

const BEWEGUNG_AUSWAHL = { id: true, datum: true, art: true, betragCent: true, grund: true, text: true, buchungId: true, version: true, erstelltAm: true } as const;

/** Grunddaten zum Rechnen (ohne Rechteprüfung; der Aufrufer prüft). */
export async function ladeKautionsDaten(tx: Pick<Tx, "mietverhaeltnis" | "kautionsbewegung" | "uebergabeprotokoll"> | typeof db, mietverhaeltnisId: string) {
  const mv = await tx.mietverhaeltnis.findUnique({
    where: { id: mietverhaeltnisId },
    select: {
      id: true,
      wohnungId: true,
      beginn: true,
      ende: true,
      kautionCent: true,
      kaltmieteCent: true,
      mietstufen: { select: { gueltigAb: true, kaltmieteCent: true } },
      kaution: { select: { id: true, anlage: true, bank: true, konto: true, notiz: true, abgerechnetAm: true, abrechnungDokumentId: true, version: true } },
      // Paket „kaution2“: ausdrücklich als erledigt markiert (./kaution-erledigung.ts)
      kautionErledigung: { select: { datum: true, grund: true, erstelltAm: true } },
      wohnung: { select: { art: true, wohnobjekt: { select: { status: true } } } },
    },
  });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  const bewegungen = await tx.kautionsbewegung.findMany({ where: { mietverhaeltnisId }, select: BEWEGUNG_AUSWAHL, orderBy: [{ datum: "asc" }, { erstelltAm: "asc" }, { id: "asc" }] });
  const auszug = await tx.uebergabeprotokoll.findFirst({
    where: { mietverhaeltnisId, art: "AUSZUG" },
    select: { id: true, datum: true, status: true, raeume: true },
    orderBy: [{ status: "desc" }, { datum: "desc" }, { id: "asc" }],
  });
  return { mv, bewegungen, auszug };
}

/** Gerechnete Sicht der Kaution (reine Umformung der geladenen Daten). */
export function rechneKaution(d: Awaited<ReturnType<typeof ladeKautionsDaten>>, p: { stichtag: Date; schonfristTage: number }) {
  const { mv, bewegungen, auszug } = d;
  const stand = kautionsStand(mv.kautionCent, bewegungen);
  const anlage = mv.kaution?.anlage ?? null;
  const geld = istGeldkaution(anlage);
  const raten = geld ? ratenplan(mv.kautionCent, mv.beginn) : [];
  const abgerechnet = mv.kaution?.abgerechnetAm ?? null;
  // Nur wenn die Kaution in der App geführt wird (Angaben oder eine Einzahlung erfasst); sonst meldete jeder Altbestand
  // „nicht vollständig“ – dafür gibt es die Einrichtungs-Prüfung „kein Eingang erfasst“ (gleiche Regel wie der Anlass).
  const gefuehrt = mv.kaution !== null || stand.eingezahltCent > 0;
  const lage = { abgerechnetAm: abgerechnet, erledigtAm: mv.kautionErledigung?.datum ?? null, ende: mv.ende };
  const status = kautionStatus(lage, stand, p.stichtag);
  const rueckstand = geld && gefuehrt && status === "offen" ? kautionRueckstand(raten, stand.eingezahltCent, p) : null;
  const kalt = ersteKaltmiete(mv);
  const rueckgabe = auszug?.status === "ABGESCHLOSSEN" ? auszug.datum : null;
  const endeOderRueckgabe = rueckgabe ?? mv.ende;
  return {
    stand,
    raten,
    rueckstand,
    hoechstbetrag: hoechstbetrag(mv.kautionCent, kalt),
    schwelle569: schwelleSicherheit(rueckstand, kalt),
    ersteKaltmieteCent: kalt,
    status,
    /** Regel 7: beendet und noch offen – nur dann der Hinweis auf § 548 BGB */
    nochAbzurechnen: nochAbzurechnen(lage, stand, p.stichtag),
    rueckgabe,
    /** Frist des § 548 BGB ab Rückgabe (Auszugsprotokoll), sonst ab Mietende */
    verjaehrungBis: endeOderRueckgabe ? verjaehrungNachRueckgabe(endeOderRueckgabe) : null,
    verjaehrungAbRueckgabe: rueckgabe !== null,
  };
}

/** Kaution eines Mietverhältnisses: Angaben, Bewegungen und gerechneter Stand (ab VIEWER im Bereich). */
export async function holeKaution(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const [daten, schonfristTage] = await Promise.all([ladeKautionsDaten(db, mietverhaeltnisId), ladeSchonfrist()]);
  const stichtag = heute();
  return {
    mietverhaeltnisId,
    vereinbartCent: daten.mv.kautionCent,
    beginn: daten.mv.beginn,
    ende: daten.mv.ende,
    stellplatz: daten.mv.wohnung.art === "STELLPLATZ",
    kandidat: daten.mv.wohnung.wohnobjekt.status !== "BESTAND",
    angaben: daten.mv.kaution,
    erledigung: daten.mv.kautionErledigung,
    bewegungen: daten.bewegungen,
    schonfristTage,
    stichtag,
    ...rechneKaution(daten, { stichtag, schonfristTage }),
  };
}
export type KautionAnsicht = Awaited<ReturnType<typeof holeKaution>>;

/** Eine Bewegung (ab VIEWER im Bereich). */
export async function holeKautionsbewegung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const b = await db.kautionsbewegung.findUnique({ where: { id }, select: { ...BEWEGUNG_AUSWAHL, mietverhaeltnisId: true } });
  if (!b) throw new NichtGefundenFehler(BEWEGUNG_UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: b.mietverhaeltnisId }, "lesen", BEWEGUNG_UNBEKANNT);
  return b;
}

// ---------------------------------------------------------------------------
// Angaben
// ---------------------------------------------------------------------------

export const kautionsangabenSchema = z.object({
  anlage: z.enum(KAUTION_ANLAGEN, { error: "Bitte die Art wählen: Sparbuch/Kautionskonto, Bürgschaft oder bar/sonstige." }),
  bank: optText(200),
  konto: optText(200),
  notiz: optText(2000),
});

/** Ins AuditLog: ohne Bank und Konto, nur ob sie angegeben sind. */
const angabenAudit = (d: z.output<typeof kautionsangabenSchema>) => ({ anlage: d.anlage, bankverbindung: d.bank || d.konto ? "hinterlegt" : "keine" });

/** Setzt die Angaben (legt sie beim ersten Mal an; danach mit baseVersion). */
export async function setzeKautionsangaben(akteur: Akteur, mietverhaeltnisId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(kautionsangabenSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    await ladeMvImBestand(tx, mietverhaeltnisId);
    await sperreMv(tx, mietverhaeltnisId);
    const vorhanden = await tx.kaution.findUnique({ where: { mietverhaeltnisId }, select: { id: true } });
    if (!vorhanden) {
      const k = await tx.kaution.create({ data: { mietverhaeltnisId, ...d } });
      await auditEintrag(tx, akteur, "anlegen", "Kaution", k.id, { mietverhaeltnisId, ...angabenAudit(d) });
      return k;
    }
    const version = pruefeVersion(baseVersion);
    const { count } = await tx.kaution.updateMany({ where: { id: vorhanden.id, version }, data: { ...d, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.kaution.findUnique({ where: { id: vorhanden.id } }), MV_UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Kaution", vorhanden.id, { mietverhaeltnisId, ...angabenAudit(d) });
    return tx.kaution.findUniqueOrThrow({ where: { id: vorhanden.id } });
  });
}

// ---------------------------------------------------------------------------
// Bewegungen
// ---------------------------------------------------------------------------

const MELDUNG_GRUND = "Bitte den Grund des Einbehalts wählen: offene Miete, Nebenkosten-Nachzahlung, Schäden, ausstehende Nebenkostenabrechnung oder Sonstiges.";

export const bewegungSchema = z
  .object({
    datum: datumPflicht("Bitte das Datum angeben."),
    art: z.enum(BEWEGUNG_ARTEN, { error: "Bitte die Art wählen: Einzahlung, Zinsgutschrift, Einbehalt oder Rückzahlung." }),
    betrag: euroPflicht("Bitte den Betrag angeben.").refine((c) => c > 0, "Der Betrag muss größer als 0 sein."),
    grund: z
      .union([z.enum(EINBEHALT_GRUENDE), z.literal("")], { error: MELDUNG_GRUND })
      .nullish()
      .transform((w) => w || null),
    text: optText(500),
    /** nur Einbehalt (Miete, Nebenkosten, Schäden): die passende Buchung am Mietverhältnis anlegen */
    buchungAnlegen: jaNeinOpt(),
  })
  .superRefine((b, ctx) => {
    if (b.art === "EINBEHALT" && !b.grund) ctx.addIssue({ code: "custom", path: ["grund"], message: MELDUNG_GRUND });
    if (b.art !== "EINBEHALT" && b.grund) ctx.addIssue({ code: "custom", path: ["grund"], message: "Einen Grund gibt es nur beim Einbehalt." });
    if (b.buchungAnlegen && !(b.art === "EINBEHALT" && b.grund && BUCHUNG_ZUM_GRUND[b.grund])) {
      ctx.addIssue({ code: "custom", path: ["buchungAnlegen"], message: "Eine Buchung entsteht nur bei einem Einbehalt für Miete, Nebenkosten oder Schäden." });
    }
  });
export type BewegungDaten = z.output<typeof bewegungSchema>;

/** Welche Buchung ein Einbehalt erzeugt (Einnahme am Mietverhältnis). */
export const BUCHUNG_ZUM_GRUND: Partial<Record<EinbehaltGrund, BuchungDaten["kategorie"]>> = {
  MIETE: "MIETE",
  NEBENKOSTEN: "NEBENKOSTEN_ABRECHNUNG",
  SCHADEN: "SONSTIGE",
};

/** Sperrt das Mietverhältnis bis Transaktionsende (Prüfung gegen das Guthaben). */
export async function sperreMv(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Mietverhaeltnis" WHERE id = ${id} FOR UPDATE`;
}

/** Guthaben ohne die Bewegung `ohne` (beim Ändern). */
async function guthaben(tx: Tx, mietverhaeltnisId: string, ohne?: string) {
  const liste = await tx.kautionsbewegung.findMany({ where: { mietverhaeltnisId, ...(ohne ? { id: { not: ohne } } : {}) }, select: { art: true, betragCent: true, grund: true, datum: true } });
  return kautionsStand(null, liste).guthabenCent;
}

/** Ist die Kaution abgerechnet, zurückgezahlt oder als erledigt markiert, ist auch die Aufgabe „Kaution abrechnen“ erledigt (Paket „luecken“). */
export async function erledigeKautionsAufgabeInTx(tx: Tx, akteur: Akteur, mietverhaeltnisId: string): Promise<void> {
  const { mv, bewegungen } = await ladeKautionsDaten(tx, mietverhaeltnisId);
  const lage = { abgerechnetAm: mv.kaution?.abgerechnetAm ?? null, erledigtAm: mv.kautionErledigung?.datum ?? null, ende: mv.ende };
  if (kautionStatus(lage, kautionsStand(mv.kautionCent, bewegungen), heute()) !== "offen") await erledigeAppAufgabenInTx(tx, akteur, mietverhaeltnisId, [{ auszugSchritt: "KAUTION" }]);
}

const MINDERT: readonly BewegungArt[] = ["EINBEHALT", "RUECKZAHLUNG"];

/**
 * Legt eine Bewegung in der Transaktion des Aufrufers an (Rechte und Ort prüft der Aufrufer; das Mietverhältnis ist
 * gesperrt). Bei `buchungAnlegen` entsteht die Buchung am Mietverhältnis in derselben Transaktion.
 */
export async function legeBewegungAnInTx(tx: Tx, akteur: Akteur, mv: { id: string; wohnungId: string }, d: BewegungDaten, quelle: string) {
  if (MINDERT.includes(d.art) && d.betrag > (await guthaben(tx, mv.id))) throw new EingabeFehler({ betrag: MELDUNG_UEBER_GUTHABEN });
  let buchungId: string | null = null;
  const kategorie = d.grund ? BUCHUNG_ZUM_GRUND[d.grund] : undefined;
  if (d.buchungAnlegen && kategorie) {
    const daten: BuchungDaten = {
      art: "EINNAHME",
      kategorie,
      betragCent: d.betrag,
      datum: d.datum,
      beschreibung: `Verrechnung mit der Kaution${d.text ? `: ${d.text}` : ""}`.slice(0, 500),
      steuerrelevant: true,
      mietverhaeltnisId: mv.id,
      dokumentId: null,
      steuerermaessigung: null,
      lohnanteilCent: null,
      verteilungJahre: null,
      restAnsetzenJahr: null,
    };
    buchungId = (await legeBuchungAnInTx(tx, akteur, { art: "wohnung", id: mv.wohnungId }, daten)).id;
  }
  const b = await tx.kautionsbewegung.create({
    data: { mietverhaeltnisId: mv.id, datum: d.datum, art: d.art, betragCent: d.betrag, grund: d.grund, text: d.text, buchungId },
    select: { ...BEWEGUNG_AUSWAHL, mietverhaeltnisId: true },
  });
  await auditEintrag(tx, akteur, "anlegen", "Kautionsbewegung", b.id, {
    mietverhaeltnisId: mv.id,
    datum: datumZuEingabe(b.datum),
    art: b.art,
    betragCent: b.betragCent,
    ...(b.grund ? { grund: b.grund } : {}),
    ...(buchungId ? { buchungId } : {}),
    quelle,
  });
  if (MINDERT.includes(d.art)) await erledigeKautionsAufgabeInTx(tx, akteur, mv.id);
  return b;
}

/** Erfasst eine Bewegung (ab EDITOR, auch per Schreib-Key). */
export async function legeKautionsbewegungAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(bewegungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const mv = await ladeMvImBestand(tx, mietverhaeltnisId);
    await sperreMv(tx, mietverhaeltnisId);
    return legeBewegungAnInTx(tx, akteur, mv, d, akteur.art === "key" ? "schnittstelle" : "web");
  });
}

export interface KautionszahlungEingabe {
  mietverhaeltnisId: string;
  datum: Date;
  betragCent: number;
  /** EINGANG = Zahlung des Mieters auf die Kaution, AUSGANG = Rückzahlung an den Mieter */
  richtung: "EINGANG" | "AUSGANG";
  text?: string | null;
  /** Herkunft für das AuditLog, z. B. „kontoabgleich“ */
  quelle?: string;
}

/**
 * Dienstfunktion für die Anbindung des Kontoabgleichs (Paket „konto“): eine Kautionszahlung aus einem Kontoumsatz
 * erfassen. Eingang → Einzahlung des Mieters, Ausgang → Rückzahlung (höchstens bis zum Guthaben). Keine Buchung, kein
 * Mietkonto. Rechte wie `legeKautionsbewegungAn` (ab EDITOR im Bereich, auch per Schreib-Key).
 */
export async function erfasseKautionszahlung(akteur: Akteur, e: KautionszahlungEingabe) {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId: e.mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction((tx) => erfasseKautionszahlungInTx(tx, akteur, e));
}

/**
 * Wie `erfasseKautionszahlung` in der Transaktion des Aufrufers (Paket „konto“: Kontoumsatz und Bewegung in einem
 * Schritt). Rechte und Ort prüft der Aufrufer vorher.
 */
export async function erfasseKautionszahlungInTx(tx: Tx, akteur: Akteur, e: KautionszahlungEingabe) {
  if (!Number.isInteger(e.betragCent) || e.betragCent <= 0) throw new EingabeFehler({ betrag: "Der Betrag muss größer als 0 sein." });
  if (!(e.datum instanceof Date) || Number.isNaN(e.datum.getTime())) throw new EingabeFehler({ datum: "Bitte das Datum angeben." });
  const d: BewegungDaten = {
    datum: new Date(Date.UTC(e.datum.getUTCFullYear(), e.datum.getUTCMonth(), e.datum.getUTCDate())),
    art: e.richtung === "EINGANG" ? "EINZAHLUNG" : "RUECKZAHLUNG",
    betrag: e.betragCent,
    grund: null,
    text: e.text?.trim().slice(0, 500) || null,
    buchungAnlegen: false,
  };
  const mv = await ladeMvImBestand(tx, e.mietverhaeltnisId);
  await sperreMv(tx, e.mietverhaeltnisId);
  return legeBewegungAnInTx(tx, akteur, mv, d, e.quelle ?? "kautionszahlung");
}

export const bewegungAendernSchema = z.object({
  datum: datumPflicht("Bitte das Datum angeben."),
  betrag: euroPflicht("Bitte den Betrag angeben.").refine((c) => c > 0, "Der Betrag muss größer als 0 sein."),
  text: optText(500),
});

/** Ändert Datum, Betrag und Text einer Bewegung (mit baseVersion). */
export async function aendereKautionsbewegung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(bewegungAendernSchema, eingabe);
  const alt = await db.kautionsbewegung.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(BEWEGUNG_UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", BEWEGUNG_UNBEKANNT);
  return db.$transaction(async (tx) => {
    await sperreMv(tx, alt.mietverhaeltnisId);
    const b = await tx.kautionsbewegung.findUnique({ where: { id }, select: { art: true, betragCent: true, buchungId: true } });
    if (!b) throw new NichtGefundenFehler(BEWEGUNG_UNBEKANNT);
    if (b.buchungId && b.betragCent !== d.betrag) throw new RegelFehler(MELDUNG_BETRAG_MIT_BUCHUNG);
    if (MINDERT.includes(b.art) && d.betrag > (await guthaben(tx, alt.mietverhaeltnisId, id))) throw new EingabeFehler({ betrag: MELDUNG_UEBER_GUTHABEN });
    if (!MINDERT.includes(b.art) && d.betrag < b.betragCent && (await guthaben(tx, alt.mietverhaeltnisId)) - (b.betragCent - d.betrag) < 0) {
      throw new EingabeFehler({ betrag: "So würden Einbehalte und Rückzahlungen das Guthaben übersteigen." });
    }
    const { count } = await tx.kautionsbewegung.updateMany({ where: { id, version }, data: { datum: d.datum, betragCent: d.betrag, text: d.text, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.kautionsbewegung.findUnique({ where: { id } }), BEWEGUNG_UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Kautionsbewegung", id, { mietverhaeltnisId: alt.mietverhaeltnisId, datum: datumZuEingabe(d.datum), betragCent: d.betrag });
    await erledigeKautionsAufgabeInTx(tx, akteur, alt.mietverhaeltnisId);
    return tx.kautionsbewegung.findUniqueOrThrow({ where: { id }, select: { ...BEWEGUNG_AUSWAHL, mietverhaeltnisId: true } });
  });
}

/** Löscht eine Bewegung (Unterangabe). Eine erzeugte Buchung bleibt stehen. */
export async function loescheKautionsbewegung(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  const alt = await db.kautionsbewegung.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(BEWEGUNG_UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", BEWEGUNG_UNBEKANNT);
  return db.$transaction((tx) => loescheKautionsbewegungInTx(tx, akteur, id));
}

/**
 * Löscht eine Bewegung in der Transaktion des Aufrufers (Paket „konto“: Zurücknehmen einer automatisch erfassten
 * Kautionszahlung). Rechte prüft der Aufrufer vorher; `herkunft` geht ins AuditLog.
 */
export async function loescheKautionsbewegungInTx(tx: Tx, akteur: Akteur, id: string, herkunft?: Record<string, string>) {
  const alt = await tx.kautionsbewegung.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(BEWEGUNG_UNBEKANNT);
  await sperreMv(tx, alt.mietverhaeltnisId);
  const b = await tx.kautionsbewegung.findUnique({ where: { id }, select: { art: true, betragCent: true, buchungId: true, datum: true } });
  if (!b) throw new NichtGefundenFehler(BEWEGUNG_UNBEKANNT);
  if (!MINDERT.includes(b.art) && (await guthaben(tx, alt.mietverhaeltnisId)) - b.betragCent < 0) {
    throw new RegelFehler("Ohne diese Bewegung würden Einbehalte und Rückzahlungen das Guthaben übersteigen. Bitte zuerst diese entfernen.");
  }
  await tx.kautionsbewegung.delete({ where: { id } });
  await auditEintrag(tx, akteur, "loeschen", "Kautionsbewegung", id, { mietverhaeltnisId: alt.mietverhaeltnisId, art: b.art, betragCent: b.betragCent, datum: datumZuEingabe(b.datum), ...herkunft });
  return { mietverhaeltnisId: alt.mietverhaeltnisId, buchungBleibt: b.buchungId };
}

/**
 * Kautionen im Bereich (für REST/MCP): Mietverhältnisse im Bestand mit vereinbarter Kaution oder erfassten Bewegungen,
 * neueste zuerst; optional nur einer Einheit. Stand gerechnet je Eintrag (Bewegungen gesammelt geladen).
 */
export async function listeKautionen(akteur: Akteur, filter: { wohnungId?: string }, blatt?: Blatt) {
  verlangeLesen(akteur);
  const wo = undBereich(
    { ...BESTAND_AN_WOHNUNG, ...(filter.wohnungId ? { wohnungId: filter.wohnungId } : {}), OR: [{ kautionCent: { gt: 0 } }, { kautionsbewegungen: { some: {} } }] },
    anWohnungBedingung(await ladeSicht(akteur)),
  );
  await zaehleFuerBlatt(blatt, () => db.mietverhaeltnis.count({ where: wo }));
  const mvs = await db.mietverhaeltnis.findMany({
    where: wo,
    select: { id: true, wohnungId: true, beginn: true, ende: true, kautionCent: true, kaution: { select: { anlage: true, abgerechnetAm: true } }, kautionErledigung: { select: { datum: true, grund: true } } },
    orderBy: [{ beginn: "desc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
  const bewegungen = mvs.length
    ? await db.kautionsbewegung.findMany({ where: { mietverhaeltnisId: { in: mvs.map((m) => m.id) } }, select: { mietverhaeltnisId: true, art: true, betragCent: true, grund: true, datum: true } })
    : [];
  const stichtag = heute();
  return mvs.map((mv) => {
    const eigene = bewegungen.filter((b) => b.mietverhaeltnisId === mv.id);
    const stand = kautionsStand(mv.kautionCent, eigene);
    return { ...mv, stand, status: kautionStatus({ abgerechnetAm: mv.kaution?.abgerechnetAm ?? null, erledigtAm: mv.kautionErledigung?.datum ?? null, ende: mv.ende }, stand, stichtag), bewegungen: eigene.length };
  });
}

/** Bewegungen eines Mietverhältnisses, älteste zuerst (mit Blatt für REST/MCP). */
export async function listeKautionsbewegungen(akteur: Akteur, mietverhaeltnisId: string, blatt?: Blatt) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  await zaehleFuerBlatt(blatt, () => db.kautionsbewegung.count({ where: { mietverhaeltnisId } }));
  return db.kautionsbewegung.findMany({
    where: { mietverhaeltnisId },
    select: { ...BEWEGUNG_AUSWAHL, mietverhaeltnisId: true },
    orderBy: [{ datum: "asc" }, { erstelltAm: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}
