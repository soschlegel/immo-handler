import { describe, expect, it } from "vitest";
import { formatiereBp, leseProzentInBp } from "./prozent";

describe("Prozent in Basispunkten", () => {
  it("Anzeige: geschütztes Leerzeichen, echtes Minus, Stellen je Aufrufer", () => {
    expect(formatiereBp(350, "zwei")).toBe("3,50\u00a0%");
    expect(formatiereBp(350, "ohneNullen")).toBe("3,5\u00a0%");
    expect(formatiereBp(5000, "ganzOderZwei")).toBe("50\u00a0%");
    expect(formatiereBp(3333, "ganzOderZwei")).toBe("33,33\u00a0%");
    expect(formatiereBp(-125, "zwei")).toBe("\u22121,25\u00a0%");
    expect(formatiereBp(123_456, "zwei")).toBe("1.234,56\u00a0%");
  });

  it("Eingabe: Grenzen und Punkt ohne Stellen je Aufrufer", () => {
    expect(leseProzentInBp("3,5 %", { min: 0, max: 10_000, punktOhneStellen: false })).toBe(350);
    expect(leseProzentInBp("3.", { min: 0, max: 10_000, punktOhneStellen: false })).toBeNull();
    expect(leseProzentInBp("3.", { min: 0, max: 10_000, punktOhneStellen: true })).toBe(300);
    expect(leseProzentInBp("0", { min: 1, max: 10_000, punktOhneStellen: false })).toBeNull();
    expect(leseProzentInBp(100, { min: 1, max: 10_000, punktOhneStellen: false })).toBe(10_000);
    expect(leseProzentInBp("100,01", { min: 1, max: 10_000, punktOhneStellen: false })).toBeNull();
  });
});
