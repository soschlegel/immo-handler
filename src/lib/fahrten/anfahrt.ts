// „Anfahrt erfassen“ (Paket „steuer2“): eine Fahrt zur Einheit als normale Buchung der Kategorie Fahrtkosten. Reine
// Funktionen für Dienst und Formular (dieselbe Rechnung). Strecken in Zehntel-Kilometern, Beträge in Cent. Der Satz je
// gefahrenem Kilometer und der Rechtsstand stehen in `kilometersatz.ts`.
//
// Regeln:
// 1. Betrag = Wege (2 bei Hin- und Rückfahrt, sonst 1) × einfache Entfernung × Satz, kaufmännisch auf ganze Cent.
//    Beispiel: 23 km, hin und zurück, 0,30 € → 2 × 23 km × 0,30 € = 13,80 €. Beispiel: 12,5 km, nur hin → 3,75 €.
// 2. Gilt die Fahrt für mehrere Einheiten desselben Objekts, wird der Betrag gleichmäßig geteilt statt doppelt gezählt;
//    Restcent gehen an die zuerst genannten Einheiten (`teileCent`), die Summe ist genau der Gesamtbetrag.
//    Beispiel: 10,00 € auf drei Einheiten → 3,34 €, 3,33 €, 3,33 €.
// 3. Die Beschreibung der Buchung beginnt mit „Anfahrt: “ und nennt Grund und Strecke, bei mehreren Einheiten auch den
//    Gesamtbetrag. Daran ist die Herkunft zu erkennen; eine eigene Fahrtenliste gibt es nicht.
//    Beispiel: „Anfahrt: Handwerker – Heizung (2 × 23 km × 0,30 €/km = 13,80 €, aufgeteilt auf 2 Einheiten)“.

import { teileCent } from "@/lib/eigentum";
import { euroText } from "@/lib/geld";
import { anteil } from "@/lib/kaufrechner/rechnen";

export const ANFAHRT_GRUENDE = ["BESICHTIGUNG", "UEBERGABE", "HANDWERKER", "EIGENTUEMERVERSAMMLUNG", "ZAEHLERABLESUNG", "SONSTIGES"] as const;
export type AnfahrtGrund = (typeof ANFAHRT_GRUENDE)[number];

export const ANFAHRT_GRUND_TEXT: Record<AnfahrtGrund, string> = {
  BESICHTIGUNG: "Besichtigung",
  UEBERGABE: "Übergabe",
  HANDWERKER: "Handwerker",
  EIGENTUEMERVERSAMMLUNG: "Eigentümerversammlung",
  ZAEHLERABLESUNG: "Zählerablesung",
  SONSTIGES: "Sonstiges",
};

/** Höchste einfache Entfernung: 2.000 km (CHECK in der Datenbank). */
export const MAX_ZEHNTEL_KM = 20_000;

/** „23“, „23,4“, „23.4 km“ → Zehntel-Kilometer; sonst null (auch 0). */
export function leseKilometer(eingabe: string): number | null {
  const t = /^(\d{1,4})(?:[.,](\d))?$/.exec(eingabe.trim().replace(/\s*km$/i, ""));
  if (!t) return null;
  const n = Number(t[1]) * 10 + Number(t[2] ?? 0);
  return n > 0 && n <= MAX_ZEHNTEL_KM ? n : null;
}

/** Zehntel-Kilometer → „23“ bzw. „23,4“. */
export function kilometerText(zehntelKm: number): string {
  const rest = zehntelKm % 10;
  return `${(zehntelKm - rest) / 10}${rest ? `,${rest}` : ""}`;
}

export interface Strecke {
  zehntelKm: number;
  hinUndZurueck: boolean;
  satzCent: number;
}

/** Regel 1. */
export function anfahrtBetragCent(s: Strecke): number {
  return anteil(s.zehntelKm * (s.hinUndZurueck ? 2 : 1), s.satzCent, 10);
}

/** „2 × 23 km × 0,30 €“ */
function streckeText(s: Strecke): string {
  return `${s.hinUndZurueck ? "2 × " : ""}${kilometerText(s.zehntelKm)} km × ${euroText(s.satzCent)}`;
}

/** Rechenweg fürs Formular: „2 × 23 km × 0,30 € = 13,80 €“ */
export function anfahrtRechenweg(s: Strecke): string {
  return `${streckeText(s)} = ${euroText(anfahrtBetragCent(s))}`;
}

/** Regel 2: gleiche Teile in der Reihenfolge der Einheiten, Summe = Betrag. */
export function teileAnfahrt(betragCent: number, einheiten: number): number[] {
  return teileCent(betragCent, Array.from({ length: einheiten }, (_, i) => ({ eigentuemerId: String(i), basispunkte: 1 })));
}

/** Regel 3. */
export function anfahrtBeschreibung(grund: AnfahrtGrund, naeheres: string | null, s: Strecke, einheiten: number): string {
  const anlass = grund === "SONSTIGES" ? (naeheres ?? ANFAHRT_GRUND_TEXT.SONSTIGES) : `${ANFAHRT_GRUND_TEXT[grund]}${naeheres ? ` – ${naeheres}` : ""}`;
  return `Anfahrt: ${anlass} (${streckeText(s)}/km = ${euroText(anfahrtBetragCent(s))}${einheiten > 1 ? `, aufgeteilt auf ${einheiten} Einheiten` : ""})`;
}
