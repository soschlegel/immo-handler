// Beispieldaten, Teil „dokumente“ (Paket „dokumente2“): Das laufende Mietverhältnis der Beispiel-Mieterin und seine Einheit
// bekommen so viele Dokumente, wie sich in ein paar Jahren ansammeln – lange Titel, Dateinamen als Titel, dieselbe Abrechnung
// mehrfach, ein Entwurf. Dazu ein zweites Mal erzeugtes Nebenkosten-Schreiben (ältere Fassung desselben Vorgangs). Alles
// erfunden. Mehrfach aufrufbar: Gibt es die Dokumente schon, passiert nichts.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { erzeugeNebenkostenPdf } from "@/server/dienste/nebenkosten-pdf";
import { KENN_OBJEKT } from "./bestand";
import { raumBild } from "./expose";
import { beispielPdf } from "./pdf";

const KENN_TITEL = "Einzelabrechnung_Betriebskosten_12B";

/** Titel, Kategorie, Datum, Ort (Mietverhältnis oder Einheit), für Mieter freigegeben */
const AM_MIETVERHAELTNIS: [string, string, string, boolean?][] = [
  ["Mietvertrag Muster/Beispiel – WE 1 mit Kellerabteil und Stellplatz im Hof (ab 01.10.2022), Exemplar des Vermieters", "MIETVERTRAG", "2022-10-01", true],
  ["Aufhebungsvertrag Muster – Entwurf, noch nicht unterschrieben", "MIETVERTRAG", "2026-12-20"],
  ["Einzelabrechnung_Betriebskosten_12B", "KORRESPONDENZ", "2024-12-28"],
  ["Nebenkostenabrechnung_2023", "KORRESPONDENZ", "2024-12-28"],
  ["Nebenkostenabrechnung_2024", "KORRESPONDENZ", "2025-10-26"],
  ["Nebenkostenabrechnung_2024", "KORRESPONDENZ", "2025-10-28", true],
  ["Betriebskostenabrechnung_2025_Muster_WE_1", "KORRESPONDENZ", "2026-12-20"],
  ["Hausordnung in der Fassung vom Frühjahr 2024 mit Reinigungsplan für Treppenhaus, Waschkeller und Außenanlagen", "KORRESPONDENZ", "2024-04-02", true],
  ["Schreiben_an_Mieterin_Kellertuer", "KORRESPONDENZ", "2026-09-14"],
  ["Übergabeprotokoll Einzug WE 1", "PROTOKOLL", "2022-10-01"],
];
const AN_DER_EINHEIT: [string, string, string][] = [
  ["Hausbank: Jahreskontoauszug 2025 Darlehen WE 1", "SONSTIGES", "2026-01-05"],
  ["Angebot Beispiel Fensterbau: zwei Flügel im Wohnzimmer erneuern", "KORRESPONDENZ", "2026-03-18"],
  ["Rechnung Beispiel Sanitär GmbH – 12.03.2026", "RECHNUNG", "2026-03-12"],
];

export async function legeDokumentBeispieleAn(a: Akteur): Promise<void> {
  const mv = await db.mietverhaeltnis.findFirst({ where: { ende: null, wohnung: { bezeichnung: "WE 1", wohnobjekt: { name: KENN_OBJEKT } } }, select: { id: true, wohnungId: true } });
  if (!mv || (await db.dokument.count({ where: { mietverhaeltnisId: mv.id, titel: KENN_TITEL } })) > 0) return;
  const lege = async (titel: string, kategorie: string, datum: string, ort: Record<string, string>, nr: number) =>
    legeDokumentAn(a, { titel, kategorie, datum, ...ort }, { name: `${titel.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 60)}.pdf`, inhalt: await beispielPdf("Verwaltung Beispiel", titel, [`Beispieldokument ${nr}`, `Stand ${datum}`]) });
  for (const [i, [titel, kategorie, datum, frei]] of AM_MIETVERHAELTNIS.entries()) {
    await lege(titel, kategorie, datum, { mietverhaeltnisId: mv.id, ...(frei ? { fuerMieter: "ja" } : {}) }, i);
  }
  for (const [i, [titel, kategorie, datum]] of AN_DER_EINHEIT.entries()) await lege(titel, kategorie, datum, { wohnungId: mv.wohnungId }, 100 + i);
  for (const nr of [1, 2]) {
    await legeDokumentAn(a, { titel: `Schadensfoto Bad WE 1 ${nr}/2 – Dusche`, kategorie: "SONSTIGES", datum: "2025-08-26", wohnungId: mv.wohnungId }, { name: `IMG_20${40 + nr}.png`, inhalt: raumBild([200 + nr, 214, 220], [120, 130, 138 + nr]) });
  }

  // Dasselbe Schreiben noch einmal erzeugt: Die Liste zeigt das neue und klappt das alte ein.
  const abrechnung = await db.abrechnung.findFirst({ where: { art: "NEBENKOSTEN", status: "ENTWURF", ergebnisCent: { not: null }, vorauszahlungenCent: { not: null }, mietverhaeltnisId: { not: null } }, orderBy: { id: "asc" }, select: { id: true } });
  if (abrechnung) for (const datum of ["2026-11-28", "2026-12-05"]) await erzeugeNebenkostenPdf(a, abrechnung.id, { datum });
}
