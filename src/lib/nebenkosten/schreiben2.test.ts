// Paket „schreiben2“: Aufteilung mit Zählerständen (auch nachträglich), Vorgabe je Bezeichnung, Mengeneinheit, Betrag der
// Einheit, Spalten der Aufstellung, Stufe der CO2-Kosten, Zusatz zu den Vorauszahlungen.

import { describe, expect, it } from "vitest";
import { aufstellungsZeile, type AufstellungsPosten } from "./aufstellung";
import { aufstellungsTabelle } from "./aufstellung-spalten";
import { co2Stufe } from "./co2-stufe";
import { einheitBetrag } from "./einheit-betrag";
import { aufteilungVorgabe, istWohnungsstrom, zaehlerArtenFuer } from "./kostenarten";
import { anteilText, istNatuerlich, mengenPaar, verteilungText } from "./schluessel";
import { mengenEinheit, verbrauchIm, type ZaehlerMitStaenden } from "./verbrauch";
import { ERSATZ_VERMERK, gewuenschteAufteilung, teileAufZeitraeume } from "./verteilung";
import { vorauszahlungenText } from "./vorauszahlungen-text";
import { GRADTAG_EINHEITEN_JAHR, GRADTAG_EINHEITEN_JE_PROMILLE, perioden } from "./zeit";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const jahr = { von: d("2025-01-01"), bis: d("2025-12-31") };
const eur = (s: string) => `${s}\u00a0€`;

const zaehler = (art: string, einheit: string, staende: [string, string][], nummer = art): ZaehlerMitStaenden => ({
  id: nummer,
  art,
  nummer,
  einheit,
  eingebautAm: null,
  ausgebautAm: null,
  staende: staende.map(([datum, stand]) => ({ datum: d(datum), stand })),
});

describe("Aufteilung bei Mieterwechsel mit Zählerständen", () => {
  const strom = zaehler("STROM", "kwh", [["2025-01-01", "1000"], ["2025-02-28", "1250"], ["2025-12-31", "2500"]]);
  const wechsel = perioden(jahr, [
    { id: "alt", beginn: d("2020-01-01"), ende: d("2025-02-28") },
    { id: "neu", beginn: d("2025-03-01"), ende: null },
  ]);

  it("Strom der Wohnung nach Stromzähler: 1.250 von 1.500 kWh", () => {
    const a = teileAufZeitraeume(30_000, wechsel, null, { zeitraum: jahr, kostenart: 17, bezeichnung: "Strom Wohnungszähler", zaehler: [strom] });
    expect(a).toMatchObject({ art: "ZAEHLER", einheit: "kWh" });
    expect(a.teile.map((t) => t.betragCent)).toEqual([5_000, 25_000]);
    expect(a.teile[1].zeit).toEqual({ zaehler: 1_250_000, nenner: 1_500_000 });
  });

  it("mit Leerstand steht der Verbrauch in seiner Menge, nicht im Gewicht", () => {
    const leer = perioden(jahr, [{ id: "neu", beginn: d("2025-03-01"), ende: null }]);
    const a = teileAufZeitraeume(30_000, leer, null, { zeitraum: jahr, kostenart: null, bezeichnung: "Strom", zaehler: [strom] });
    expect(a.teile.map((t) => [t.periode.art, t.betragCent])).toEqual([["LEER", 5_000], ["MIETE", 25_000]]);
    expect(a.teile[1].zeit).toEqual({ zaehler: 1_250_000, nenner: 1_500_000 });
  });

  it("der Ersatz ohne Stände ist keine Wahl; bewusst gewählte Aufteilung bleibt", () => {
    const p = { kostenart: 2, bezeichnung: "Kaltwasser" };
    expect(gewuenschteAufteilung({ ...p, aufteilung: "TAGE", aufteilungVermerk: `${ERSATZ_VERMERK} nach Tagen aufgeteilt (kein Stand)` })).toBeNull();
    expect(gewuenschteAufteilung({ ...p, aufteilung: "TAGE", aufteilungVermerk: null })).toBe("TAGE");
    expect(gewuenschteAufteilung({ ...p, aufteilung: "ZAEHLER", aufteilungVermerk: null })).toBeNull();
    // „nach Zählern“ von Hand bei einer Kostenart ohne Zähler: bleibt gewollt
    expect(gewuenschteAufteilung({ kostenart: 13, bezeichnung: "Versicherung", aufteilung: "TAGE", aufteilungVermerk: `${ERSATZ_VERMERK} nach Tagen` })).toBe("ZAEHLER");
    expect(gewuenschteAufteilung({ kostenart: 13, bezeichnung: "Versicherung", aufteilung: "TAGE", aufteilungVermerk: null })).toBeNull();
  });

  it("Vorgabe nach Bezeichnung: Geräte und Grundkosten nicht nach Zählern, Allgemeinstrom nach Tagen", () => {
    expect(aufteilungVorgabe(2, "Kaltwasser")).toBe("ZAEHLER");
    expect(aufteilungVorgabe(2, "Gerätekosten Kaltwasserzähler")).toBe("TAGE");
    expect(aufteilungVorgabe(4, "Heizung Verbrauchskosten")).toBe("ZAEHLER");
    expect(aufteilungVorgabe(4, "Heizung Grundkosten")).toBe("GRADTAGE");
    expect(aufteilungVorgabe(5, "Warmwasser Grundkosten")).toBe("TAGE");
    expect(aufteilungVorgabe(17, "Rauchwarnmelder")).toBe("TAGE");
    expect(zaehlerArtenFuer(17, "Strom Wohnungszähler")).toEqual(["STROM"]);
    for (const t of ["Allgemeinstrom", "Hausstrom", "Betriebsstrom Heizung", "Strom Treppenhaus"]) expect(istWohnungsstrom(17, t), t).toBe(false);
    expect(istWohnungsstrom(null, "Haushaltsstrom")).toBe(true);
    expect(istWohnungsstrom(11, "Strom")).toBe(false);
  });

  it("Zähler mit verschiedenen Einheiten werden nicht zusammengezählt", () => {
    const staende: [string, string][] = [["2025-01-01", "0"], ["2025-12-31", "10"]];
    const r = verbrauchIm([zaehler("GAS", "m³", staende), zaehler("WAERME", "kWh", staende)], ["GAS", "WAERME"], jahr);
    expect(!r.ok && r.grund).toContain("verschiedenen Einheiten (m³, kWh)");
    expect(["m3", "cbm", "m³", "KWH", " ", null].map(mengenEinheit)).toEqual(["m³", "m³", "m³", "kWh", null, null]);
  });
});

const posten = (p: Partial<AufstellungsPosten>): AufstellungsPosten => ({
  bezeichnung: "Gebäudeversicherung",
  betragCent: 41_918,
  umlagefaehig: true,
  schluessel: null,
  kostenart: 13,
  umlageschluessel: "WOHNFLAECHE",
  gesamtbetragCent: 1_200_000,
  anteil: { zaehler: 50, nenner: 1200 },
  aufteilung: "TAGE",
  zeit: { zaehler: 306, nenner: 365 },
  aufteilungVermerk: null,
  einheitBetragCent: 50_000,
  natuerlich: true,
  ...p,
});

describe("Zeilen der Aufstellung", () => {
  it("Verteilung, Wohnung im Jahr und Mietzeit wie im Zielbild", () => {
    expect(aufstellungsZeile(posten({}))).toMatchObject({ gesamtCent: 1_200_000, verteilung: "Wohnfläche 50,00 von 1.200,00 m²", einheitCent: 50_000, mietzeit: "306 von 365 Tagen" });
    expect(aufstellungsZeile(posten({ umlageschluessel: "MITEIGENTUM", anteil: { zaehler: 40, nenner: 1000 } })).verteilung).toBe("Miteigentumsanteil 40 von 1.000");
    const heizung = posten({
      umlageschluessel: "VERBRAUCH",
      mengenEinheit: "Einheiten",
      anteil: { zaehler: 1000, nenner: 40_000 },
      aufteilung: "GRADTAGE",
      zeit: { zaehler: 800 * GRADTAG_EINHEITEN_JE_PROMILLE, nenner: GRADTAG_EINHEITEN_JAHR },
    });
    expect(aufstellungsZeile(heizung)).toMatchObject({ verteilung: "Verbrauch 1.000 von 40.000 Einheiten", mietzeit: "Gradtage 800 von 1.000" });
    const wasser = posten({ umlageschluessel: "VERBRAUCH", mengenEinheit: "m³", anteil: { zaehler: 12, nenner: 600.5 }, aufteilung: "ZAEHLER", zeit: { zaehler: 10_000, nenner: 12_000 }, zeitEinheit: "m³" });
    expect(aufstellungsZeile(wasser)).toMatchObject({ verteilung: "Verbrauch 12,0 von 600,5 m³", mietzeit: "10 von 12 m³" });
    expect(aufstellungsZeile(posten({ umlageschluessel: "EINHEITEN", anteil: { zaehler: 1, nenner: 24 } })).verteilung).toBe("1 von 24 Einheiten im Haus");
    expect(aufstellungsZeile(posten({ umlageschluessel: "DIREKT", anteil: { zaehler: 1, nenner: 1 } })).verteilung).toBe("direkt zugeordnet");
  });

  it("ältere Posten: Gewichte der Hausverteilung, Verbrauch ohne Einheit in Prozent, unbekannter Gesamtbetrag leer", () => {
    expect(anteilText("VERBRAUCH", { zaehler: 12_500, nenner: 60_000 })).toBe("12,5 von 60,0");
    expect(anteilText("VERBRAUCH", { zaehler: 12_500, nenner: 60_000 }, { einheit: "m³" })).toBe("12,5 von 60,0 m³");
    expect(verteilungText("WOHNFLAECHE", { zaehler: 6540, nenner: 24500 }, "WOHNUNG")).toBe("Wohnfläche 65,40 von 245,00 m²");
    expect(verteilungText("WOHNFLAECHE", { zaehler: 1250, nenner: 5000 }, "STELLPLATZ")).toBe("Fläche 12,50 von 50,00 m²");
    expect(aufstellungsZeile(posten({ aufteilung: "ZAEHLER", zeit: { zaehler: 5, nenner: 6 }, einheitBetragCent: null, betragCent: 41_667 })).mietzeit).toBe("83,33\u00a0% laut Zähler");
    const nurAnteil = posten({ umlageschluessel: "HAUSVERWALTUNG", anteil: { zaehler: 1, nenner: 1 }, gesamtbetragCent: 50_000 });
    expect(aufstellungsZeile(nurAnteil)).toMatchObject({ gesamtCent: null, einheitCent: 50_000, verteilung: "laut Hausverwaltung" });
    expect(istNatuerlich({ hauskostenpostenId: "h", einheitBetragCent: null })).toBe(false);
    expect(istNatuerlich({ hauskostenpostenId: "h", einheitBetragCent: 1 })).toBe(true);
    expect(istNatuerlich({ hauskostenpostenId: null, einheitBetragCent: null })).toBe(true);
    expect(mengenPaar({ zaehler: 1.2345, nenner: 2 })).toBe("1,235 von 2,000");
  });

  it("Schlüssel Personen: Personentage nur aus den Hauskosten, sonst Tage", () => {
    const p = { umlageschluessel: "PERSONEN" as const, anteil: { zaehler: 730, nenner: 2920 }, zeit: { zaehler: 306, nenner: 365 } };
    expect(aufstellungsZeile(posten(p)).mietzeit).toBe("306 von 365 Personentagen");
    expect(aufstellungsZeile(posten({ ...p, zeitInTagen: true }))).toMatchObject({ mietzeit: "306 von 365 Tagen", verteilung: "730 von 2.920 Personentagen" });
  });

  it("Betrag der Einheit: gespeichert, sonst gerechnet, sonst unbekannt", () => {
    const basis = { betragCent: 41_918, gesamtbetragCent: 1_200_000, anteil: { zaehler: 50, nenner: 1200 }, zeit: { zaehler: 306, nenner: 365 } };
    expect(einheitBetrag({ ...basis, einheitBetragCent: null })).toBe(50_000);
    expect(einheitBetrag({ ...basis, gesamtbetragCent: 9_999, einheitBetragCent: 50_000 })).toBe(50_000);
    // von Hand geänderter Betrag passt zu keinem Kandidaten
    expect(einheitBetrag({ ...basis, betragCent: 30_000, einheitBetragCent: 50_000 })).toBeNull();
  });
});

describe("Spalten der Aufstellung", () => {
  const z = aufstellungsZeile(posten({}));
  const ganz = aufstellungsZeile(posten({ betragCent: 50_000, zeit: { zaehler: 365, nenner: 365 } }));
  const titel = (t: ReturnType<typeof aufstellungsTabelle>) => t.spalten.map((x) => x.titel);

  it("Teil-Mietzeit: sechs Spalten; ganze Mietzeit: vier", () => {
    const t = aufstellungsTabelle([z], { art: "WOHNUNG", teil: true, jahr: 2025 });
    expect(titel(t)).toEqual(["Kostenart", "Haus gesamt 2025", "Verteilung", "Wohnung im Jahr", "Ihre Mietzeit", "Ihr Anteil"]);
    expect(t.zeilen[0]).toEqual(["Gebäudeversicherung", eur("12.000,00"), "Wohnfläche 50,00 von 1.200,00 m²", eur("500,00"), "306 von 365 Tagen", eur("419,18")]);
    expect(titel(aufstellungsTabelle([ganz], { art: "WOHNUNG", teil: false, jahr: 2025 }))).toEqual(["Kostenart", "Haus gesamt 2025", "Verteilung", "Ihr Anteil"]);
  });

  it("Haus, Stellplatz, abweichender Zeitraum", () => {
    const direkt = aufstellungsZeile(posten({ umlageschluessel: "DIREKT", gesamtbetragCent: 50_000, anteil: { zaehler: 1, nenner: 1 } }));
    expect(titel(aufstellungsTabelle([direkt], { art: "HAUS", teil: true, jahr: 2025 }))).toEqual(["Kostenart", "Kosten 2025", "Verteilung", "Ihre Mietzeit", "Ihr Anteil"]);
    expect(titel(aufstellungsTabelle([z], { art: "HAUS", teil: true, jahr: 2025 })).slice(1, 4)).toEqual(["Kosten 2025", "Verteilung", "Haus im Jahr"]);
    expect(titel(aufstellungsTabelle([z], { art: "STELLPLATZ", teil: true, jahr: null })).slice(1, 4)).toEqual(["Haus gesamt im Zeitraum", "Verteilung", "Stellplatz im Zeitraum"]);
  });
});

describe("CO2-Stufe und Vorauszahlungen", () => {
  it("Stufe nur bei einem Satz der Tabelle", () => {
    expect([0, "30", "95.00", "15", null, ""].map(co2Stufe)).toEqual([1, 4, 10, null, null, null]);
  });

  it("„10 × 120,00 €“ nur beim Soll mit ganzen Monaten und gleichem Betrag", () => {
    const stufe = (ab: string, nk: number) => ({ gueltigAb: d(ab), kaltmieteCent: 50_000, nebenkostenVorauszahlungCent: nk });
    const zeit = { von: d("2025-03-01"), bis: d("2025-12-31") };
    expect(vorauszahlungenText("SOLL", 120_000, zeit, [stufe("2025-03-01", 12_000)])).toBe(`10 × ${eur("120,00")}`);
    expect(vorauszahlungenText("SOLL", 125_000, zeit, [stufe("2025-03-01", 12_000), stufe("2025-08-01", 13_000)])).toBe("laut Vereinbarung");
    expect(vorauszahlungenText("SOLL", 100_000, { ...zeit, von: d("2025-03-10") }, [stufe("2025-03-10", 12_000)])).toBe("laut Vereinbarung");
    expect(vorauszahlungenText("GEZAHLT", 120_000, zeit, [stufe("2025-03-01", 12_000)])).toBe("gezahlt");
    expect(vorauszahlungenText("EIGEN", 120_000, zeit, [])).toBeNull();
  });
});
