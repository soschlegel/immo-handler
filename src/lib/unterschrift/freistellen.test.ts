import { describe, expect, it } from "vitest";
import { stelleFrei, type RgbaBild } from "./freistellen";
import { testUnterschrift } from "./test-hilfe";

const deckung = (b: RgbaBild, x: number, y: number) => b.daten[(y * b.breite + x) * 4 + 3];

describe("Unterschrift freistellen", () => {
  it("macht ungleichmäßig helles Papier durchsichtig, behält die Tinte und beschneidet den Rand", () => {
    const t = testUnterschrift();
    const r = stelleFrei(t);
    if (!r.ok) throw new Error(r.grund);
    const { breite, hoehe } = r.bild;
    expect(Math.abs(breite - (t.linie.x1 - t.linie.x0))).toBeLessThan(12);
    expect(Math.abs(hoehe - (t.linie.y1 - t.linie.y0))).toBeLessThan(24);
    for (const [x, y] of [[0, 0], [breite - 1, 0], [0, hoehe - 1], [breite - 1, hoehe - 1]]) expect(deckung(r.bild, x, y)).toBe(0);
    let [deckend, halb] = [0, 0];
    for (let i = 3; i < r.bild.daten.length; i += 4) {
      if (r.bild.daten[i] === 255) deckend++;
      else if (r.bild.daten[i] > 0) halb++;
    }
    expect(deckend).toBeGreaterThan(2000);
    expect(halb).toBeLessThan(deckend / 10); // kein grauer Schleier vom Papier
    expect([...r.bild.daten.subarray(0, 4)]).toEqual([0, 0, 0, 0]); // das Papier ist weg, nicht nur unsichtbar
  });

  it("schon durchsichtiger Hintergrund zählt als Papier", () => {
    const t = testUnterschrift({ papier: [0, 0] });
    for (let i = 0; i < t.daten.length; i += 4) if (t.daten[i] === 0) t.daten[i + 3] = 0;
    const r = stelleFrei(t);
    expect(r.ok && r.bild.breite).toBeGreaterThan(300);
    expect(r.ok && deckung(r.bild, 0, 0)).toBe(0);
  });

  it("meldet leeres Papier und dunklen Hintergrund, statt etwas Falsches zu liefern", () => {
    expect(stelleFrei(testUnterschrift({ leer: true }))).toEqual({ ok: false, grund: "leer" });
    expect(stelleFrei(testUnterschrift({ papier: [60, 40], tinte: [250, 250, 250] }))).toEqual({ ok: false, grund: "dunkel" });
  });

  it("einzelne Staubkörner vergrößern den Ausschnitt nicht", () => {
    const t = testUnterschrift();
    t.daten.set([0, 0, 0, 255], (5 * t.breite + 5) * 4);
    const r = stelleFrei(t);
    expect(r.ok && r.bild.breite).toBeLessThan(420);
  });
});
