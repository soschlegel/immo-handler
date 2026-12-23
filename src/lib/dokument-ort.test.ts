import { describe, expect, it } from "vitest";
import { anOrtText, hatOrtAngabe, leseOrt, ORT_ARTEN, ortFelder, ortGibtEsNicht, ortSchluessel, ortVon, type OrtArtMitHv } from "./dokument-ort";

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

  it("Meldung „gibt es nicht“ und „an/am“ stimmen für jede Ortsart", () => {
    const erwartet: Record<OrtArtMitHv, [string, string]> = {
      wohnobjekt: ["Dieses Wohnobjekt gibt es nicht.", "am Wohnobjekt"],
      wohnung: ["Diese Einheit gibt es nicht.", "an der Einheit"],
      mietverhaeltnis: ["Dieses Mietverhältnis gibt es nicht.", "am Mietverhältnis"],
      abrechnung: ["Diese Abrechnung gibt es nicht.", "an der Abrechnung"],
      hausverwaltung: ["Diese Hausverwaltung gibt es nicht.", "an der Hausverwaltung"],
    };
    // jede Ortsart der Dokumente ist abgedeckt
    for (const art of ORT_ARTEN) expect(Object.keys(erwartet)).toContain(art);
    for (const [art, [meldung, an]] of Object.entries(erwartet) as [OrtArtMitHv, [string, string]][]) {
      expect(ortGibtEsNicht(art)).toBe(meldung);
      expect(anOrtText(art)).toBe(an);
      expect(ortGibtEsNicht(art)).not.toContain("(s)");
    }
  });
});
