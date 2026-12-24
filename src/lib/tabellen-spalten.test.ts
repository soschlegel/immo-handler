import { describe, expect, it } from "vitest";
import { KARTEN_UNTER, LISTEN, NEBEN_DETAILFELD, sichtbareSpalten, spalte, stattSpalte, type Liste } from "./tabellen-spalten";

const listen = Object.keys(LISTEN) as Liste[];

describe("Spalten nach Breite der Tabelle", () => {
  it("am Handy (Karten) keine zusätzliche Spalte", () => {
    for (const l of listen) expect(sichtbareSpalten(l, KARTEN_UNTER - 1), l).toEqual([]);
  });
  it("neben dem Detailfeld höchstens eine zusätzliche Spalte, über alle Laptop-Breiten dieselbe", () => {
    for (const l of listen) {
      expect(sichtbareSpalten(l, NEBEN_DETAILFELD.bis).length, l).toBeLessThanOrEqual(1);
      expect(sichtbareSpalten(l, NEBEN_DETAILFELD.bis), l).toEqual(sichtbareSpalten(l, NEBEN_DETAILFELD.von));
    }
    expect(sichtbareSpalten("buchungen", 43)).toEqual(["datum"]);
    expect(sichtbareSpalten("grundsteuer", 43)).toEqual([]);
  });
  it("ohne Detailfeld (1280 px: 59 rem) kommen Nebenspalten dazu, sehr breit alle", () => {
    expect(sichtbareSpalten("buchungen", 59)).toEqual(["datum", "ort"]);
    for (const l of listen) expect(sichtbareSpalten(l, 200), l).toEqual(Object.keys(LISTEN[l]));
  });
  it("Spalte und Gegenstück unter dem Titel wechseln an derselben Stelle", () => {
    expect(spalte("buchungen", "ort")).toBe("hidden @4xl:table-cell");
    expect(stattSpalte("buchungen", "ort")).toBe("@4xl:hidden");
  });
});
