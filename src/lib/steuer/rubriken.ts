// Gliederung des Steuer-Reports in Anlehnung an die Anlage V (Paket „steuer“). Reine Funktionen; eine Stelle für
// die Zuordnung „Kategorie der Buchung → Rubrik“.
//
// Die Rubriken lehnen sich an den amtlichen Vordruck an, tragen aber eigene Bezeichnungen und **keine
// Zeilennummern** (die wechseln jährlich; Entscheidung des Eigentümers). Stand der Rubriken: Ratgeber, nicht der
// Vordruck selbst (vom Hauptagenten am 22.12.2026 so nachgelesen) – darum heißt es in der Oberfläche „Gliederung in
// Anlehnung an die Anlage V“. Werbungskosten nach § 9 Abs. 1 Satz 3 EStG (gesetze-im-internet.de, Stand 22.12.2026):
// Nr. 1 Schuldzinsen, Nr. 2 Steuern vom Grundbesitz, öffentliche Abgaben, Versicherungsbeiträge, Nr. 7 AfA.
//
// Paket „steuer2“ (24.12.2026 am Vordruck Anlage V 2025 nachgelesen): Er führt „Absetzung für Abnutzung für Gebäude“ und
// „Absetzung für Abnutzung für Wirtschaftsgüter, die keine Gebäude sind (z. B. bewegliche Wirtschaftsgüter)“ getrennt –
// darum die eigene Rubrik AFA_BEWEGLICH.
//
// Regeln:
// 1. Jede Buchung gehört nach Kategorie und Art zu genau einer Rubrik (`rubrikVon`):
//    Miete → Mieteinnahmen; Nebenkosten-Vorauszahlung und Nebenkosten-Abrechnung (Nachzahlung wie Erstattung) →
//    Umlagen; Sonstiges als Einnahme → sonstige Einnahmen; Darlehenszinsen → Schuldzinsen; Instandhaltung →
//    Erhaltungsaufwendungen; Hausgeld (Zahlung wie Erstattung), Grundsteuer, Versicherung → umlagefähige laufende
//    Kosten; Verwaltung → nicht umlagefähige Kosten und Verwaltung; Fahrtkosten, Sonstiges als Ausgabe, Tilgung (nur,
//    wenn von Hand als steuerrelevant markiert; Hinweis „Bitte prüfen“) → sonstige Werbungskosten.
// 2. Vorzeichen in der Rubrik (`vorzeichenInRubrik`): Auf der Einnahmenseite zählt eine Einnahme +, eine Ausgabe −
//    (Erstattung an Mieter mindert die Umlagen). Auf der Werbungskostenseite zählt eine Ausgabe +, eine Einnahme −
//    (Erstattung aus der Hausgeld-Abrechnung mindert die laufenden Kosten).
//    Beispiel: Vorauszahlungen 1.560,00 € (Einnahme), Erstattung an den Mieter 120,00 € (Ausgabe) → Umlagen 1.440,00 €.
// 3. Überschuss = Summe Einnahmen − Summe Werbungskosten (dasselbe Ergebnis wie Einnahmen − Ausgaben nach Art).

import type { BuchungsArt, BuchungsKategorie } from "@/lib/finanzen";

export const RUBRIKEN = [
  "MIETEINNAHMEN",
  "UMLAGEN",
  "SONSTIGE_EINNAHMEN",
  "AFA",
  "AFA_BEWEGLICH",
  "SCHULDZINSEN",
  "ERHALTUNG",
  "LAUFENDE_KOSTEN",
  "VERWALTUNG",
  "SONSTIGE_WERBUNGSKOSTEN",
] as const;
export type Rubrik = (typeof RUBRIKEN)[number];

export type Seite = "einnahmen" | "werbungskosten";

export const RUBRIK_SEITE: Record<Rubrik, Seite> = {
  MIETEINNAHMEN: "einnahmen",
  UMLAGEN: "einnahmen",
  SONSTIGE_EINNAHMEN: "einnahmen",
  AFA: "werbungskosten",
  AFA_BEWEGLICH: "werbungskosten",
  SCHULDZINSEN: "werbungskosten",
  ERHALTUNG: "werbungskosten",
  LAUFENDE_KOSTEN: "werbungskosten",
  VERWALTUNG: "werbungskosten",
  SONSTIGE_WERBUNGSKOSTEN: "werbungskosten",
};

export const RUBRIK_TEXT: Record<Rubrik, string> = {
  MIETEINNAHMEN: "Mieteinnahmen",
  UMLAGEN: "Umlagen (Vorauszahlungen und Abrechnungen der Mieter)",
  SONSTIGE_EINNAHMEN: "Sonstige Einnahmen",
  AFA: "Absetzung für Abnutzung (Gebäude)",
  AFA_BEWEGLICH: "Absetzung für Abnutzung (bewegliche Wirtschaftsgüter)",
  SCHULDZINSEN: "Schuldzinsen",
  ERHALTUNG: "Erhaltungsaufwendungen",
  LAUFENDE_KOSTEN: "Umlagefähige laufende Kosten",
  VERWALTUNG: "Nicht umlagefähige Kosten und Verwaltung",
  SONSTIGE_WERBUNGSKOSTEN: "Sonstige Werbungskosten",
};

export const SEITE_TEXT: Record<Seite, string> = { einnahmen: "Einnahmen", werbungskosten: "Werbungskosten" };

/** Regel 1: Rubrik einer Buchung. */
export function rubrikVon(kategorie: BuchungsKategorie, art: BuchungsArt): Rubrik {
  switch (kategorie) {
    case "MIETE":
      return "MIETEINNAHMEN";
    case "NEBENKOSTEN_VORAUSZAHLUNG":
    case "NEBENKOSTEN_ABRECHNUNG":
      return "UMLAGEN";
    case "DARLEHENSZINSEN":
      return "SCHULDZINSEN";
    case "INSTANDHALTUNG":
      return "ERHALTUNG";
    case "HAUSGELD":
    case "GRUNDSTEUER":
    case "VERSICHERUNG":
      return "LAUFENDE_KOSTEN";
    case "VERWALTUNG":
      return "VERWALTUNG";
    case "SONSTIGE":
      return art === "EINNAHME" ? "SONSTIGE_EINNAHMEN" : "SONSTIGE_WERBUNGSKOSTEN";
    case "FAHRTKOSTEN":
    case "TILGUNG":
      return "SONSTIGE_WERBUNGSKOSTEN";
  }
}

/** Regel 2: +1 oder −1 für einen Betrag der Art in seiner Rubrik. */
export function vorzeichenInRubrik(rubrik: Rubrik, art: BuchungsArt): 1 | -1 {
  const seite = RUBRIK_SEITE[rubrik];
  return (seite === "einnahmen") === (art === "EINNAHME") ? 1 : -1;
}
