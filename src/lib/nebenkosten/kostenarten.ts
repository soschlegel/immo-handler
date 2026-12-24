// Kostenarten der Betriebskostenabrechnung (Paket „nebenkosten“). Reine Daten und Funktionen.
//
// Stand: § 2 Betriebskostenverordnung (BetrKV), nachgelesen am 22.12.2026 auf gesetze-im-internet.de
// (https://www.gesetze-im-internet.de/betrkv/__2.html). Die Nummern sind fest hinterlegt; die Bezeichnungen sind
// verkürzt (Anzeige), maßgeblich ist der Verordnungstext.
//
// Regeln:
// 1. Jeder Posten kann eine Kostenart 1–17 tragen; ohne Kostenart bleibt er gültig (ältere Abrechnungen).
// 2. Kostenart 17 („sonstige Betriebskosten“) braucht eine eigene Bezeichnung, die die Kosten nennt (Hinweis, kein
//    Fehler).
// 3. Aus einer Buchungs-Kategorie wird eine Kostenart nur vorgeschlagen: Grundsteuer → 1, Versicherung → 13,
//    Sonstiges → aus dem Text (Wasser → 2, Abwasser → 3, Müll → 8 …), sonst keine. Instandhaltung, Verwaltung,
//    Darlehenszinsen, Tilgung, Fahrtkosten, Hausgeld und Mietbuchungen sind keine Betriebskosten und werden nicht
//    vorgeschlagen.
// 4. Vorgabe der Aufteilung bei einem Mieterwechsel (§ 9b HeizkostenV, nachgelesen am 22.12.2026): Wasser,
//    Entwässerung, Warmwasser nach Zählern (ersatzweise Tage), Heizung und verbundene Anlagen nach Zählern
//    (ersatzweise Gradtage), alles andere nach Tagen.
// 5. Die Bezeichnung verfeinert die Vorgabe (Paket „schreiben2“, § 9b Abs. 2 und 3 HeizkostenV, nachgelesen am
//    24.12.2026): Geräte-, Eich- und Rauchmelderkosten immer nach Tagen; Grundkosten der Heizung nach Gradtagen, Grundkosten
//    und -gebühren sonst nach Tagen; Strom der Wohnung (Kostenart 17 oder ohne) nach dem Stromzähler, ersatzweise Tage.
//    Allgemein-, Haus- und Betriebsstrom zählt nicht dazu.
//    Beispiele: „Gerätekosten Kaltwasserzähler“ (Kostenart 2) → Tage; „Strom Wohnungszähler“ → Zähler; „Allgemeinstrom“ → Tage.
//
// Beispiel: Buchung „Abwassergebühr 2025“ (Sonstiges) → Kostenart 3 (Entwässerung), Aufteilung Zähler (Wasser).

import type { ZaehlerArt } from "@/lib/zaehler";

export const KOSTENARTEN = [
  { nr: 1, kurz: "Grundsteuer", text: "Laufende öffentliche Lasten des Grundstücks (Grundsteuer)" },
  { nr: 2, kurz: "Wasserversorgung", text: "Kosten der Wasserversorgung" },
  { nr: 3, kurz: "Entwässerung", text: "Kosten der Entwässerung" },
  { nr: 4, kurz: "Heizung", text: "Kosten des Betriebs der Heizungsanlage" },
  { nr: 5, kurz: "Warmwasser", text: "Kosten der Warmwasserversorgung" },
  { nr: 6, kurz: "Heizung und Warmwasser verbunden", text: "Kosten verbundener Heizungs- und Warmwasserversorgungsanlagen" },
  { nr: 7, kurz: "Aufzug", text: "Kosten des Betriebs des Personen- oder Lastenaufzugs" },
  { nr: 8, kurz: "Straßenreinigung und Müll", text: "Kosten der Straßenreinigung und Müllbeseitigung" },
  { nr: 9, kurz: "Gebäudereinigung", text: "Kosten der Gebäudereinigung und Ungezieferbekämpfung" },
  { nr: 10, kurz: "Gartenpflege", text: "Kosten der Gartenpflege" },
  { nr: 11, kurz: "Beleuchtung", text: "Kosten der Beleuchtung" },
  { nr: 12, kurz: "Schornsteinreinigung", text: "Kosten der Schornsteinreinigung" },
  { nr: 13, kurz: "Versicherung", text: "Kosten der Sach- und Haftpflichtversicherung" },
  { nr: 14, kurz: "Hauswart", text: "Kosten für den Hauswart" },
  { nr: 15, kurz: "Antenne, Breitband, Glasfaser", text: "Kosten der Gemeinschafts-Antennenanlage, Breitbandnetz oder Glasfaser" },
  { nr: 16, kurz: "Wäschepflege", text: "Kosten des Betriebs der Einrichtungen für die Wäschepflege" },
  { nr: 17, kurz: "Sonstige Betriebskosten", text: "Sonstige Betriebskosten" },
] as const;

export type KostenartNr = (typeof KOSTENARTEN)[number]["nr"];

export const KOSTENART_SONSTIGE = 17;
export const KOSTENART_GRUNDSTEUER = 1;

export function istKostenart(nr: unknown): nr is KostenartNr {
  return typeof nr === "number" && Number.isInteger(nr) && nr >= 1 && nr <= 17;
}

export function kostenartText(nr: number | null | undefined): string {
  if (!istKostenart(nr)) return "";
  return `Nr. ${nr} ${KOSTENARTEN[nr - 1].kurz}`;
}

/** Heizung (4) und verbundene Anlagen (6): ohne Zwischenablesung nach Gradtagen. */
export function istHeizung(nr: number | null | undefined): boolean {
  return nr === 4 || nr === 6;
}

/** Heiz- oder Warmwasserkosten (4, 5, 6): rechnet die App für ein Haus nie selbst (Messdienst). */
export function istHeizOderWarmwasser(nr: number | null | undefined): boolean {
  return nr === 4 || nr === 5 || nr === 6;
}

export type Aufteilung = "TAGE" | "ZAEHLER" | "GRADTAGE" | "GANZ";
export const AUFTEILUNGEN = ["TAGE", "ZAEHLER", "GRADTAGE", "GANZ"] as const satisfies readonly Aufteilung[];

export const AUFTEILUNG_TEXT: Record<Aufteilung, string> = {
  TAGE: "nach Tagen",
  ZAEHLER: "nach Zählerständen",
  GRADTAGE: "nach Gradtagen",
  GANZ: "ganz (nur dieser Mieter)",
};

const GERAETE = /gerät|zählermiete|eichung|eichkosten|rauchwarn|rauchmelder/i;
const GRUNDKOSTEN = /grundkosten|grundgebühr|grundpreis/i;
const KEIN_WOHNUNGSSTROM = /allgemein|haus(?!halt)|gemeinschaft|treppen|betriebs|heiz|pumpe|aufzug|garage|außen|beleuchtung/i;

/** Strom der Wohnung selbst (Regel 5), nicht Allgemein- oder Betriebsstrom. */
export function istWohnungsstrom(nr: number | null | undefined, bezeichnung: string | null | undefined): boolean {
  return (nr === null || nr === undefined || nr === KOSTENART_SONSTIGE) && !!bezeichnung && /strom/i.test(bezeichnung) && !KEIN_WOHNUNGSSTROM.test(bezeichnung);
}

/** Zählerarten, deren Verbrauch eine Kostenart misst (leer = keine verbrauchsabhängige Aufteilung). */
export function zaehlerArtenFuer(nr: number | null | undefined, bezeichnung?: string | null): ZaehlerArt[] {
  if (istWohnungsstrom(nr, bezeichnung)) return ["STROM"];
  switch (nr) {
    case 2:
    case 3:
      return ["WASSER_KALT", "WASSER_WARM"];
    case 4:
    case 6:
      return ["WAERME", "HEIZKOSTENVERTEILER", "GAS"];
    case 5:
      return ["WASSER_WARM"];
    default:
      return [];
  }
}

/** Vorgabe der Aufteilung bei Mieterwechsel (Regeln 4 und 5). */
export function aufteilungVorgabe(nr: number | null | undefined, bezeichnung?: string | null): Aufteilung {
  if (bezeichnung && GERAETE.test(bezeichnung)) return "TAGE";
  if (bezeichnung && GRUNDKOSTEN.test(bezeichnung)) return istHeizung(nr) ? "GRADTAGE" : "TAGE";
  return zaehlerArtenFuer(nr, bezeichnung).length > 0 ? "ZAEHLER" : "TAGE";
}

/** Ersatz, wenn Zählerstände fehlen: Heizung nach Gradtagen, sonst Tage (§ 9b HeizkostenV). */
export function rueckfallOhneZaehler(nr: number | null | undefined): Aufteilung {
  return istHeizung(nr) ? "GRADTAGE" : "TAGE";
}

/** Buchungs-Kategorien, die nie als Betriebskosten vorgeschlagen werden (Regel 3). */
export const NICHT_UMLAGEFAEHIGE_KATEGORIEN = [
  "MIETE",
  "NEBENKOSTEN_VORAUSZAHLUNG",
  "NEBENKOSTEN_ABRECHNUNG",
  "HAUSGELD",
  "INSTANDHALTUNG",
  "DARLEHENSZINSEN",
  "TILGUNG",
  "VERWALTUNG",
  "FAHRTKOSTEN",
] as const;

/** Kategorien, aus denen Ausgaben als Kosten vorgeschlagen werden. */
export const VORSCHLAGS_KATEGORIEN = ["GRUNDSTEUER", "VERSICHERUNG", "SONSTIGE"] as const;

const STICHWOERTER: [RegExp, KostenartNr][] = [
  [/abwasser|entwässer|kanal|niederschlag|schmutzwasser/i, 3],
  [/warmwasser/i, 5],
  [/wasser/i, 2],
  [/heiz|wärme|fernwärme|heizöl|pellets|brennstoff/i, 4],
  [/aufzug|fahrstuhl|lift/i, 7],
  [/müll|abfall|straßenreinigung|strassenreinigung|winterdienst/i, 8],
  [/reinigung|treppenhaus|ungeziefer/i, 9],
  [/garten|grünpflege|baumpflege/i, 10],
  [/beleuchtung|allgemeinstrom|hausstrom/i, 11],
  [/schornstein|kaminkehrer|schornsteinfeger/i, 12],
  [/versicherung|haftpflicht|gebäudeversicherung/i, 13],
  [/hauswart|hausmeister/i, 14],
  [/antenne|kabel|breitband|glasfaser/i, 15],
  [/wasch|wäsche/i, 16],
  [/grundsteuer/i, 1],
];

/** Kostenart aus einem Text (Bezeichnung, Beschreibung); null, wenn nichts passt. */
export function kostenartAusText(text: string | null | undefined): KostenartNr | null {
  if (!text) return null;
  for (const [muster, nr] of STICHWOERTER) if (muster.test(text)) return nr;
  return null;
}

/** Vorschlag der Kostenart für eine Ausgabe-Buchung (Regel 3); null = nicht vorschlagen bzw. unbekannt. */
export function kostenartAusBuchung(b: { kategorie: string; beschreibung?: string | null }): KostenartNr | null {
  if (b.kategorie === "GRUNDSTEUER") return 1;
  if (b.kategorie === "VERSICHERUNG") return 13;
  if (b.kategorie === "SONSTIGE") return kostenartAusText(b.beschreibung);
  return null;
}

export function istVorschlagsKategorie(kategorie: string): boolean {
  return (VORSCHLAGS_KATEGORIEN as readonly string[]).includes(kategorie);
}
