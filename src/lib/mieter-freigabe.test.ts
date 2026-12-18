import { describe, expect, it } from "vitest";
import { dokumentFreigabeErlaubt, freigabeBezeichnung, kontaktFreigabeErlaubt } from "./mieter-freigabe";

describe("Freigabe für Mieter je Ort", () => {
  it("Dokumente: Mietverhältnis, Nebenkosten-Abrechnung und Wohnobjekt ja; Wohnung, Hausgeld, ohne Ort nein", () => {
    expect(dokumentFreigabeErlaubt("mietverhaeltnis")).toBe(true);
    expect(dokumentFreigabeErlaubt("wohnobjekt")).toBe(true);
    expect(dokumentFreigabeErlaubt("abrechnung", "NEBENKOSTEN")).toBe(true);
    expect(dokumentFreigabeErlaubt("abrechnung", "HAUSGELD")).toBe(false);
    expect(dokumentFreigabeErlaubt("abrechnung", null)).toBe(false);
    expect(dokumentFreigabeErlaubt("wohnung")).toBe(false);
    expect(dokumentFreigabeErlaubt(null)).toBe(false);
  });

  it("Kontakte nur am Wohnobjekt", () => {
    expect(kontaktFreigabeErlaubt("wohnobjekt")).toBe(true);
    expect(kontaktFreigabeErlaubt("mietverhaeltnis")).toBe(false);
  });

  it("Bezeichnung am Wohnobjekt „für alle Mieter des Objekts“", () => {
    expect(freigabeBezeichnung("wohnobjekt")).toBe("für alle Mieter des Objekts");
    expect(freigabeBezeichnung("mietverhaeltnis")).toBe("für Mieter");
  });
});
