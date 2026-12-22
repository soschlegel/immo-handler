// Grunderwerbsteuer je Bundesland als Vorgabe für den Kaufrechner (Paket „kaufrechner“).
//
// STAND 22.12.2026: Alle 16 Sätze stimmen mit mehreren Übersichten für 2026 überein (eine amtliche Sammelquelle gibt
// es nicht; die Länder legen die Sätze selbst fest und ändern sie gelegentlich). In der Oberfläche ist der Satz je
// Szenario überschreibbar. `sicher: false` markiert Sätze, bei denen eine jüngere Änderung möglich ist – die
// Oberfläche weist dann zusätzlich darauf hin.

export const GRUNDERWERBSTEUER_STAND = "22.12.2026";

export interface Bundesland {
  kuerzel: string;
  name: string;
  /** Steuersatz in Basispunkten (6,5 % = 650) */
  satzBp: number;
  sicher: boolean;
}

export const BUNDESLAENDER: readonly Bundesland[] = [
  { kuerzel: "BW", name: "Baden-Württemberg", satzBp: 500, sicher: true },
  { kuerzel: "BY", name: "Bayern", satzBp: 350, sicher: true },
  { kuerzel: "BE", name: "Berlin", satzBp: 600, sicher: true },
  { kuerzel: "BB", name: "Brandenburg", satzBp: 650, sicher: true },
  { kuerzel: "HB", name: "Bremen", satzBp: 550, sicher: true },
  { kuerzel: "HH", name: "Hamburg", satzBp: 550, sicher: true },
  { kuerzel: "HE", name: "Hessen", satzBp: 600, sicher: true },
  { kuerzel: "MV", name: "Mecklenburg-Vorpommern", satzBp: 600, sicher: true },
  { kuerzel: "NI", name: "Niedersachsen", satzBp: 500, sicher: true },
  { kuerzel: "NW", name: "Nordrhein-Westfalen", satzBp: 650, sicher: true },
  { kuerzel: "RP", name: "Rheinland-Pfalz", satzBp: 500, sicher: true },
  { kuerzel: "SL", name: "Saarland", satzBp: 650, sicher: true },
  { kuerzel: "SN", name: "Sachsen", satzBp: 550, sicher: true },
  { kuerzel: "ST", name: "Sachsen-Anhalt", satzBp: 500, sicher: true },
  { kuerzel: "SH", name: "Schleswig-Holstein", satzBp: 650, sicher: true },
  { kuerzel: "TH", name: "Thüringen", satzBp: 500, sicher: true },
];

export const BUNDESLAND_KUERZEL = BUNDESLAENDER.map((b) => b.kuerzel) as readonly string[];

/** Satz, wenn das Bundesland unbekannt ist (höchster üblicher Satz, damit nichts zu günstig erscheint). */
export const GRUNDERWERBSTEUER_UNBEKANNT_BP = 650;

export function bundeslandZu(kuerzel: string | null | undefined): Bundesland | null {
  return BUNDESLAENDER.find((b) => b.kuerzel === kuerzel) ?? null;
}

/** Vorgabe für den Steuersatz: Satz des Bundeslands, sonst `GRUNDERWERBSTEUER_UNBEKANNT_BP`. */
export function grunderwerbsteuerVorgabeBp(kuerzel: string | null | undefined): number {
  return bundeslandZu(kuerzel)?.satzBp ?? GRUNDERWERBSTEUER_UNBEKANNT_BP;
}
