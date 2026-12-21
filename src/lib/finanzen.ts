// Finanzen: Arten und Kategorien der Buchungen, welche Kategorie zu welcher Art passt, Vorgabe „steuerrelevant“
// und Hinweis zur Zinsbindung. Reine Funktionen (Server und Browser).

export const BUCHUNGS_ARTEN = ["EINNAHME", "AUSGABE"] as const;
export type BuchungsArt = (typeof BUCHUNGS_ARTEN)[number];

/** Reihenfolge = Anzeige-Reihenfolge (Formular, Report). */
export const BUCHUNGS_KATEGORIEN = [
  "MIETE",
  "NEBENKOSTEN_VORAUSZAHLUNG",
  "NEBENKOSTEN_ABRECHNUNG",
  "HAUSGELD",
  "INSTANDHALTUNG",
  "DARLEHENSZINSEN",
  "TILGUNG",
  "GRUNDSTEUER",
  "VERSICHERUNG",
  "VERWALTUNG",
  "FAHRTKOSTEN",
  "SONSTIGE",
] as const;
export type BuchungsKategorie = (typeof BUCHUNGS_KATEGORIEN)[number];

export const ART_BEZEICHNUNG: Record<BuchungsArt, string> = { EINNAHME: "Einnahme", AUSGABE: "Ausgabe" };

export const KATEGORIE_BEZEICHNUNG: Record<BuchungsKategorie, string> = {
  MIETE: "Miete",
  NEBENKOSTEN_VORAUSZAHLUNG: "Nebenkosten-Vorauszahlung",
  NEBENKOSTEN_ABRECHNUNG: "Nebenkosten-Abrechnung",
  HAUSGELD: "Hausgeld",
  INSTANDHALTUNG: "Instandhaltung",
  DARLEHENSZINSEN: "Darlehenszinsen",
  TILGUNG: "Tilgung",
  GRUNDSTEUER: "Grundsteuer",
  VERSICHERUNG: "Versicherung",
  VERWALTUNG: "Verwaltung",
  FAHRTKOSTEN: "Fahrtkosten",
  SONSTIGE: "Sonstiges",
};

/**
 * Welche Arten je Kategorie erlaubt sind. Miete und Vorauszahlungen kommen nur herein; Kosten gehen nur hinaus.
 * Nebenkosten-Abrechnung (Nachzahlung des Mieters bzw. Erstattung an ihn), Hausgeld (Zahlung bzw. Erstattung
 * aus der Hausgeld-Abrechnung) und Sonstiges gibt es in beide Richtungen.
 */
const ERLAUBTE_ARTEN: Record<BuchungsKategorie, readonly BuchungsArt[]> = {
  MIETE: ["EINNAHME"],
  NEBENKOSTEN_VORAUSZAHLUNG: ["EINNAHME"],
  NEBENKOSTEN_ABRECHNUNG: ["EINNAHME", "AUSGABE"],
  HAUSGELD: ["AUSGABE", "EINNAHME"],
  INSTANDHALTUNG: ["AUSGABE"],
  DARLEHENSZINSEN: ["AUSGABE"],
  TILGUNG: ["AUSGABE"],
  GRUNDSTEUER: ["AUSGABE"],
  VERSICHERUNG: ["AUSGABE"],
  VERWALTUNG: ["AUSGABE"],
  FAHRTKOSTEN: ["AUSGABE"],
  SONSTIGE: ["EINNAHME", "AUSGABE"],
};

export function istBuchungsArt(wert: unknown): wert is BuchungsArt {
  return typeof wert === "string" && (BUCHUNGS_ARTEN as readonly string[]).includes(wert);
}

export function istBuchungsKategorie(wert: unknown): wert is BuchungsKategorie {
  return typeof wert === "string" && (BUCHUNGS_KATEGORIEN as readonly string[]).includes(wert);
}

/** true, wenn die Kategorie zur Art passt (z. B. Miete nur als Einnahme). */
export function kategoriePasstZuArt(kategorie: BuchungsKategorie, art: BuchungsArt): boolean {
  return ERLAUBTE_ARTEN[kategorie].includes(art);
}

/** Kategorien, die zu einer Art passen, in Anzeige-Reihenfolge. */
export function kategorienFuerArt(art: BuchungsArt): BuchungsKategorie[] {
  return BUCHUNGS_KATEGORIEN.filter((k) => kategoriePasstZuArt(k, art));
}

/**
 * Vorgabe für „steuerrelevant“: nur die Tilgung (Vermögensumschichtung) ist es nicht, alles andere schon – auch
 * Nebenkosten-Vorauszahlungen der Mieter: Umlagen sind Einnahmen aus Vermietung, die gezahlten Betriebskosten
 * (Hausgeld, Grundsteuer) stehen ihnen als Ausgaben gegenüber (bis 0.2.41 galten sie als durchlaufende Posten und
 * fehlten im Steuer-Report). Die Vorgabe lässt sich je Buchung überschreiben.
 */
export function steuerrelevantVorgabe(kategorie: BuchungsKategorie): boolean {
  return kategorie !== "TILGUNG";
}

/** true, wenn die Zinsbindung heute oder in den nächsten 12 Monaten endet (bis einschließlich heute in einem Jahr). */
export function zinsbindungEndetBald(zinsbindungBis: Date | null | undefined, heute: Date): boolean {
  if (!zinsbindungBis) return false;
  const grenze = Date.UTC(heute.getUTCFullYear() + 1, heute.getUTCMonth(), heute.getUTCDate());
  return zinsbindungBis.getTime() >= heute.getTime() && zinsbindungBis.getTime() <= grenze;
}

/** true, wenn die Zinsbindung vor heute geendet hat. */
export function zinsbindungAbgelaufen(zinsbindungBis: Date | null | undefined, heute: Date): boolean {
  return Boolean(zinsbindungBis && zinsbindungBis.getTime() < heute.getTime());
}

/** Vorzeichen für Salden: Einnahmen positiv, Ausgaben negativ. */
export function vorzeichen(art: BuchungsArt): 1 | -1 {
  return art === "EINNAHME" ? 1 : -1;
}
