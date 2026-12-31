import { describe, expect, it } from "vitest";
import { restVon, verteileAnteile, vorgabenAus, type AnteilBuchung } from "./anteile";
import { befundText } from "./texte";
import type { Vorschlag } from "./typen";

const b = (id: string, restCent: number, kategorie = "HAUSGELD", beschreibung: string | null = null): AnteilBuchung => ({ id, restCent, kategorie, beschreibung });
const v = (art: Vorschlag["art"], ziel: Vorschlag["ziel"], mehr: Partial<Vorschlag> = {}): Vorschlag => ({ art, sicher: false, gruende: [], ziel, ...mehr });
const je = (r: { anteile: { buchungId: string; cent: number }[] }) => Object.fromEntries(r.anteile.map((a) => [a.buchungId, a.cent]));

describe("Anteile", () => {
  it("Rest nie unter 0", () => {
    expect([restVon(7_300, 0), restVon(7_300, 1_825), restVon(7_300, 7_300), restVon(5_000, 7_300)]).toEqual([7_300, 5_475, 0, 0]);
  });
  it("Reste ergeben genau den Betrag → jede Buchung ganz (auch gegen die Vorgaben)", () => {
    expect(verteileAnteile(61_000, [b("m", 43_000), b("n", 18_000)])).toEqual({ anteile: [{ buchungId: "m", cent: 43_000 }, { buchungId: "n", cent: 18_000 }], ungedecktCent: 0 });
    expect(je(verteileAnteile(100, [b("z", 70), b("t", 30)], [{ buchungIds: ["z"], cent: 60 }, { buchungIds: ["t"], cent: 40 }]))).toEqual({ z: 70, t: 30 });
  });
  it("Darlehensrate: Entgelt ganz und vom Zins ab, dann Zins und Tilgung", () => {
    const buchungen = [b("z", 300_000, "DARLEHENSZINSEN"), b("t", 150_000, "TILGUNG"), b("k", 1_500, "SONSTIGE")];
    const vorschlag = v("DARLEHEN", { zinsCent: 27_065, tilgungCent: 11_600 });
    expect(je(verteileAnteile(38_665, buchungen, vorgabenAus(vorschlag, buchungen)))).toEqual({ z: 25_565, t: 11_600, k: 1_500 });
  });
  it("ohne Vorgabe im Verhältnis der Reste", () => {
    expect(je(verteileAnteile(77_500, [b("z", 310_000), b("t", 620_000)]))).toEqual({ z: 25_833, t: 51_667 });
  });
  it("reicht der Rest nicht, bleibt der Fehlbetrag sichtbar; Buchungen ohne Rest fallen weg", () => {
    expect(verteileAnteile(1_000, [b("x", 700), b("y", 0)])).toEqual({ anteile: [{ buchungId: "x", cent: 700 }], ungedecktCent: 300 });
  });
  it("Hausgeld: Rücklage nur bei eigener Buchung getrennt; Aufteilung je Zeile", () => {
    const h = v("HAUSGELD", { hausgeldCent: 30_000, ruecklageCent: 10_000 });
    expect(vorgabenAus(h, [b("h", 160_000)])).toEqual([]);
    const zwei = [b("h", 120_000), b("r", 40_000, "HAUSGELD", "Zuführung zur Rücklage")];
    expect(je(verteileAnteile(40_000, zwei, vorgabenAus(h, zwei)))).toEqual({ h: 30_000, r: 10_000 });
    const a = v("AUFTEILUNG", {}, { aufteilung: { kategorie: "GRUNDSTEUER", hinweise: [], zeilen: [{ wohnungId: "a", betragCent: 1_823, vorhandene: ["x"] }, { wohnungId: "b", betragCent: 1_824, vorhandene: ["y"] }] } });
    const g = [b("x", 7_295), b("y", 7_297)];
    expect(je(verteileAnteile(3_647, g, vorgabenAus(a, g)))).toEqual({ x: 1_823, y: 1_824 });
  });
  it("Befund in einem Satz mit Rest", () => {
    const g = { kategorie: "GRUNDSTEUER", datum: new Date("2025-11-15"), betragCent: 7_300, restCent: 3_650 };
    expect(befundText("jahresbetrag", [g]).replace(/\s/g, " ")).toBe("In der Jahresbuchung Grundsteuer 2025 enthalten – noch 36,50 € offen.");
    expect(befundText("jahresbetrag", [g, g]).replace(/\s/g, " ")).toBe("In den Jahresbuchungen Grundsteuer 2025 enthalten – noch 73,00 € offen.");
    expect(befundText("monat", [])).toMatch(/am selben Ort/);
  });
});
