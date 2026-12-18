import { describe, expect, it } from "vitest";
import { istGesperrt, MAX_FEHLVERSUCHE, nachFehlversuch, SPERRE_MS } from "./sperre";

describe("Sperre nach Fehlversuchen", () => {
  const jetzt = new Date("2026-12-18T12:00:00Z");

  it("zählt bis 4 hoch, sperrt beim 5. für 15 Minuten und setzt den Zähler zurück", () => {
    let stand = 0;
    for (let i = 1; i < MAX_FEHLVERSUCHE; i++) {
      const r = nachFehlversuch(stand, jetzt);
      expect(r).toEqual({ fehlversuche: i, gesperrtBis: null, neuGesperrt: false });
      stand = r.fehlversuche;
    }
    const r = nachFehlversuch(stand, jetzt);
    expect(r.neuGesperrt).toBe(true);
    expect(r.fehlversuche).toBe(0);
    expect(r.gesperrtBis?.getTime()).toBe(jetzt.getTime() + SPERRE_MS);
    expect(SPERRE_MS).toBe(15 * 60 * 1000);
  });

  it("gesperrt nur bis zum Zeitpunkt", () => {
    const bis = new Date(jetzt.getTime() + 1000);
    expect(istGesperrt(null, jetzt)).toBe(false);
    expect(istGesperrt(bis, jetzt)).toBe(true);
    expect(istGesperrt(bis, new Date(bis.getTime()))).toBe(false);
  });
});
