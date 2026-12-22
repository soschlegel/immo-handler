import { describe, expect, it } from "vitest";
import { leseEingaben } from "./eingaben";
import { anteil, beginnAus, euro, monatPlus, prozent, rundeDiv } from "./rechnen";

describe("rundeDiv", () => {
  it("rundet kaufmännisch, halbe vom Nullpunkt weg", () => {
    expect(rundeDiv(5, 2)).toBe(3); // 2,5 → 3
    expect(rundeDiv(-5, 2)).toBe(-3); // −2,5 → −3
    expect(rundeDiv(7, 2)).toBe(4);
    expect(rundeDiv(-7, 2)).toBe(-4);
    expect(rundeDiv(1, 3)).toBe(0);
    expect(rundeDiv(2, 3)).toBe(1);
    expect(rundeDiv(-2, 3)).toBe(-1);
    expect(rundeDiv(5, -2)).toBe(-3);
  });

  it("liefert nie −0", () => {
    expect(Object.is(rundeDiv(-1, 3), 0)).toBe(true);
    expect(Object.is(rundeDiv(0, 7), 0)).toBe(true);
  });

  it("ist exakt bei großen Zählern", () => {
    expect(rundeDiv(9_007_199_254_740_991, 1)).toBe(9_007_199_254_740_991);
    expect(rundeDiv(10_000_000_000 * 10_000, 120_000)).toBe(833_333_333);
  });

  it("wirft bei Division durch 0", () => {
    expect(() => rundeDiv(1, 0)).toThrow();
  });
});

describe("anteil", () => {
  it("rechnet über 2^53 exakt mit BigInt", () => {
    // 1e10 × 1e10 / 3e9 = 33 333 333 333,33… → 33 333 333 333
    expect(anteil(10_000_000_000, 10_000_000_000, 3_000_000_000)).toBe(33_333_333_333);
    expect(anteil(-10_000_000_000, 10_000_000_000, 4_000_000_000)).toBe(-25_000_000_000);
  });
});

describe("Monate", () => {
  it("monatPlus über Jahresgrenzen, auch rückwärts", () => {
    expect(monatPlus("2026-12", 1)).toBe("2027-01");
    expect(monatPlus("2027-01", -1)).toBe("2026-12");
    expect(monatPlus("2026-01", -13)).toBe("2024-12");
    expect(monatPlus("2026-05", 120)).toBe("2036-05");
    expect(monatPlus("2026-05", 0)).toBe("2026-05");
  });

  it("beginnAus: Eingabe oder Monat des Stichtags", () => {
    const ohne = leseEingaben({});
    expect(beginnAus(ohne, new Date(Date.UTC(2026, 11, 21)))).toBe("2026-12");
    const mit = leseEingaben({ finanzierung: { beginn: "2027-03" } });
    expect(beginnAus(mit, new Date(Date.UTC(2026, 11, 21)))).toBe("2027-03");
    // Stichtag als Kalendertag um 00:00 UTC (heute()): unabhängig von der Zeitzone des Prozesses
    const tz = process.env.TZ;
    try {
      process.env.TZ = "America/New_York";
      expect(beginnAus(ohne, new Date(Date.UTC(2027, 0, 1)))).toBe("2027-01");
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});

describe("Formatierung", () => {
  it("euro und prozent", () => {
    expect(euro(123_456_78)).toBe("123.456,78\u00a0€");
    expect(euro(-5)).toBe("−0,05\u00a0€");
    expect(prozent(650)).toBe("6,5\u00a0%");
    expect(prozent(200)).toBe("2\u00a0%");
    expect(prozent(357)).toBe("3,57\u00a0%");
  });
});
