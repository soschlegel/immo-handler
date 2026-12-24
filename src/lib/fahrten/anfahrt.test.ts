import { describe, expect, it } from "vitest";
import { anfahrtBeschreibung, anfahrtBetragCent, anfahrtRechenweg, kilometerText, leseKilometer, teileAnfahrt } from "./anfahrt";
import { KM_SATZ_BIS_JAHR, kilometersatzFuer, mitgelieferterSatz } from "./kilometersatz";

const s = (zehntelKm: number, hinUndZurueck = true, satzCent = 30) => ({ zehntelKm, hinUndZurueck, satzCent });

describe("Anfahrt", () => {
  it("liest Kilometer mit höchstens einer Nachkommastelle, nie 0", () => {
    expect(["23", "23,4", "23.4 km", " 7 "].map(leseKilometer)).toEqual([230, 234, 234, 70]);
    expect(["", "0", "0,0", "23,45", "-3", "abc", "2001"].map(leseKilometer)).toEqual(Array(7).fill(null));
    expect([230, 234].map(kilometerText)).toEqual(["23", "23,4"]);
  });
  it("Betrag (Regel 1)", () => {
    expect(anfahrtBetragCent(s(230))).toBe(1_380);
    expect(anfahrtBetragCent(s(125, false))).toBe(375);
    expect(anfahrtBetragCent(s(1, false, 35))).toBe(4); // 3,5 Cent → 4
    expect(anfahrtRechenweg(s(230))).toBe("2 × 23 km × 0,30\u00a0€ = 13,80\u00a0€");
    expect(anfahrtRechenweg(s(125, false))).toBe("12,5 km × 0,30\u00a0€ = 3,75\u00a0€");
  });
  it("Aufteilung (Regel 2): Summe = Gesamtbetrag", () => {
    expect(teileAnfahrt(1_000, 3)).toEqual([334, 333, 333]);
    expect(teileAnfahrt(1_380, 1)).toEqual([1_380]);
    for (const n of [2, 3, 7, 11]) expect(teileAnfahrt(1_379, n).reduce((a, b) => a + b, 0)).toBe(1_379);
  });
  it("Beschreibung (Regel 3) nennt Grund, Strecke und Aufteilung", () => {
    expect(anfahrtBeschreibung("HANDWERKER", "Heizung", s(230), 2)).toBe("Anfahrt: Handwerker – Heizung (2 × 23 km × 0,30\u00a0€/km = 13,80\u00a0€, aufgeteilt auf 2 Einheiten)");
    expect(anfahrtBeschreibung("SONSTIGES", "Schlüssel geholt", s(100, false), 1)).toBe("Anfahrt: Schlüssel geholt (10 km × 0,30\u00a0€/km = 3,00\u00a0€)");
  });
});

describe("Kilometersatz je Jahr", () => {
  it("eigener Satz geht vor, sonst der mitgelieferte; spätere Jahre ohne Satz → null, nie 0", () => {
    expect(kilometersatzFuer(2026, { 2026: 20 })).toBe(20);
    expect(kilometersatzFuer(2025, { 2026: 20 })).toBe(30);
    expect(kilometersatzFuer(KM_SATZ_BIS_JAHR + 1, {})).toBeNull();
    expect(kilometersatzFuer(KM_SATZ_BIS_JAHR + 1, { [KM_SATZ_BIS_JAHR + 1]: 35 })).toBe(35);
    expect(mitgelieferterSatz(2013)).toBeNull();
  });
});
