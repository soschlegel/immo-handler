import { describe, expect, it } from "vitest";
import { anteiligCent, einheitenText, einheitText, jahresAnteil, nutzungAm, tageImJahrVon } from "./nutzung";

const d = (t: string) => new Date(`${t}T00:00:00Z`);

describe("Nutzung einer Einheit", () => {
  const mvs = [{ beginn: d("2024-01-01"), ende: d("2024-12-31") }];
  const selbst = [{ beginn: d("2025-01-01"), ende: null }];

  it("bestimmt den Zustand am Stichtag: vermietet, selbst genutzt oder leer", () => {
    expect(nutzungAm(mvs, selbst, d("2024-06-01"))).toBe("vermietet");
    expect(nutzungAm(mvs, selbst, d("2024-12-31"))).toBe("vermietet");
    expect(nutzungAm(mvs, selbst, d("2025-01-01"))).toBe("selbst");
    expect(nutzungAm(mvs, selbst, d("2023-06-01"))).toBe("leer");
    expect(nutzungAm([], [{ beginn: d("2025-01-01"), ende: d("2025-03-31") }], d("2025-04-01"))).toBe("leer");
  });

  it("ein Mietverhältnis gewinnt, falls sich Altdaten doch überschneiden", () => {
    expect(nutzungAm(mvs, [{ beginn: d("2024-06-01"), ende: null }], d("2024-06-01"))).toBe("vermietet");
  });

  it("zählt Tage im Jahr taggenau, Beginn und Ende inklusive", () => {
    expect(tageImJahrVon({ beginn: d("2025-07-01"), ende: null }, 2025)).toBe(184);
    expect(tageImJahrVon({ beginn: d("2024-02-01"), ende: d("2024-02-29") }, 2024)).toBe(29);
    expect(tageImJahrVon({ beginn: d("2026-01-01"), ende: null }, 2025)).toBe(0);
    expect(tageImJahrVon({ beginn: d("2020-01-01"), ende: d("2024-12-31") }, 2025)).toBe(0);
  });

  it("teilt das Jahr in selbst genutzte und übrige Tage (auch Schaltjahr)", () => {
    expect(jahresAnteil([], 2025)).toEqual({ tage: 365, selbstTage: 0, jahrestage: 365 });
    expect(jahresAnteil(selbst, 2025)).toEqual({ tage: 0, selbstTage: 365, jahrestage: 365 });
    expect(jahresAnteil([{ beginn: d("2024-01-01"), ende: d("2024-01-31") }, { beginn: d("2024-12-01"), ende: null }], 2024)).toEqual({
      tage: 366 - 62,
      selbstTage: 62,
      jahrestage: 366,
    });
  });

  it("rechnet anteilige Beträge kaufmännisch gerundet", () => {
    expect(anteiligCent(36500, { tage: 181, jahrestage: 365 })).toBe(18100);
    expect(anteiligCent(10000, { tage: 181, jahrestage: 365 })).toBe(4959);
    expect(anteiligCent(-10000, { tage: 181, jahrestage: 365 })).toBe(-4959);
    expect(anteiligCent(999, { tage: 365, jahrestage: 365 })).toBe(999);
    expect(anteiligCent(999, { tage: 0, jahrestage: 365 })).toBe(0);
  });

  it("benennt die Art, unbekannte Werte als Wohnung", () => {
    expect(einheitText("HAUS")).toBe("Haus");
    expect(einheitText("STELLPLATZ")).toBe("Stellplatz");
    expect(einheitText(undefined)).toBe("Wohnung");
  });

  it("fasst Einheiten nach Art zusammen", () => {
    expect(einheitenText([])).toBe("keine Einheit");
    expect(einheitenText(["HAUS"])).toBe("1 Haus");
    expect(einheitenText(["WOHNUNG", "STELLPLATZ", "WOHNUNG"])).toBe("2 Wohnungen · 1 Stellplatz");
  });
});
