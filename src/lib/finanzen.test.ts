import { describe, expect, it } from "vitest";
import {
  BUCHUNGS_KATEGORIEN,
  kategorienFuerArt,
  kategoriePasstZuArt,
  steuerrelevantVorgabe,
  zinsbindungAbgelaufen,
  zinsbindungEndetBald,
} from "./finanzen";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Kategorie je Art", () => {
  it("Miete und Vorauszahlungen nur als Einnahme, Kosten nur als Ausgabe", () => {
    expect(kategoriePasstZuArt("MIETE", "EINNAHME")).toBe(true);
    expect(kategoriePasstZuArt("MIETE", "AUSGABE")).toBe(false);
    expect(kategoriePasstZuArt("NEBENKOSTEN_VORAUSZAHLUNG", "AUSGABE")).toBe(false);
    for (const k of ["INSTANDHALTUNG", "DARLEHENSZINSEN", "TILGUNG", "GRUNDSTEUER", "VERSICHERUNG", "VERWALTUNG", "FAHRTKOSTEN"] as const) {
      expect(kategoriePasstZuArt(k, "AUSGABE")).toBe(true);
      expect(kategoriePasstZuArt(k, "EINNAHME")).toBe(false);
    }
  });

  it("Abrechnungen, Hausgeld und Sonstiges in beide Richtungen", () => {
    for (const k of ["NEBENKOSTEN_ABRECHNUNG", "HAUSGELD", "SONSTIGE"] as const) {
      expect(kategoriePasstZuArt(k, "EINNAHME")).toBe(true);
      expect(kategoriePasstZuArt(k, "AUSGABE")).toBe(true);
    }
  });

  it("Listen je Art decken jede Kategorie mindestens einmal ab und halten die Reihenfolge", () => {
    const ein = kategorienFuerArt("EINNAHME");
    const aus = kategorienFuerArt("AUSGABE");
    expect(ein).toEqual(["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG", "NEBENKOSTEN_ABRECHNUNG", "HAUSGELD", "SONSTIGE"]);
    expect(new Set([...ein, ...aus]).size).toBe(BUCHUNGS_KATEGORIEN.length);
    expect(aus[0]).toBe("NEBENKOSTEN_ABRECHNUNG");
  });
});

describe("Vorgabe steuerrelevant", () => {
  it("nur Tilgung nein, alles andere ja – auch Nebenkosten-Vorauszahlungen (Umlagen sind Einnahmen)", () => {
    const nein = BUCHUNGS_KATEGORIEN.filter((k) => !steuerrelevantVorgabe(k));
    expect(nein).toEqual(["TILGUNG"]);
    expect(steuerrelevantVorgabe("NEBENKOSTEN_VORAUSZAHLUNG")).toBe(true);
  });
});

describe("Zinsbindung", () => {
  const heute = d("2026-12-18");
  it("endet bald: heute bis heute in einem Jahr", () => {
    expect(zinsbindungEndetBald(d("2026-12-18"), heute)).toBe(true);
    expect(zinsbindungEndetBald(d("2027-12-18"), heute)).toBe(true);
    expect(zinsbindungEndetBald(d("2027-12-19"), heute)).toBe(false);
    expect(zinsbindungEndetBald(d("2026-12-17"), heute)).toBe(false);
    expect(zinsbindungEndetBald(null, heute)).toBe(false);
    // 29.02.: die Grenze ist der 28.02. des Folgejahres (kein Überlauf auf den 01.03.)
    expect(zinsbindungEndetBald(d("2029-02-28"), d("2028-02-29"))).toBe(true);
    expect(zinsbindungEndetBald(d("2029-03-01"), d("2028-02-29"))).toBe(false);
  });
  it("abgelaufen: vor heute", () => {
    expect(zinsbindungAbgelaufen(d("2026-12-17"), heute)).toBe(true);
    expect(zinsbindungAbgelaufen(d("2026-12-18"), heute)).toBe(false);
    expect(zinsbindungAbgelaufen(undefined, heute)).toBe(false);
  });
});
