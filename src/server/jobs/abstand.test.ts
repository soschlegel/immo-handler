import { describe, expect, it } from "vitest";
import { MAX_VERSUCHE, MAX_ZURUECKSTELLEN_MS, wartezeitNachVersuch, wartezeitZurueckgestellt, weitererVersuch } from "./abstand";

describe("Wiederholungsabstände", () => {
  it("wachsen: 30 s, 2 min, 8 min, 32 min, höchstens 1 h", () => {
    expect([1, 2, 3, 4, 5, 9].map(wartezeitNachVersuch)).toEqual([30_000, 120_000, 480_000, 1_920_000, 3_600_000, 3_600_000]);
    expect(wartezeitNachVersuch(0)).toBe(30_000);
  });

  it("Zurückstellen: mindestens 30 s, wächst mit der Wartezeit, höchstens 30 min, nach 24 h Schluss", () => {
    const min = 60_000;
    const std = 60 * min;
    expect(wartezeitZurueckgestellt(0)).toBe(30_000);
    expect(wartezeitZurueckgestellt(-5)).toBe(30_000);
    expect(wartezeitZurueckgestellt(10 * min)).toBe(5 * min);
    expect(wartezeitZurueckgestellt(5 * std)).toBe(30 * min);
    // kurz vor Ablauf: nicht über die 24 h hinaus (aber mindestens 30 s)
    expect(wartezeitZurueckgestellt(24 * std - 10 * min)).toBe(10 * min);
    expect(wartezeitZurueckgestellt(24 * std - 1000)).toBe(30_000);
    expect(wartezeitZurueckgestellt(MAX_ZURUECKSTELLEN_MS)).toBeNull();
    expect(wartezeitZurueckgestellt(30 * std)).toBeNull();
  });

  it("höchstens 5 Versuche", () => {
    expect(MAX_VERSUCHE).toBe(5);
    expect(weitererVersuch(4)).toBe(true);
    expect(weitererVersuch(5)).toBe(false);
  });
});
