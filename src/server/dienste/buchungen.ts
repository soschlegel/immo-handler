// Buchungen (Einnahmen und Ausgaben) am Wohnobjekt oder an einer Wohnung. Genau ein Ort, nach dem Anlegen fest.
// Optional ein Mietverhältnis (nur bei Wohnungen, nur eines dieser Wohnung) und ein Beleg: ein Dokument
// desselben Orts – bei einer Wohnung auch Dokumente ihrer Mietverhältnisse und Abrechnungen.
// Lesen ab VIEWER, Anlegen und Ändern ab EDITOR, Löschen als Unterangabe (Web-Sitzung ab EDITOR, nie über Keys).
// § 35a (Paket „steuer“): Kennzeichen und Lohnanteil nur bei Ausgaben, am Wohnobjekt nur bei genau einer Einheit.
// Paket „sperre“: Eine Buchung in einer versendeten bzw. erledigten Nebenkostenabrechnung oder mit steuerlicher
// Verteilung, deren erstes Jahr abgelaufen ist, lässt sich nicht löschen; Art, Kategorie, Betrag, Datum,
// Mietverhältnis und „steuerrelevant“ bleiben fest (422 mit Grund und Weg; Regeln in `src/lib/buchung-sperre.ts`).
// Paket „sperre2“: Eine Verteilung mit abgelaufenem ersten Jahr ändert sich nur mit `verteilungBestaetigt`.

import type { Prisma } from "@/generated/prisma/client";
import { jahrVon } from "@/lib/belege/jahr";
import { aenderungsMeldung, geaenderteGesperrteFelder, verteilungsRueckfrage, type VerteilungsWerte } from "@/lib/buchung-sperre";
import { heute } from "@/lib/datum";
import { steuerrelevantVorgabe } from "@/lib/finanzen";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { kontoStandFuer } from "@/server/kontoabgleich/anteile";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { type BuchungFilter, buchungBedingung } from "./buchung-filter";
import { ladeBuchungsSperren, sperreAbrechnungenZuBuchungen, SPERR_AUSWAHL, vermerkeHerkunftsverlust } from "./buchung-sperre";
import { buchungSchema, type BuchungDaten } from "./finanz-schemata";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeBeleg, pruefeFinanzOrt, type FinanzOrt, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { seitenLage } from "./blatt";

export type { BuchungFilter } from "./buchung-filter";

export const MELDUNG_BUCHUNG_UNBEKANNT = "Diese Buchung gibt es nicht.";
const UNBEKANNT = MELDUNG_BUCHUNG_UNBEKANNT;
export const PRO_SEITE = 50;
export const MELDUNG_MV_FREMD = "Dieses Mietverhältnis gehört nicht zu dieser Einheit.";
export const MELDUNG_MV_OBJEKT = "Ein Mietverhältnis lässt sich nur bei Buchungen an einer Einheit angeben.";
export const MELDUNG_35A_OBJEKT =
  "Ein Kennzeichen nach § 35a geht am Wohnobjekt nur, wenn es genau eine Einheit hat. Bitte an der Einheit buchen.";

const MIT_BEZUG = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  mietverhaeltnis: { select: { id: true, beginn: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } },
  dokument: { select: { id: true, titel: true } },
} satisfies Prisma.BuchungInclude;

/**
 * Buchungen nach Filter, seitenweise (neueste zuerst), mit Summen über alle Treffer des Filters
 * (in der Datenbank gerechnet): Einnahmen, Ausgaben, Saldo.
 */
export async function listeBuchungen(akteur: Akteur, f: BuchungFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) {
    await verlangeFinanzOrt(akteur, f.ort, "lesen");
  }
  const where = undBereich(buchungBedingung(f), objektOderWohnungBedingung(await ladeSicht(akteur)));
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const [gesamt, gruppen] = await Promise.all([
    db.buchung.count({ where }),
    db.buchung.groupBy({ by: ["art"], where, _sum: { betragCent: true } }),
  ]);
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const eintraege = await db.buchung.findMany({
    where,
    include: MIT_BEZUG,
    orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }, { id: "asc" }],
    skip: ab,
    take: proSeite,
  });
  const summe = (art: "EINNAHME" | "AUSGABE") => Number(gruppen.find((g) => g.art === art)?._sum.betragCent ?? 0);
  const einnahmenCent = summe("EINNAHME");
  const ausgabenCent = summe("AUSGABE");
  return { eintraege, gesamt, seite, seiten, ab, proSeite, summen: { einnahmenCent, ausgabenCent, saldoCent: einnahmenCent - ausgabenCent } };
}

/**
 * Paket „abgleich“: Stand im Kontoabgleich je Buchung – durch Umsätze bezahlter Teil, Rest, Zahl der Umsätze; nur Buchungen
 * mit mindestens einem Umsatz. Die Ids kommen aus einer schon geprüften Liste (`listeBuchungen`, `holeBuchung`).
 */
export async function kontoStandZuBuchungen(akteur: Akteur, buchungen: readonly { id: string; betragCent: number }[]) {
  verlangeLesen(akteur);
  return kontoStandFuer(buchungen);
}

export async function holeBuchung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const b = await db.buchung.findUnique({ where: { id }, include: MIT_BEZUG });
  if (!b) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, b, "lesen", UNBEKANNT);
  return b;
}

/** Prüft Mietverhältnis und (neu gewählten) Beleg gegen den Ort; unbekannte Ids gelten als „gehört nicht dazu“. */
async function pruefeBezuege(tx: Tx, ort: FinanzOrt, daten: BuchungDaten, bisherigerBeleg: string | null = null) {
  if (daten.mietverhaeltnisId) {
    if (ort.art !== "wohnung") throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_OBJEKT });
    const mv = await tx.mietverhaeltnis.findUnique({ where: { id: daten.mietverhaeltnisId }, select: { wohnungId: true } });
    if (mv?.wohnungId !== ort.id) throw new EingabeFehler({ mietverhaeltnisId: MELDUNG_MV_FREMD });
  }
  await pruefeBeleg(tx, ort, daten.dokumentId, bisherigerBeleg);
  // § 35a am Wohnobjekt nur bei genau einer Einheit: sie gilt dann als Buchung dieser Einheit (Steuer-Report).
  if (daten.steuerermaessigung && ort.art === "wohnobjekt") {
    const einheiten = await tx.wohnung.count({ where: { wohnobjektId: ort.id } });
    if (einheiten !== 1) throw new EingabeFehler({ steuerermaessigung: MELDUNG_35A_OBJEKT });
  }
}

function zuPrisma({ verteilungBestaetigt: _bestaetigt, ...daten }: BuchungDaten) {
  void _bestaetigt; // nur Eingabe, wird nicht gespeichert
  return { ...daten, steuerrelevant: daten.steuerrelevant ?? steuerrelevantVorgabe(daten.kategorie) };
}

/**
 * Paket „sperre2“ (Regel 5 in `src/lib/buchung-sperre.ts`): Aufheben oder Ändern einer Verteilung, deren erstes Jahr
 * abgelaufen ist, nur mit ausdrücklicher Bestätigung. Liefert, ob eine nötig war (fürs AuditLog).
 */
function verlangeVerteilungsBestaetigung(alt: VerteilungsWerte & { datum: Date }, neu: VerteilungsWerte, bestaetigt: boolean | undefined): boolean {
  const frage = verteilungsRueckfrage(alt, neu, jahrVon(heute()));
  if (frage && bestaetigt !== true) throw new RegelFehler(`Bitte ausdrücklich bestätigen: ${frage}`, "verteilungBestaetigt");
  return frage !== null;
}

/**
 * Legt eine geprüfte Buchung in der Transaktion des Aufrufers an (Paket „beleg“: auch mit einem eben abgelegten Beleg).
 * Rechte am Ort prüft der Aufrufer vorher (`verlangeFinanzOrt`).
 */
export async function legeBuchungAnInTx(tx: Tx, akteur: Akteur, ort: FinanzOrt, daten: BuchungDaten, herkunft?: Record<string, string>) {
  await pruefeFinanzOrt(tx, ort);
  await pruefeBezuege(tx, ort, daten);
  const b = await tx.buchung.create({ data: { ...zuPrisma(daten), ...finanzOrtFelder(ort) } });
  await auditEintrag(tx, akteur, "anlegen", "Buchung", b.id, {
    ...finanzOrtFelder(ort),
    art: b.art,
    kategorie: b.kategorie,
    betragCent: b.betragCent,
    ...(b.dokumentId ? { dokumentId: b.dokumentId } : {}),
    ...herkunft,
  });
  return b;
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeBuchungAn(akteur: Akteur, eingabe: unknown, danach?: (tx: Tx, buchung: { id: string }) => Promise<void>) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(buchungSchema, eingabe);
  await verlangeFinanzOrt(akteur, ort, "aendern");
  return db.$transaction(async (tx) => {
    const b = await legeBuchungAnInTx(tx, akteur, ort, daten);
    await danach?.(tx, b);
    return b;
  });
}

/**
 * Ersetzt alle Felder außer dem Ort in der Transaktion des Aufrufers; Mietverhältnis und ein gewechselter Beleg werden gegen
 * den gespeicherten Ort geprüft (Paket „beleg“: auch mit einem eben abgelegten Beleg).
 */
export async function aendereBuchungInTx(tx: Tx, akteur: Akteur, id: string, version: number, daten: BuchungDaten) {
  await sperreAbrechnungenZuBuchungen(tx, [id]);
  const alt = await tx.buchung.findUnique({ where: { id }, select: { ...SPERR_AUSWAHL, wohnobjektId: true, wohnungId: true, betragCent: true, steuerrelevant: true, dokumentId: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
  await pruefeBezuege(tx, finanzOrtVon(alt), daten, alt.dokumentId);
  const neu = zuPrisma(daten);
  // Paket „sperre“ (Regel 3): gesperrte Felder einer gebundenen Buchung bleiben fest
  const felder = geaenderteGesperrteFelder(alt, { ...neu, mietverhaeltnisId: neu.mietverhaeltnisId ?? null });
  if (felder.length > 0) {
    const sperre = (await ladeBuchungsSperren(tx, akteur, [alt])).get(id);
    if (sperre) throw new RegelFehler(aenderungsMeldung(felder, sperre));
  }
  const bestaetigt = verlangeVerteilungsBestaetigung(alt, neu, daten.verteilungBestaetigt);
  const { count } = await tx.buchung.updateMany({ where: { id, version }, data: { ...neu, version: { increment: 1 } } });
  await pruefeAktualisiert(count, () => tx.buchung.findUnique({ where: { id } }), UNBEKANNT);
  await auditEintrag(tx, akteur, "aendern", "Buchung", id, { felder: Object.keys(neu), betragCent: daten.betragCent, ...(bestaetigt ? { verteilungBestaetigt: true } : {}) });
  return tx.buchung.findUniqueOrThrow({ where: { id } });
}

/** Ersetzt alle Felder außer dem Ort; Mietverhältnis und ein gewechselter Beleg werden gegen den gespeicherten Ort geprüft. */
export async function aendereBuchung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(buchungSchema, eingabe);
  return db.$transaction((tx) => aendereBuchungInTx(tx, akteur, id, version, daten));
}

/**
 * Paket „steuer“ (§ 82b EStDV): „Rest in diesem Jahr ansetzen“ aus dem Steuer-Report (bzw. `null` = zurücknehmen).
 * Nur eine verteilte Instandhaltung, nur ein späteres Jahr im Verteilungszeitraum; mit `baseVersion` und AuditLog.
 * Ist das Jahr der Zahlung abgelaufen, nur mit `bestaetigt` (Paket „sperre2“).
 */
export async function setzeVerteilungsRest(akteur: Akteur, id: string, baseVersion: unknown, jahr: number | null, bestaetigt = false) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  if (jahr !== null && (!Number.isInteger(jahr) || jahr < 1900 || jahr > 2200)) throw new EingabeFehler({ restAnsetzenJahr: "Bitte ein Jahr wie 2025 angeben." });
  return db.$transaction(async (tx) => {
    const b = await tx.buchung.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, datum: true, verteilungJahre: true, restAnsetzenJahr: true } });
    if (!b) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, b, "aendern", UNBEKANNT);
    const zahlJahr = jahrVon(b.datum);
    if (jahr !== null && (!b.verteilungJahre || jahr <= zahlJahr || jahr >= zahlJahr + b.verteilungJahre)) {
      throw new EingabeFehler({ restAnsetzenJahr: "Den Rest gibt es nur in einem späteren Jahr des Verteilungszeitraums." });
    }
    const noetig = verlangeVerteilungsBestaetigung(b, { verteilungJahre: b.verteilungJahre, restAnsetzenJahr: jahr }, bestaetigt);
    const { count } = await tx.buchung.updateMany({ where: { id, version }, data: { restAnsetzenJahr: jahr, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.buchung.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Buchung", id, { felder: ["restAnsetzenJahr"], restAnsetzenJahr: jahr, ...(noetig ? { verteilungBestaetigt: true } : {}) });
    return tx.buchung.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheBuchung(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const abrechnungen = await sperreAbrechnungenZuBuchungen(tx, [id]);
    const b = await tx.buchung.findUnique({ where: { id } });
    if (!b) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, b, "aendern", UNBEKANNT);
    // Paket „sperre“: gebundene Buchungen nicht löschen (Meldung nennt Grund und Weg)
    const sperre = (await ladeBuchungsSperren(tx, akteur, [b])).get(id);
    if (sperre) throw new RegelFehler(sperre.meldung);
    await tx.buchung.delete({ where: { id } });
    await vermerkeHerkunftsverlust(tx, abrechnungen);
    const ort = finanzOrtVon(b);
    await auditEintrag(tx, akteur, "loeschen", "Buchung", id, {
      ...finanzOrtFelder(ort),
      kategorie: b.kategorie,
      betragCent: b.betragCent,
    });
    return ort;
  });
}
