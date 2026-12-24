// Abschreibung beweglicher Wirtschaftsgüter (Paket „steuer2“): Möbel, Einbauküche, Geräte. Reine Funktionen in Cent;
// die Jahresrechnung ruft nur `afaImJahr` (`abschreibung.ts`) auf – eine Stelle für Report, Jahresmappe, CSV und PDF.
//
// Rechtsstand (am 24.12.2026 auf gesetze-im-internet.de nachgelesen):
// - § 9 Abs. 1 Satz 3 Nr. 7 EStG: Absetzungen für Abnutzung sind Werbungskosten; „§ 6 Absatz 2 Satz 1 bis 3 ist in
//   Fällen der Anschaffung oder Herstellung von Wirtschaftsgütern entsprechend anzuwenden“.
// - § 7 Abs. 1 Satz 1, 2 und 4 EStG: gleiche Jahresbeträge über die betriebsgewöhnliche Nutzungsdauer; im Jahr der
//   Anschaffung „vermindert sich … der Absetzungsbetrag … um jeweils ein Zwölftel für jeden vollen Monat, der dem Monat
//   der Anschaffung oder Herstellung vorangeht“ – der Monat der Anschaffung zählt also voll.
// - § 7 Abs. 1 Satz 7 EStG: Absetzungen für außergewöhnliche technische oder wirtschaftliche Abnutzung sind zulässig.
// - § 6 Abs. 2 Satz 1 EStG: Sofortabzug, wenn die Kosten „vermindert um einen darin enthaltenen Vorsteuerbetrag
//   (§ 9b Absatz 1) … für das einzelne Wirtschaftsgut 800 Euro nicht übersteigen“ (genau 800 € gehört dazu); Satz 2: nur
//   selbstständig nutzbare Wirtschaftsgüter.
// - R 9b Abs. 2 EStR (Amtliches Einkommensteuer-Handbuch 2025): auszugehen ist vom „reinen Warenpreis ohne Vorsteuer
//   (Nettowert)“; ob die Vorsteuer abziehbar ist, spielt keine Rolle. Auch für Vermieter ohne Vorsteuerabzug zählt also
//   der Nettopreis: 800 € netto = 952 € brutto bei 19 % Umsatzsteuer.
// - Nutzungsdauern: amtliche AfA-Tabellen des BMF (`NUTZUNGSDAUERN`, je Zeile mit Fundstelle). Sie sind ein Anhaltspunkt,
//   keine Rechtsnorm; eine Tabelle für vermietete Wohnungen gibt es nicht.
// - Einbauküche: BFH, Urteil vom 03.08.2016, IX R 14/15: Spüle, Herd, Möbel und Elektrogeräte einer Einbauküche sind ein
//   einheitliches Wirtschaftsgut, zehn Jahre. Frei stehende Geräte sind eigene Wirtschaftsgüter.
//
// Regeln:
// 1. Betrag im Jahr = Anschaffungskosten × Monate / (Nutzungsdauer × 12), kaufmännisch auf Cent; der Monat der
//    Anschaffung zählt voll. Im letzten Jahr (alle Monate verbraucht) der Rest – die Summe ist genau der Kaufpreis.
//    Beispiel: 2.000,00 € über 10 Jahre, Oktober 2023 → 2023: 3/12 = 50,00 €; 2024–2032: je 200,00 €; 2033: 150,00 €.
//    Beispiel Rundung: 1.000,00 € über 3 Jahre ab Januar → 333,33 €, 333,33 €, 333,34 €.
//    Beispiel Dezember: 1.200,00 € über 5 Jahre, Dezember 2024 → 2024: 20,00 €; 2025–2028: je 240,00 €; 2029: 220,00 €.
// 2. „Abgegangen am“ beendet die Reihe mit dem Monat des Abgangs (er zählt noch, wie das Ende der Gebäude-Reihen). Der
//    Restwert wird nur genannt (`restwertNachAbgang`), nie automatisch abgesetzt.
//    Beispiel: wie oben, abgegangen am 30.06.2026 → 2026: 100,00 €, Restwert 1.450,00 €.
// 3. Hinweis auf den Sofortabzug (`sofortabzugMoeglich`): Bruttopreis × 100 / 119 ≤ 800 €, exakt ohne Rundung, bei
//    Anschaffung ab 2018. Beispiel: 952,00 € → ja; 952,01 € → nein. Die App entscheidet nichts.

import type { Abschreibungsreihe } from "./abschreibung";
import { afaImJahr } from "./abschreibung";

export const BEWEGLICH_STAND = "24.12.2026";

/** § 6 Abs. 2 Satz 1 EStG: netto, „nicht übersteigen“. */
export const GWG_GRENZE_NETTO_CENT = 80_000;
/** Regel 3: dieselbe Grenze brutto bei 19 % Umsatzsteuer (nur Anzeige). */
export const GWG_GRENZE_BRUTTO_CENT = 95_200;
/** Vorher galt eine niedrigere Grenze; für solche Anschaffungen gibt die App keinen Hinweis. */
export const GWG_AB_JAHR = 2018;

export const MAX_NUTZUNGSDAUER = 50;

export interface NutzungsdauerVorschlag {
  text: string;
  jahre: number;
  quelle: string;
}

const AV = "AfA-Tabelle für allgemein verwendbare Anlagegüter";
/** Vorschläge fürs Formular; frei änderbar. Fundstellen auf bundesfinanzministerium.de nachgelesen (Stand oben). */
export const NUTZUNGSDAUERN: readonly NutzungsdauerVorschlag[] = [
  { text: "Einbauküche mit Geräten", jahre: 10, quelle: "BFH, Urteil vom 03.08.2016, IX R 14/15" },
  // Entscheidung des Eigentümers (24.12.2026): für Möbel in vermieteten Wohnungen zuerst 10 Jahre, 13 bleibt wählbar
  { text: "Möbel in vermieteten Wohnungen", jahre: 10, quelle: "AfA-Tabelle „Gastgewerbe“, Nr. 30.2 (Möbel, übrige)" },
  { text: "Möbel wie Büromöbel", jahre: 13, quelle: `${AV}, Nr. 6.15 (Büromöbel)` },
  { text: "Kühlschrank (frei stehend)", jahre: 10, quelle: `${AV}, Nr. 7.7` },
  { text: "Waschmaschine", jahre: 10, quelle: `${AV}, Nr. 7.2.10` },
  { text: "Wäschetrockner", jahre: 8, quelle: `${AV}, Nr. 7.3` },
  { text: "Geschirrspüler (frei stehend)", jahre: 7, quelle: `${AV}, Nr. 7.2.3` },
  { text: "Teppich", jahre: 8, quelle: `${AV}, Nr. 6.19.4.1` },
  { text: "Rasenmäher", jahre: 9, quelle: `${AV}, Nr. 7.10` },
];

export const HINWEIS_NUTZUNGSDAUER =
  "Die Tabellen des Bundesfinanzministeriums sind ein Anhaltspunkt; eine eigene Tabelle für vermietete Wohnungen gibt es nicht. Eine Einbauküche mit Spüle, Herd und eingebauten Geräten gilt als ein Wirtschaftsgut (BFH, IX R 14/15). Frei stehende Geräte sind eigene Wirtschaftsgüter, teils mit kürzerer Dauer – dann je Gerät eine eigene Reihe.";

/** Regel 3: Sofortabzug möglich (Preis einschließlich 19 % Umsatzsteuer; null = Betrag oder Datum fehlt noch). */
export function sofortabzugMoeglich(bruttoCent: number | null, anschaffungsjahr: number | null): boolean {
  if (bruttoCent === null || bruttoCent <= 0) return false;
  if (anschaffungsjahr !== null && anschaffungsjahr < GWG_AB_JAHR) return false;
  return bruttoCent * 100 <= GWG_GRENZE_NETTO_CENT * 119;
}

/** Regel 2: noch nicht abgeschriebener Betrag nach dem Abgang; null ohne Abgang, 0 wenn voll abgeschrieben. */
export function restwertNachAbgang(r: Abschreibungsreihe): number | null {
  if (r.art !== "BEWEGLICH" || !r.ende) return null;
  const a = afaImJahr(r, r.ende.getUTCFullYear());
  return a ? a.restwertCent - a.cent : 0;
}
