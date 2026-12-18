import { describe, expect, it } from "vitest";
import {
  co2AnteilVorschlag,
  co2AnteilWirksam,
  ergaenzeVorschlaege,
  ergebnisVorschlag,
  MELDUNG_CO2_UEBER_KOSTEN,
  MELDUNG_CO2_UEBER_UMLAGEFAEHIG,
  prozentZuHundertstel,
  pruefeCo2Anteil,
} from "./abrechnung";

describe("co2AnteilVorschlag", () => {
  it("Kosten × Prozent, kaufmännisch gerundet", () => {
    expect(co2AnteilVorschlag(12345, "40")).toBe(4938); // 4938,0
    expect(co2AnteilVorschlag(12345, "40.5")).toBe(5000); // 4999,725 → 5000
    expect(co2AnteilVorschlag(101, "50")).toBe(51); // 50,5 → 51 (halbe Cent aufrunden)
    expect(co2AnteilVorschlag(99, "50")).toBe(50); // 49,5 → 50
    expect(co2AnteilVorschlag(98, "50")).toBe(49);
    expect(co2AnteilVorschlag(-101, "50")).toBe(-51); // weg von null
    expect(co2AnteilVorschlag(10000, 0)).toBe(0);
    expect(co2AnteilVorschlag(10000, "100")).toBe(10000);
    expect(co2AnteilVorschlag(10000, "33,33")).toBe(3333);
  });

  it("ohne Kosten oder Prozent kein Vorschlag; Prozent außerhalb 0–100 ungültig", () => {
    expect(co2AnteilVorschlag(null, "40")).toBeNull();
    expect(co2AnteilVorschlag(10000, null)).toBeNull();
    expect(co2AnteilVorschlag(10000, "")).toBeNull();
    expect(co2AnteilVorschlag(10000, "101")).toBeNull();
    expect(prozentZuHundertstel("-1")).toBeNull();
    expect(prozentZuHundertstel("abc")).toBeNull();
    expect(prozentZuHundertstel("12,34")).toBe(1234);
  });

  it("eingegebener Betrag hat Vorrang vor dem Vorschlag", () => {
    expect(co2AnteilWirksam({ co2KostenCent: 10000, co2AnteilVermieterProzent: "40", co2AnteilVermieterCent: 3999 })).toBe(3999);
    expect(co2AnteilWirksam({ co2KostenCent: 10000, co2AnteilVermieterProzent: "40", co2AnteilVermieterCent: null })).toBe(4000);
    expect(co2AnteilWirksam({ co2KostenCent: null, co2AnteilVermieterProzent: null, co2AnteilVermieterCent: null })).toBeNull();
  });
});

describe("Ergebnis mit CO2-Anteil", () => {
  const werte = { gesamtCent: 300000, umlagefaehigCent: 200000, vorauszahlungenCent: 180000 };

  it("NEBENKOSTEN: umlagefähig − CO2-Anteil Vermieter − Vorauszahlungen", () => {
    expect(ergebnisVorschlag("NEBENKOSTEN", { ...werte, co2AnteilVermieterCent: 5000 })).toBe(15000);
    expect(ergebnisVorschlag("NEBENKOSTEN", { ...werte, co2AnteilVermieterCent: 30000 })).toBe(-10000);
  });

  it("ohne CO2-Angaben wie bisher", () => {
    expect(ergebnisVorschlag("NEBENKOSTEN", werte)).toBe(20000);
    expect(ergebnisVorschlag("NEBENKOSTEN", { ...werte, co2AnteilVermieterCent: null })).toBe(20000);
  });

  it("HAUSGELD: CO2 ist nur Angabe", () => {
    expect(ergebnisVorschlag("HAUSGELD", { ...werte, co2AnteilVermieterCent: 5000 })).toBe(120000);
  });

  it("ergaenzeVorschlaege zieht den Anteil bei NEBENKOSTEN ab, eingegebenes Ergebnis bleibt", () => {
    const leer = { gesamtCent: null, umlagefaehigCent: null, nichtUmlagefaehigCent: null, vorauszahlungenCent: null, ergebnisCent: null };
    const posten = [
      { betragCent: 100000, umlagefaehig: true },
      { betragCent: 20000, umlagefaehig: false },
    ];
    expect(ergaenzeVorschlaege("NEBENKOSTEN", leer, posten, 90000, 4000).ergebnisCent).toBe(6000);
    expect(ergaenzeVorschlaege("NEBENKOSTEN", leer, posten, 90000).ergebnisCent).toBe(10000);
    expect(ergaenzeVorschlaege("NEBENKOSTEN", { ...leer, ergebnisCent: 1 }, posten, 90000, 4000).ergebnisCent).toBe(1);
    expect(ergaenzeVorschlaege("HAUSGELD", { ...leer, vorauszahlungenCent: 100000 }, posten, null, 4000).ergebnisCent).toBe(20000);
  });
});

describe("pruefeCo2Anteil", () => {
  it("nicht größer als CO2-Kosten (beide Arten)", () => {
    expect(pruefeCo2Anteil("HAUSGELD", 5001, 5000, null)).toBe(MELDUNG_CO2_UEBER_KOSTEN);
    expect(pruefeCo2Anteil("NEBENKOSTEN", 5001, 5000, 999999)).toBe(MELDUNG_CO2_UEBER_KOSTEN);
    expect(pruefeCo2Anteil("NEBENKOSTEN", 5000, 5000, 999999)).toBeNull();
  });

  it("bei NEBENKOSTEN nicht größer als umlagefähig; fehlende Vergleichsgröße prüft nicht", () => {
    expect(pruefeCo2Anteil("NEBENKOSTEN", 3000, null, 2999)).toBe(MELDUNG_CO2_UEBER_UMLAGEFAEHIG);
    expect(pruefeCo2Anteil("NEBENKOSTEN", 3000, null, 3000)).toBeNull();
    expect(pruefeCo2Anteil("HAUSGELD", 3000, null, 1)).toBeNull();
    expect(pruefeCo2Anteil("NEBENKOSTEN", 3000, null, null)).toBeNull();
    expect(pruefeCo2Anteil("NEBENKOSTEN", null, 1, 1)).toBeNull();
  });
});
