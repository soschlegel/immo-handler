import { describe, expect, it } from "vitest";
import { hatOrtAngabe, leseOrt, ortFelder, ortSchluessel, ortVon } from "./dokument-ort";

describe("Ort eines Dokuments", () => {
  it("liest „art:id“ oder genau ein Id-Feld", () => {
    expect(leseOrt({ ort: "wohnung:abc" })).toEqual({ art: "wohnung", id: "abc" });
    expect(leseOrt({ abrechnungId: "x1" })).toEqual({ art: "abrechnung", id: "x1" });
    expect(leseOrt({ ort: "", mietverhaeltnisId: "m" })).toEqual({ art: "mietverhaeltnis", id: "m" });
  });

  it("keiner, mehrere oder ungültige Angaben → null", () => {
    expect(leseOrt({})).toBeNull();
    expect(leseOrt({ wohnungId: "a", wohnobjektId: "b" })).toBeNull();
    expect(leseOrt({ ort: "wohnung:a", wohnungId: "a" })).toBeNull();
    expect(leseOrt({ ort: "email:a" })).toBeNull();
    expect(leseOrt({ ort: "wohnung:a:b" })).toBeNull();
    expect(leseOrt({ ort: "wohnung:../x" })).toBeNull();
  });

  it("Felder und Rückweg", () => {
    const ort = { art: "wohnobjekt", id: "o1" } as const;
    expect(ortFelder(ort)).toEqual({ wohnobjektId: "o1", wohnungId: null, mietverhaeltnisId: null, abrechnungId: null });
    expect(ortVon(ortFelder(ort))).toEqual(ort);
    expect(ortSchluessel(ort)).toBe("wohnobjekt:o1");
    expect(hatOrtAngabe({ titel: "x" })).toBe(false);
    expect(hatOrtAngabe({ ort: "wohnung:a" })).toBe(true);
  });
});
