import { describe, expect, it } from "vitest";
import {
  abrechnungsjahrVorschlag,
  ergaenzeVorschlaege,
  ergebnisVorschlag,
  kalenderjahr,
  leseEuroMitVorzeichen,
  summenAusPosten,
  vorauszahlungenVorschlag,
} from "./abrechnung";
import { leseDatum } from "./datum";
import { leseEuro } from "./geld";

const d = (s: string) => leseDatum(s)!;

describe("summenAusPosten", () => {
  it("summiert gesamt, umlagefähig und nicht umlagefähig", () => {
    expect(
      summenAusPosten([
        { betragCent: 120000, umlagefaehig: true },
        { betragCent: 35050, umlagefaehig: false },
        { betragCent: 8000, umlagefaehig: true },
      ]),
    ).toEqual({ gesamtCent: 163050, umlagefaehigCent: 128000, nichtUmlagefaehigCent: 35050 });
  });

  it("negative Posten (Gutschriften) mindern die Summe; leer → 0", () => {
    expect(summenAusPosten([{ betragCent: 1000, umlagefaehig: false }, { betragCent: -300, umlagefaehig: false }]).gesamtCent).toBe(700);
    expect(summenAusPosten([])).toEqual({ gesamtCent: 0, umlagefaehigCent: 0, nichtUmlagefaehigCent: 0 });
  });
});

describe("ergebnisVorschlag", () => {
  const werte = { gesamtCent: 300000, umlagefaehigCent: 180000, vorauszahlungenCent: 240000 };
  it("HAUSGELD: gesamt minus Vorauszahlungen", () => {
    expect(ergebnisVorschlag("HAUSGELD", werte)).toBe(60000);
  });
  it("NEBENKOSTEN: umlagefähig minus Vorauszahlungen (negativ = Guthaben)", () => {
    expect(ergebnisVorschlag("NEBENKOSTEN", werte)).toBe(-60000);
  });
  it("null, wenn ein Betrag fehlt", () => {
    expect(ergebnisVorschlag("HAUSGELD", { ...werte, gesamtCent: null })).toBeNull();
    expect(ergebnisVorschlag("NEBENKOSTEN", { ...werte, vorauszahlungenCent: null })).toBeNull();
  });
});

describe("ergaenzeVorschlaege", () => {
  const leer = { gesamtCent: null, umlagefaehigCent: null, nichtUmlagefaehigCent: null, vorauszahlungenCent: null, ergebnisCent: null };
  const posten = [
    { betragCent: 100000, umlagefaehig: true },
    { betragCent: 50000, umlagefaehig: false },
  ];

  it("füllt leere Felder aus Posten und Vorauszahlungen", () => {
    expect(ergaenzeVorschlaege("NEBENKOSTEN", leer, posten, 90000)).toEqual({
      gesamtCent: 150000,
      umlagefaehigCent: 100000,
      nichtUmlagefaehigCent: 50000,
      vorauszahlungenCent: 90000,
      ergebnisCent: 10000,
    });
  });

  it("eingegebene Werte bleiben (überschreibbar)", () => {
    const e = ergaenzeVorschlaege("HAUSGELD", { ...leer, gesamtCent: 1, vorauszahlungenCent: 0, ergebnisCent: 42 }, posten, null);
    expect(e).toMatchObject({ gesamtCent: 1, umlagefaehigCent: 100000, ergebnisCent: 42 });
  });

  it("ohne Posten keine Summen", () => {
    expect(ergaenzeVorschlaege("HAUSGELD", leer, [], null)).toEqual(leer);
  });
});

describe("vorauszahlungenVorschlag", () => {
  const jahr = kalenderjahr(2025);
  it("ganzes Jahr: 12 Monate", () => {
    expect(vorauszahlungenVorschlag({ beginn: d("2020-01-01"), ende: null, nebenkostenVorauszahlungCent: 20000 }, jahr)).toBe(240000);
  });
  it("Einzug 01.04., Auszug 31.10.: April bis Oktober = 7 Monate", () => {
    expect(
      vorauszahlungenVorschlag({ beginn: d("2025-04-01"), ende: d("2025-10-31"), nebenkostenVorauszahlungCent: 10000 }, jahr),
    ).toBe(70000);
  });
  it("ohne vereinbarte Vorauszahlung 0", () => {
    expect(vorauszahlungenVorschlag({ beginn: d("2020-01-01"), ende: null, nebenkostenVorauszahlungCent: null }, jahr)).toBe(0);
  });
});

describe("leseEuroMitVorzeichen", () => {
  it("liest positive und negative Beträge", () => {
    expect(leseEuroMitVorzeichen("1.234,56", leseEuro)).toBe(123456);
    expect(leseEuroMitVorzeichen("-12,50", leseEuro)).toBe(-1250);
    expect(leseEuroMitVorzeichen("−3", leseEuro)).toBe(-300);
    expect(leseEuroMitVorzeichen("--3", leseEuro)).toBeNull();
    expect(leseEuroMitVorzeichen("abc", leseEuro)).toBeNull();
  });
});

describe("abrechnungsjahrVorschlag", () => {
  const heute = new Date(Date.UTC(2026, 11, 22));
  const d = (t: string) => new Date(`${t}T00:00:00Z`);
  it("letztes abgeschlossenes Jahr, in dem das Mietverhältnis lief", () => {
    expect(abrechnungsjahrVorschlag({ beginn: d("2020-05-01"), ende: null }, heute)).toBe(2025);
    expect(abrechnungsjahrVorschlag({ beginn: d("2025-12-31"), ende: null }, heute)).toBe(2025);
    expect(abrechnungsjahrVorschlag({ beginn: d("2020-05-01"), ende: d("2023-01-01") }, heute)).toBe(2023);
  });
  it("ohne abgeschlossenes Jahr das laufende", () => {
    expect(abrechnungsjahrVorschlag({ beginn: d("2026-01-01"), ende: null }, heute)).toBe(2026);
    expect(abrechnungsjahrVorschlag({ beginn: d("2027-03-01"), ende: null }, heute)).toBe(2026);
  });
});
