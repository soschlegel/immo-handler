import { describe, expect, it } from "vitest";
import { findeGemeinsameRaten, hatAnhaltspunkt, MAX_KANDIDATEN, passt, type GsKandidat } from "./gemeinsam";

const k = (wohnungId: string, jahresCent: number, wohnobjektId = "X", eigentuemer: string | null = null, gebuchtCent = 0): GsKandidat => ({ wohnungId, wohnobjektId, eigentuemer, jahresCent, gebuchtCent });
const A = k("A", 7_295);
const B = k("B", 7_297);
const C = k("C", 10_000, "Y", "e2");

describe("Paket „konto3“: gemeinsame Grundsteuer-Lastschrift", () => {
  it("36,47 € mit Anhaltspunkt → eindeutig A und B (Viertel mit Toleranz), A 18,23 + B 18,24", () => {
    expect(findeGemeinsameRaten(-3_647, [A, B, C], true)).toEqual({ art: "eindeutig", weise: "rate", zeilen: [{ wohnungId: "A", cent: 1_823 }, { wohnungId: "B", cent: 1_824 }] });
  });
  it("ohne Anhaltspunkt nur auf den Cent: 36,47 € nichts, 36,48 € (18,24 + 18,24) eindeutig", () => {
    expect(findeGemeinsameRaten(-3_647, [A, B, C], false)).toEqual({ art: "keiner" });
    expect(findeGemeinsameRaten(-3_648, [A, B, C], false)).toMatchObject({ art: "eindeutig", weise: "rate" });
  });
  it("Jahreszahler: 145,92 € → A und B als Jahresbetrag; offener Rest nach drei Raten", () => {
    expect(findeGemeinsameRaten(-14_592, [A, B], false)).toMatchObject({ art: "eindeutig", weise: "jahr", zeilen: [{ cent: 7_295 }, { cent: 7_297 }] });
    const r = findeGemeinsameRaten(-3_651, [k("A", 7_295, "X", null, 5_470), k("B", 7_297, "X", null, 5_471)], false);
    expect(r).toMatchObject({ art: "eindeutig", zeilen: [{ cent: 1_825 }, { cent: 1_826 }] });
  });
  it("mehrdeutig: drei Einheiten je 50,00 € im selben Objekt, 25,00 € → drei Paare", () => {
    expect(findeGemeinsameRaten(-2_500, [k("A", 5_000), k("B", 5_000), k("C", 5_000)], true)).toEqual({ art: "mehrdeutig", anzahl: 3 });
  });
  it("mehrdeutig auch, wenn eine einzelne Einheit allein passt", () => {
    expect(findeGemeinsameRaten(-5_000, [k("A", 10_000), k("B", 10_000), k("C", 20_000, "Y")], true)).toEqual({ art: "mehrdeutig", anzahl: 2 });
  });
  it("nur Einheiten desselben Objekts oder derselben Eigentümer: A (X) und C (Y) passen nur mit gleichem Eigentümer", () => {
    const a = k("A", 8_000, "X", "e1");
    const c = k("C", 8_000, "Y", "e9");
    expect(findeGemeinsameRaten(-4_000, [a, c], true)).toEqual({ art: "keiner" });
    expect(findeGemeinsameRaten(-4_000, [a, { ...c, eigentuemer: "e1" }], true)).toMatchObject({ art: "eindeutig" });
  });
  it("über der Obergrenze (mehr als 12 Einheiten in der Gruppe) kein Versuch; kleinere Gruppen daneben werden durchsucht", () => {
    const viele = Array.from({ length: MAX_KANDIDATEN + 1 }, (_, i) => k(`W${i}`, 4_000 + i));
    expect(findeGemeinsameRaten(-2_000, viele, true)).toEqual({ art: "zu_viele" });
    expect(findeGemeinsameRaten(-2_001, viele.slice(0, MAX_KANDIDATEN), true).art).not.toBe("zu_viele");
    expect(findeGemeinsameRaten(-3_647, [...viele, k("A", 7_295, "Z"), k("B", 7_297, "Z")], true)).toMatchObject({ art: "eindeutig" });
  });
  it("dritte Rate gleicher Jahresbeträge: auch Rest einer Einheit allein, vorgeschlagen wird die gemeinsame Viertelrate; echte zweite Rate bleibt mehrdeutig", () => {
    const halb = (id: string, objekt = "X") => k(id, 7_300, objekt, null, 3_650);
    expect(findeGemeinsameRaten(-3_650, [halb("A"), halb("B")], true)).toMatchObject({ art: "eindeutig", weise: "rate", zeilen: [{ cent: 1_825 }, { cent: 1_825 }] });
    expect(findeGemeinsameRaten(-3_650, [halb("A"), halb("B"), halb("C")], true)).toMatchObject({ art: "mehrdeutig" });
  });
  it("Rate über dem offenen Rest passt nie", () => {
    expect(passt(3_648, [k("A", 7_295, "X", null, 7_295), k("B", 7_297, "X", null, 7_297)], true)).toBeNull();
  });
  it("Anhaltspunkt: Stichwörter und Aktenzeichen, nicht „Stadtwerke“", () => {
    expect(hatAnhaltspunkt("Gemeinde Musterdorf Rate", "", [])).toBe(true);
    expect(hatAnhaltspunkt("Stadt Musterstadt", "", [])).toBe(true);
    expect(hatAnhaltspunkt("Kassenzeichen 4711", "", [])).toBe(true);
    expect(hatAnhaltspunkt("Stadtwerke Strom", "", [])).toBe(false);
    expect(hatAnhaltspunkt("Max Muster", "rate501000000099", ["501000000099"])).toBe(true);
  });
});
