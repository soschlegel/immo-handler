// Kilometersatz je Jahr für „Anfahrt erfassen“ (Paket „steuer2“). Muster wie die Richtwerte des Kaufrechners:
// mitgelieferter Satz mit Stand, je Jahr in den Einstellungen überschreibbar (`KilometersatzAnpassung`).
//
// Rechtsstand (am 24.12.2026 auf gesetze-im-internet.de nachgelesen):
// - § 9 Abs. 1 Satz 3 Nr. 4a Satz 1 und 2 EStG: Für Fahrten, die nicht Wege zwischen Wohnung und erster Tätigkeitsstätte
//   sind, „können die Fahrtkosten mit den pauschalen Kilometersätzen angesetzt werden, die für das jeweils benutzte
//   Beförderungsmittel (Fahrzeug) als höchste Wegstreckenentschädigung nach dem Bundesreisekostengesetz festgesetzt
//   sind“. § 9 Abs. 3 EStG: Nr. 4 bis 5a gelten bei Vermietung und Verpachtung entsprechend.
// - § 5 Abs. 2 Satz 1 BRKG: Kraftwagen 30 Cent je Kilometer zurückgelegter Strecke (höchster Satz); § 5 Abs. 1 Satz 2
//   BRKG: andere motorbetriebene Fahrzeuge 20 Cent.
// - § 9 Abs. 1 Satz 3 Nr. 4 Satz 2 EStG (Fassung 2026): Entfernungspauschale „für jeden vollen Kilometer der Entfernung
//   zwischen Wohnung und erster Tätigkeitsstätte von 0,38 Euro“ – nur die einfache Strecke, einmal je Arbeitstag.
// - BFH, Urteil vom 01.12.2015, IX R 18/15: Ist das Mietobjekt selbst der Mittelpunkt der Vermietungstätigkeit (im Fall
//   165 bzw. 215 Fahrten im Jahr), gilt nur die Entfernungspauschale; gelegentliche Fahrten zu Kontrollen genügen nicht.
//
// Regeln:
// 1. Der mitgelieferte Satz gilt für 2014 (seit dann gibt es Nr. 4a) bis `KM_SATZ_BIS_JAHR`, dem Jahr des Nachlesens.
// 2. Ein eigener Satz des Jahres geht vor. Beispiel: eigener Satz 2026 von 0,20 € → 2026: 0,20 €, 2025: 0,30 €.
// 3. Jahr ohne Satz (Paket „kaution2“, Entscheidung des Eigentümers): Es gilt der Satz des letzten Jahres davor, für das
//    einer bekannt ist (eigener oder mitgelieferter), sichtbar als „übernommen – bitte prüfen“. Beispiel: 2027 ohne eigenen
//    Satz → 0,30 € aus 2026; mit eigenem Satz 2027 von 0,35 € → 2028: 0,35 € aus 2027.
// 4. Vor dem ersten bekannten Jahr rät die App nicht: null (Fehler mit Weg zu den Einstellungen), nie 0.

export const KM_SATZ_STAND = "24.12.2026";
export const KM_SATZ_AB_JAHR = 2014;
export const KM_SATZ_BIS_JAHR = 2026;
export const KM_SATZ_MITGELIEFERT_CENT = 30;

/** Regel 1: mitgelieferter Satz in Cent je gefahrenem Kilometer; null außerhalb der nachgelesenen Jahre. */
export function mitgelieferterSatz(jahr: number): number | null {
  return jahr >= KM_SATZ_AB_JAHR && jahr <= KM_SATZ_BIS_JAHR ? KM_SATZ_MITGELIEFERT_CENT : null;
}

export interface WirksamerSatz {
  cent: number;
  /** Jahr, aus dem der Satz stammt */
  ausJahr: number;
  /** Regel 3: aus einem früheren Jahr übernommen */
  uebernommen: boolean;
}

/** Regeln 2 bis 4: wirksamer Satz des Jahres; null = vor dem ersten bekannten Satz. `eigene`: Jahr → Cent. */
export function kilometersatzFuer(jahr: number, eigene: Readonly<Record<number, number>>): WirksamerSatz | null {
  const satz = (j: number) => eigene[j] ?? mitgelieferterSatz(j);
  const bekannt = [...Object.keys(eigene).map(Number), jahr, Math.min(jahr, KM_SATZ_BIS_JAHR)].filter((j) => j <= jahr && satz(j) !== null);
  if (bekannt.length === 0) return null;
  const ausJahr = Math.max(...bekannt);
  return { cent: satz(ausJahr)!, ausJahr, uebernommen: ausJahr !== jahr };
}

/** Regel 3: Hinweis beim Erfassen, in der Rückmeldung, in den Einstellungen und in REST/MCP. */
export const hinweisUebernommen = (s: WirksamerSatz): string | null => (s.uebernommen ? `Satz aus ${s.ausJahr} übernommen – bitte prüfen` : null);

export const meldungOhneSatz = (jahr: number) =>
  `Für ${jahr} und davor ist kein Kilometersatz hinterlegt. Bitte zuerst den Satz unter Einstellungen › Steuer eintragen.`;

export const HINWEIS_KILOMETERSATZ =
  "Gerechnet wird mit dem Satz je gefahrenem Kilometer (Reisekosten, § 9 Abs. 1 Satz 3 Nr. 4a EStG). Fahren Sie so regelmäßig zum Objekt, dass es selbst der Mittelpunkt Ihrer Vermietung ist (BFH, IX R 18/15), gilt nur die Entfernungspauschale für die einfache Strecke (2026: 0,38 € je vollem Kilometer). Welcher Fall vorliegt, entscheidet die App nicht.";
