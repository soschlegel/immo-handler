import { describe, expect, it } from "vitest";
import type { KiErgebnis } from "./ergebnis";
import { euroZuCent, kiErgebnisZuVorschlag, leseKiErgebnis } from "./vorschlag";

const ergebnis: KiErgebnis = {
  art: "HAUSGELD",
  titel: "Hausgeldabrechnung 2025",
  jahr: 2025,
  zeitraumVon: "2025-01-01",
  zeitraumBis: "2025-12-31",
  absender: "HV Nord",
  gesamtbetrag: 3012.5,
  umlagefaehig: 1800.1,
  nichtUmlagefaehig: 1212.4,
  vorauszahlungen: 2880,
  ergebnis: 132.5,
  posten: [
    { bezeichnung: "Grundsteuer", betrag: 300.12, umlagefaehig: true, schluessel: "MEA" },
    { bezeichnung: "Verwaltung", betrag: 400, umlagefaehig: false, schluessel: null },
    { bezeichnung: "  ", betrag: 5, umlagefaehig: null, schluessel: null },
    { bezeichnung: "ohne Betrag", betrag: null, umlagefaehig: true, schluessel: null },
    { bezeichnung: "Zinsertrag", betrag: -1.234, umlagefaehig: null, schluessel: "  " },
  ],
  hinweise: " Frist beachten ",
  zusammenfassung: "Nachzahlung.",
};

describe("euroZuCent", () => {
  it("rundet auf ganze Cent, lehnt Unplausibles ab", () => {
    expect(euroZuCent(1234.567)).toBe(123457);
    expect(euroZuCent(0.1 + 0.2)).toBe(30);
    expect(euroZuCent(-5)).toBe(-500);
    expect(euroZuCent(null)).toBeNull();
    expect(euroZuCent(Number.NaN)).toBeNull();
    expect(euroZuCent(1e12)).toBeNull();
  });
});

describe("kiErgebnisZuVorschlag", () => {
  it("setzt Beträge in Cent und Datumswerte um", () => {
    const v = kiErgebnisZuVorschlag(ergebnis);
    expect(v).toMatchObject({
      art: "HAUSGELD",
      jahr: 2025,
      gesamtCent: 301250,
      umlagefaehigCent: 180010,
      nichtUmlagefaehigCent: 121240,
      vorauszahlungenCent: 288000,
      ergebnisCent: 13250,
      hinweise: "Frist beachten",
    });
    expect(v.zeitraumVon?.toISOString()).toBe("2025-01-01T00:00:00.000Z");
  });

  it("übernimmt nur Posten mit Bezeichnung und Betrag; umlagefähig unbekannt → nein", () => {
    expect(kiErgebnisZuVorschlag(ergebnis).posten).toEqual([
      { bezeichnung: "Grundsteuer", betragCent: 30012, umlagefaehig: true, schluessel: "MEA" },
      { bezeichnung: "Verwaltung", betragCent: 40000, umlagefaehig: false, schluessel: null },
      { bezeichnung: "Zinsertrag", betragCent: -123, umlagefaehig: false, schluessel: null },
    ]);
  });

  it("SONSTIGES → keine Art; ungültiges Datum und Jahr → null", () => {
    const v = kiErgebnisZuVorschlag({ ...ergebnis, art: "SONSTIGES", jahr: 25, zeitraumVon: "31.02.2025", zeitraumBis: "kaputt" });
    expect(v).toMatchObject({ art: null, jahr: null, zeitraumBis: null });
    expect(v.zeitraumVon).toBeNull();
  });
});

describe("leseKiErgebnis", () => {
  it("prüft die gespeicherte Antwort gegen das Schema", () => {
    expect(leseKiErgebnis(ergebnis)).toEqual(ergebnis);
    expect(leseKiErgebnis({ ...ergebnis, art: "KAUFVERTRAG" })).toBeNull();
    expect(leseKiErgebnis({ ...ergebnis, gesamtbetrag: "3000" })).toBeNull();
    expect(leseKiErgebnis(null)).toBeNull();
  });
});
