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

  it("§ 35a (Paket „Häuser“): Kennzeichen und Lohnanteil; unplausibler Lohnanteil entfällt, Kennzeichen bleibt", () => {
    const v = kiErgebnisZuVorschlag({
      ...ergebnis,
      posten: [
        { bezeichnung: "Gartenpflege", betrag: 300, umlagefaehig: true, schluessel: null, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: 240.5 },
        { bezeichnung: "Dach", betrag: 100, umlagefaehig: false, schluessel: null, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteil: 150 },
        { bezeichnung: "Verwaltung", betrag: 400, umlagefaehig: false, schluessel: null, steuerermaessigung: null, lohnanteil: 50 },
      ],
    });
    expect(v.posten.map((p) => [p.steuerermaessigung, p.lohnanteilCent])).toEqual([
      ["HAUSHALTSNAHE_DIENSTLEISTUNG", 24050],
      ["HANDWERKERLEISTUNG", null],
      [undefined, undefined],
    ]);
  });

  it("SONSTIGES → keine Art; ungültiges Datum und Jahr → null", () => {
    const v = kiErgebnisZuVorschlag({ ...ergebnis, art: "SONSTIGES", jahr: 25, zeitraumVon: "31.02.2025", zeitraumBis: "kaputt" });
    expect(v).toMatchObject({ art: null, jahr: null, zeitraumBis: null });
    expect(v.zeitraumVon).toBeNull();
  });
});

describe("neue Felder (Abrechnungsteile)", () => {
  it("alte Ergebnisse ohne die neuen Felder bleiben lesbar; Vorschlag ohne CO2 und ohne erkannte Rolle", () => {
    const gelesen = leseKiErgebnis(ergebnis);
    expect(gelesen).not.toBeNull();
    const v = kiErgebnisZuVorschlag(gelesen!);
    expect(v).toMatchObject({
      dokumentArt: null,
      messdienst: null,
      co2KostenCent: null,
      co2AnteilVermieterProzent: null,
      co2AnteilVermieterCent: null,
    });
  });

  it("Heizkostenabrechnung: Rolle, Messdienst und CO2-Werte", () => {
    const heiz: KiErgebnis = {
      ...ergebnis,
      dokumentArt: "HEIZKOSTENABRECHNUNG",
      messdienst: " Metrona ",
      co2KostenGesamt: 123.456,
      co2AnteilVermieterProzent: 40.5,
      co2AnteilVermieterBetrag: 49.38,
    };
    expect(kiErgebnisZuVorschlag(leseKiErgebnis(heiz)!)).toMatchObject({
      dokumentArt: "HEIZKOSTENABRECHNUNG",
      messdienst: "Metrona",
      co2KostenCent: 12346,
      co2AnteilVermieterProzent: "40.5",
      co2AnteilVermieterCent: 4938,
    });
  });

  it("unplausible CO2-Werte werden verworfen; unbekannte Rolle macht das Ergebnis ungültig", () => {
    const v = kiErgebnisZuVorschlag({ ...ergebnis, co2KostenGesamt: -5, co2AnteilVermieterProzent: 120, co2AnteilVermieterBetrag: -1 });
    expect(v).toMatchObject({ co2KostenCent: null, co2AnteilVermieterProzent: null, co2AnteilVermieterCent: null });
    expect(leseKiErgebnis({ ...ergebnis, dokumentArt: "VERTRAG" })).toBeNull();
    expect(leseKiErgebnis({ ...ergebnis, dokumentArt: null, messdienst: null })).not.toBeNull();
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

describe("Kostenart als Vorschlag (Paket „nebenkosten“)", () => {
  it("nur bei umlagefähigen Posten und nur 1–17", () => {
    const v = kiErgebnisZuVorschlag({
      ...ergebnis,
      posten: [
        { bezeichnung: "Grundsteuer", betrag: 300, umlagefaehig: true, schluessel: null, kostenart: 1 },
        { bezeichnung: "Verwaltung", betrag: 400, umlagefaehig: false, schluessel: null, kostenart: 17 },
        { bezeichnung: "Wasser", betrag: 100, umlagefaehig: true, schluessel: null, kostenart: null },
      ],
    });
    expect(v.posten.map((p) => p.kostenart)).toEqual([1, undefined, undefined]);
    expect(leseKiErgebnis({ ...ergebnis, posten: [{ bezeichnung: "X", betrag: 1, umlagefaehig: true, schluessel: null, kostenart: 99 }] })?.posten[0].kostenart).toBeNull();
  });
});
