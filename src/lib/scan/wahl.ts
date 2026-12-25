// Was mit einem Foto geschieht (Paket „scan“): Regeln für Vorschlag und Wahl, rein und ohne Browser.
//
// „Ersatzwert ist keine Wahl“ (AGENTS.md): `wahl` hält nur fest, was der Anwender selbst entschieden hat. Ohne Wahl gilt der
// Vorschlag der App, falls sie das Blatt sicher erkannt hat, sonst das Original. Die Oberfläche unterscheidet beides sichtbar.
//
// Persönliche Einstellung „Zuschneiden vorschlagen“ (Paket „ansicht“, Vorgabe an): Ist sie aus (`vorauswahl` false), bleibt ohne Wahl
// immer das Original. Der erkannte Vorschlag lässt sich weiter übernehmen, Zuschneiden von Hand geht wie bisher.

import type { Drehung, Viereck } from "./geometrie";

export interface Zuschnitt {
  /** relativ zum aufrechten Foto; die Reihenfolge enthält die Drehung (geometrie.ts) */
  ecken: Viereck;
  /** so oft um 90° gedreht zeigt der Dialog das Foto */
  drehung: Drehung;
  papier: boolean;
}

export type Wahl = "original" | Zuschnitt | null;

export type BlattStand =
  /** sicher erkannt, noch nichts entschieden: gespeichert wird der Vorschlag */
  | "vorschlag"
  /** vom Anwender übernommen oder selbst gesetzt */
  | "zugeschnitten"
  /** Anwender behält das Original */
  | "original"
  /** sicher erkannt, aber die Person möchte keine Vorauswahl: das Original bleibt, bis sie etwas anderes wählt */
  | "erkannt"
  /** nichts Sicheres erkannt, noch nichts entschieden: das Original bleibt */
  | "unsicher";

export const alsVorschlag = (erkannt: Viereck): Zuschnitt => ({ ecken: erkannt, drehung: 0, papier: false });

export function blattStand(erkannt: Viereck | null, wahl: Wahl, vorauswahl: boolean): BlattStand {
  if (wahl === "original") return "original";
  if (wahl) return "zugeschnitten";
  return erkannt ? (vorauswahl ? "vorschlag" : "erkannt") : "unsicher";
}

/** Womit gespeichert wird; null = Original */
export function geltenderZuschnitt(erkannt: Viereck | null, wahl: Wahl, vorauswahl: boolean): Zuschnitt | null {
  if (wahl === "original") return null;
  return wahl ?? (erkannt && vorauswahl ? alsVorschlag(erkannt) : null);
}

export function gleicherZuschnitt(a: Zuschnitt | null | undefined, b: Zuschnitt | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  // `drehung` betrifft nur die Ansicht; im Ergebnis steckt sie in der Reihenfolge der Ecken.
  return a.papier === b.papier && a.ecken.every((p, i) => p.x === b.ecken[i].x && p.y === b.ecken[i].y);
}
