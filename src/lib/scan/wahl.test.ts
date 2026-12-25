// Vorschlag gegen Wahl (Paket „scan“): Ein Vorschlag wird nie als Entscheidung des Anwenders ausgegeben.

import { describe, expect, it } from "vitest";
import { GANZES_BILD, dreheReihenfolge, type Viereck } from "./geometrie";
import { alsVorschlag, blattStand, geltenderZuschnitt, gleicherZuschnitt } from "./wahl";

const blatt: Viereck = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.12 }, { x: 0.88, y: 0.9 }, { x: 0.12, y: 0.92 }];

describe("Vorschlag und Wahl", () => {
  it("ohne Entscheidung gilt der sichere Vorschlag, sonst das Original", () => {
    expect([blattStand(blatt, null), geltenderZuschnitt(blatt, null)]).toEqual(["vorschlag", alsVorschlag(blatt)]);
    expect([blattStand(null, null), geltenderZuschnitt(null, null)]).toEqual(["unsicher", null]);
  });

  it("die Entscheidung des Anwenders geht vor", () => {
    const eigene = { ecken: GANZES_BILD, drehung: 0 as const, papier: true };
    expect([blattStand(blatt, "original"), geltenderZuschnitt(blatt, "original")]).toEqual(["original", null]);
    expect([blattStand(blatt, eigene), geltenderZuschnitt(blatt, eigene)]).toEqual(["zugeschnitten", eigene]);
    expect([blattStand(null, eigene), geltenderZuschnitt(null, eigene)]).toEqual(["zugeschnitten", eigene]);
    expect(blattStand(blatt, alsVorschlag(blatt))).toBe("zugeschnitten");
  });

  it("neu gerechnet wird nur, wenn sich das Ergebnis ändert", () => {
    const a = alsVorschlag(blatt);
    expect(gleicherZuschnitt(a, { ...a, ecken: [...blatt] as unknown as Viereck })).toBe(true);
    expect(gleicherZuschnitt(a, { ...a, papier: true })).toBe(false);
    expect(gleicherZuschnitt(a, { ...a, ecken: dreheReihenfolge(blatt), drehung: 1 })).toBe(false);
    expect([gleicherZuschnitt(null, undefined), gleicherZuschnitt(a, null)]).toEqual([true, false]);
  });
});
