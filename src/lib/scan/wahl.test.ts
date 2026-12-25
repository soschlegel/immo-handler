// Vorschlag gegen Wahl (Paket „scan“): Ein Vorschlag wird nie als Entscheidung des Anwenders ausgegeben.

import { describe, expect, it } from "vitest";
import { GANZES_BILD, dreheReihenfolge, type Viereck } from "./geometrie";
import { alsVorschlag, blattStand, geltenderZuschnitt, gleicherZuschnitt } from "./wahl";

const blatt: Viereck = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.12 }, { x: 0.88, y: 0.9 }, { x: 0.12, y: 0.92 }];

describe("Vorschlag und Wahl", () => {
  it("ohne Entscheidung gilt der sichere Vorschlag, sonst das Original", () => {
    expect([blattStand(blatt, null, true), geltenderZuschnitt(blatt, null, true)]).toEqual(["vorschlag", alsVorschlag(blatt)]);
    expect([blattStand(null, null, true), geltenderZuschnitt(null, null, true)]).toEqual(["unsicher", null]);
  });

  it("die Entscheidung des Anwenders geht vor", () => {
    const eigene = { ecken: GANZES_BILD, drehung: 0 as const, papier: true };
    expect([blattStand(blatt, "original", true), geltenderZuschnitt(blatt, "original", true)]).toEqual(["original", null]);
    expect([blattStand(blatt, eigene, true), geltenderZuschnitt(blatt, eigene, true)]).toEqual(["zugeschnitten", eigene]);
    expect([blattStand(null, eigene, true), geltenderZuschnitt(null, eigene, true)]).toEqual(["zugeschnitten", eigene]);
    expect(blattStand(blatt, alsVorschlag(blatt), true)).toBe("zugeschnitten");
  });

  it("ohne Vorauswahl bleibt das Original, der Vorschlag ist noch zu haben und die eigene Wahl gilt", () => {
    expect([blattStand(blatt, null, false), geltenderZuschnitt(blatt, null, false)]).toEqual(["erkannt", null]);
    expect([blattStand(null, null, false), geltenderZuschnitt(null, null, false)]).toEqual(["unsicher", null]);
    expect(geltenderZuschnitt(blatt, alsVorschlag(blatt), false)).toEqual(alsVorschlag(blatt));
    expect(blattStand(blatt, "original", false)).toBe("original");
  });

  it("neu gerechnet wird nur, wenn sich das Ergebnis ändert", () => {
    const a = alsVorschlag(blatt);
    expect(gleicherZuschnitt(a, { ...a, ecken: [...blatt] as unknown as Viereck })).toBe(true);
    expect(gleicherZuschnitt(a, { ...a, papier: true })).toBe(false);
    expect(gleicherZuschnitt(a, { ...a, ecken: dreheReihenfolge(blatt), drehung: 1 })).toBe(false);
    expect([gleicherZuschnitt(null, undefined), gleicherZuschnitt(a, null)]).toEqual([true, false]);
  });
});
