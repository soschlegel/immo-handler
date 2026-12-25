import { describe, expect, it } from "vitest";
import { berechneKonto } from "./konto";
import type { KontoGrundlage } from "./forderungen";
import { aeltereText, inSeiten, mengeText, teilePosten } from "./sicht";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const MIETE = 65_000;

/** Konto ab Januar 2026 mit 650 € im Monat; `zahlungen` in Cent, gezählt wird zum Stichtag. */
function konto(stichtag: string, zahlungen: number, p: Partial<KontoGrundlage> = {}, abrechnung = 0) {
  const g: KontoGrundlage = {
    beginn: d("2026-01-01"),
    ende: null,
    stufen: [{ gueltigAb: d("2026-01-01"), kaltmieteCent: MIETE, nebenkostenVorauszahlungCent: null }],
    anpassungen: [],
    abrechnungen: [],
    kontoAb: null,
    anfangssaldoCent: 0,
    ...p,
  };
  const buchungen = [{ datum: d("2026-01-02"), betragCent: zahlungen }, ...(abrechnung ? [{ datum: d("2026-05-01"), betragCent: abrechnung, abrechnung: true }] : [])];
  return berechneKonto(g, buchungen, { stichtag: d(stichtag), schonfristTage: 7 });
}
const namen = (l: readonly { schluessel: string }[]) => l.map((p) => p.schluessel);

describe("Mietkonto: was immer sichtbar ist", () => {
  it("alles bezahlt: die letzten drei Monate, der Rest eingeklappt mit Summe", () => {
    const { sichtbar, aeltere } = teilePosten(konto("2026-12-20", 12 * MIETE).posten);
    expect(namen(sichtbar)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(aeltere).toHaveLength(9);
    expect(aeltereText(aeltere)).toMatch(/^9 Monate bezahlt, zusammen 5\.850,00\s€$/);
  });

  it("höchstens drei Monate: nichts eingeklappt", () => {
    for (const tag of ["2026-01-20", "2026-02-20", "2026-03-20"]) expect(teilePosten(konto(tag, 3 * MIETE).posten).aeltere).toEqual([]);
    expect(teilePosten([])).toEqual({ sichtbar: [], aeltere: [] });
  });

  it("alles offen: nichts eingeklappt", () => {
    const { sichtbar, aeltere } = teilePosten(konto("2026-12-20", 0).posten);
    expect([sichtbar.length, aeltere.length]).toEqual([12, 0]);
  });

  it("Rückstand in einem alten Monat bleibt sichtbar, auch teilweise bezahlt", () => {
    // Eine Zahlung deckt immer den ältesten Monat zuerst; ein alter offener Monat neben bezahlten neueren entsteht hier nur künstlich.
    const alle = konto("2026-12-20", 12 * MIETE).posten.map((p) => (p.schluessel === "2026-03" ? { ...p, zustand: "teilweise" as const, offenCent: 5_000 } : p));
    const { sichtbar, aeltere } = teilePosten(alle);
    expect(namen(sichtbar)).toEqual(["2026-03", "2026-10", "2026-11", "2026-12"]);
    expect(mengeText(aeltere)).toBe("8 Monate");
    // gewöhnlicher Fall: ab dem ältesten offenen Monat ist alles offen
    expect(namen(teilePosten(konto("2026-12-20", 7 * MIETE + 100).posten).sichtbar)).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  });

  it("Monat mit Anpassung (Minderung): bezahlt eingeklappt mit dem geminderten Betrag, sonst sichtbar", () => {
    const anpassungen = [{ monat: d("2026-02-01"), kaltmieteCent: 50_000, nebenkostenVorauszahlungCent: 0, grund: "Heizung defekt" }];
    const bezahlt = teilePosten(konto("2026-12-20", 11 * MIETE + 50_000, { anpassungen }).posten);
    expect(namen(bezahlt.aeltere)).toContain("2026-02");
    expect(aeltereText(bezahlt.aeltere)).toMatch(/zusammen 5\.700,00\s€$/);
    const offen = teilePosten(konto("2026-12-20", MIETE, { anpassungen }).posten);
    expect(namen(offen.sichtbar)).toContain("2026-02");
  });

  it("Ergebnis einer Abrechnung: nicht fällig oder offen sichtbar, alt und bezahlt eingeklappt", () => {
    const mit = (faelligAm: string, erledigt = false) => ({ abrechnungen: [{ id: "a", jahr: 2025, ergebnisCent: 12_000, faelligAm: d(faelligAm), erledigt }] });
    // noch nicht fällig, schon bezahlt
    expect(namen(teilePosten(konto("2026-12-20", 12 * MIETE, mit("2027-01-15"), 12_000).posten).sichtbar)).toContain("abrechnung:a");
    // alt und offen
    expect(namen(teilePosten(konto("2026-12-20", 12 * MIETE, mit("2026-05-15")).posten).sichtbar)).toContain("abrechnung:a");
    const bezahlt = teilePosten(konto("2026-12-20", 12 * MIETE, mit("2026-05-15"), 12_000).posten).aeltere;
    expect(aeltereText(bezahlt)).toMatch(/^9 Monate, 1 Abrechnung bezahlt, zusammen 5\.970,00\s€$/);
    const erledigt = teilePosten(konto("2026-12-20", 12 * MIETE, mit("2026-05-15", true)).posten).aeltere;
    expect(aeltereText(erledigt)).toContain("1 Abrechnung bezahlt oder erledigt");
  });

  it("beendetes Mietverhältnis: seine letzten drei Monate", () => {
    expect(namen(teilePosten(konto("2026-12-20", 6 * MIETE, { ende: d("2026-06-10") }).posten).sichtbar)).toEqual(["2026-04", "2026-05", "2026-06"]);
  });

  it("Seiten zu je zwölf", () => {
    expect(inSeiten(Array.from({ length: 26 }, (_, i) => i)).map((x) => x.length)).toEqual([12, 12, 2]);
    expect(inSeiten([])).toEqual([]);
  });
});
