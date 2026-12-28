// Angebot, Ermittlung aus der Nebenkostenabrechnung, Mietangebot und Ablauf mit einer öffentlichen Stelle. Alle Zahlen erfunden.

import { describe, expect, it } from "vitest";
import { amtSchritte } from "@/lib/interessenten/amt";
import { HINWEIS_UNTERLAGEN } from "@/lib/interessenten/fragen";
import { mietangebot, type MietangebotDaten } from "@/lib/schreiben/mietangebot";
import { angebotKurz, bruttokaltmieteCent, gesamtmieteCent, vorauszahlungCent, wasFehlt } from "./angebot";
import { ermittleNebenkosten, gruppeVorschlag, monateImZeitraum, type ErmittlungsEingabe, type ErmittlungsPosten } from "./nebenkosten-ermittlung";

const normal = (s: string) => s.replace(/\u00a0/g, " ");
const A = { kaltmieteCent: 60_000, kalteNebenkostenCent: 12_000, heizkostenCent: 8_000, haushaltsstromCent: null as number | null, kautionCent: 180_000, freiAb: new Date("2027-02-01"), aufteilungPruefen: false };

describe("Angebot", () => {
  it("Summe der Vorauszahlung: fehlende Teile zählen nicht, ohne jede Angabe null", () => {
    expect(vorauszahlungCent(A)).toBe(20_000);
    expect(vorauszahlungCent({ ...A, haushaltsstromCent: 3_000 })).toBe(23_000);
    expect(vorauszahlungCent({ ...A, heizkostenCent: null })).toBe(12_000);
    expect(vorauszahlungCent({ kalteNebenkostenCent: null, heizkostenCent: null, haushaltsstromCent: null })).toBeNull();
    expect(gesamtmieteCent(A)).toBe(80_000);
    expect(normal(angebotKurz(A))).toBe("600,00 € kalt + 200,00 € Nebenkosten · frei ab 01.02.2027");
  });
  it("Bruttokaltmiete nur mit geprüfter Aufteilung", () => {
    expect(bruttokaltmieteCent(A)).toBe(72_000);
    expect(bruttokaltmieteCent({ ...A, aufteilungPruefen: true })).toBeNull();
    expect(bruttokaltmieteCent({ ...A, kaltmieteCent: null })).toBeNull();
  });
  it("Was noch fehlt", () => {
    const voll = { angebot: A, vermieterVollstaendig: true, exposeVorhanden: true, vertragGeschlossen: false, bedingungenOffen: false };
    expect(wasFehlt(voll)).toEqual([]);
    expect(wasFehlt({ ...voll, vermieterVollstaendig: false, exposeVorhanden: false, bedingungenOffen: true, angebot: { ...A, kaltmieteCent: null, aufteilungPruefen: true } })).toEqual(["vermieter", "kaltmiete", "aufteilung", "bedingungen", "expose"]);
  });
});

const posten = (id: string, bezeichnung: string, kostenart: number | null, betragCent: number, o: Partial<ErmittlungsPosten> = {}): ErmittlungsPosten => ({
  id, bezeichnung, kostenart, betragCent, umlagefaehig: true, gesamtbetragCent: null, einheitBetragCent: null, anteil: null, zeit: null, vermerk: null, ...o,
});
const JAHR: ErmittlungsEingabe = {
  posten: [
    posten("g", "Grundsteuer", 1, 24_000),
    posten("m", "Müll", 8, 14_000),
    posten("a", "Allgemeinstrom", 11, 4_000),
    posten("h", "Heizung und Warmwasser", 6, 99_000),
    posten("s", "Strom Wohnungszähler", 17, 36_600),
    posten("v", "Verwaltung", null, 30_000, { umlagefaehig: false }),
  ],
  co2AnteilCent: 3_000,
  zeitraumVon: "2025-01-01",
  zeitraumBis: "2025-12-31",
  mietzeitTage: 365,
};

describe("Ermittlung aus der Nebenkostenabrechnung", () => {
  it("drei Gruppen, CO2-Abzug bei der Heizung, auf volle Euro aufgerundet; Summe = Vorauszahlung", () => {
    const e = ermittleNebenkosten(JAHR);
    expect(e.gruppen.KALT).toMatchObject({ zeitraumCent: 42_000, monatCent: 3_500, vorschlagCent: 3_500 });
    expect(e.gruppen.HEIZUNG).toEqual({ zeitraumCent: 99_000, co2Cent: 3_000, nettoCent: 96_000, monatCent: 8_000, vorschlagCent: 8_000 });
    expect(e.gruppen.STROM).toMatchObject({ monatCent: 3_050, vorschlagCent: 3_100 });
    // bisherige Vorauszahlung im Beispiel: 145,50 € → aufgerundet je Gruppe 146 €
    expect(e.summeCent).toBe(14_600);
    expect(e.nichtUmlagefaehigCent).toBe(30_000);
    expect(e.zeilen.find((z) => z.id === "a")!.gruppe).toBe("KALT");
    expect(e.zeilen.find((z) => z.id === "s")).toMatchObject({ gruppe: "STROM", sicher: false, verschoben: false });
  });
  it("ein verschobener Posten zählt in der gewählten Gruppe, auch für den CO2-Abzug", () => {
    const e = ermittleNebenkosten(JAHR, { s: "KALT", h: "KALT" });
    expect(e.gruppen.KALT.zeitraumCent).toBe(42_000 + 36_600 + 99_000);
    expect(e.gruppen.HEIZUNG.vorschlagCent).toBeNull();
    expect(e.gruppen.STROM.vorschlagCent).toBeNull();
    expect(e.co2OhneHeizung).toBe(true);
    expect(e.zeilen.find((z) => z.id === "s")!.verschoben).toBe(true);
  });
  it("heute nicht mehr umlagefähig (Kabel): gekennzeichnet, in keiner Summe; mit gewählter Gruppe zählt der Posten wieder", () => {
    const mitKabel = { ...JAHR, posten: [...JAHR.posten, posten("k", "Kabelanschluss", 15, 12_000, { entfaellt: "seit 01.07.2024 nicht mehr umlagefähig" })] };
    const ohne = ermittleNebenkosten(mitKabel);
    expect(ohne.zeilen.find((z) => z.id === "k")).toMatchObject({ gruppe: "OHNE", entfaellt: "seit 01.07.2024 nicht mehr umlagefähig", verschoben: false, einheitCent: 12_000 });
    expect([ohne.summeCent, ohne.ohneCent, ohne.nichtUmlagefaehigCent]).toEqual([14_600, 12_000, 30_000]);
    const mit = ermittleNebenkosten(mitKabel, { k: "KALT" });
    expect(mit.zeilen.find((z) => z.id === "k")!.verschoben).toBe(true);
    expect([mit.gruppen.KALT.zeitraumCent, mit.summeCent, mit.ohneCent]).toEqual([54_000, 15_600, 0]);
  });
  it("Teiljahr: Kosten der Einheit im ganzen Zeitraum, nicht der Anteil des Mieters durch zwölf", () => {
    const halb = { zaehler: 90, nenner: 365 };
    const gradtage = { zaehler: 450, nenner: 1000 };
    const e = ermittleNebenkosten({
      ...JAHR,
      posten: [posten("g", "Grundsteuer", 1, 5_918, { einheitBetragCent: 24_000, zeit: halb }), posten("h", "Heizung", 4, 43_200, { einheitBetragCent: 96_000, zeit: gradtage }), posten("f", "Gartenpflege", 10, 9_000)],
      co2AnteilCent: 900,
      mietzeitTage: 90,
    });
    expect(e.gruppen.HEIZUNG).toMatchObject({ zeitraumCent: 96_000, co2Cent: 2_000, monatCent: 7_833, vorschlagCent: 7_900 });
    // Gartenpflege ohne Zeitanteil: 90,00 € × 365/90 = 365,00 €, gekennzeichnet
    expect(e.zeilen.map((z) => [z.id, z.einheitCent, z.nachTagen])).toEqual([["g", 24_000, false], ["h", 96_000, false], ["f", 36_500, true]]);
    expect(e.gruppen.KALT.vorschlagCent).toBe(5_100);
  });
  it("nur kalte Posten: keine Heizkosten und kein Strom vorgeschlagen; leere Abrechnung ohne Vorschlag", () => {
    const e = ermittleNebenkosten({ ...JAHR, posten: JAHR.posten.slice(0, 2), co2AnteilCent: 0 });
    expect([e.gruppen.KALT.vorschlagCent, e.gruppen.HEIZUNG.vorschlagCent, e.gruppen.STROM.vorschlagCent]).toEqual([3_200, null, null]);
    expect(ermittleNebenkosten({ ...JAHR, posten: [] }).summeCent).toBeNull();
  });
  it("Monate: volle Kalendermonate, sonst Tage × 12 / 365; genau teilbare Beträge werden nicht aufgerundet", () => {
    expect(monateImZeitraum("2025-07-01", "2026-06-30")).toEqual({ zaehler: 12, nenner: 1, tage: 365 });
    expect(monateImZeitraum("2025-04-01", "2025-09-30")).toMatchObject({ zaehler: 6, nenner: 1 });
    expect(monateImZeitraum("2025-01-15", "2025-03-28")).toEqual({ zaehler: 73 * 12, nenner: 365, tage: 73 });
    const e = ermittleNebenkosten({ ...JAHR, posten: [posten("g", "Grundsteuer", 1, 2_400)], co2AnteilCent: 0, zeitraumVon: "2025-01-15", zeitraumBis: "2025-03-28", mietzeitTage: 73 });
    expect(e.gruppen.KALT).toMatchObject({ monatCent: 1_000, vorschlagCent: 1_000 });
  });
  it("Gruppe ohne eindeutige Kostenart ist nur ein Vorschlag", () => {
    expect(gruppeVorschlag({ kostenart: 5, bezeichnung: "Warmwasser" })).toEqual({ gruppe: "HEIZUNG", sicher: true });
    expect(gruppeVorschlag({ kostenart: null, bezeichnung: "Heizkosten laut Messdienst" })).toEqual({ gruppe: "HEIZUNG", sicher: false });
    expect(gruppeVorschlag({ kostenart: 17, bezeichnung: "Rauchmelder" })).toEqual({ gruppe: "KALT", sicher: false });
    expect(gruppeVorschlag({ kostenart: null, bezeichnung: "Hausstrom" })).toEqual({ gruppe: "KALT", sicher: false });
  });
});

describe("Mietangebot", () => {
  const voll: MietangebotDaten = {
    vermieter: [{ name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig" }],
    mietsache: { art: "Wohnung", bezeichnung: "WE 1", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" },
    wohnflaecheQm: "72.5", zimmer: "3", baujahr: 1994, energietraeger: "Gas", angebot: { ...A, haushaltsstromCent: 3_000 }, interessenten: ["Mara Muster"], erwachsene: 1, kinder: 2, datum: new Date("2027-01-04"), gueltigBis: new Date("2027-01-18"),
  };
  it("alle Angaben mit Bruttokaltmiete, Strom getrennt und Gesamtbetrag", () => {
    const m = mietangebot(voll);
    expect(m.miete.map(([t, w]) => [t, normal(w)])).toEqual([
      ["Kaltmiete im Monat", "600,00 €"],
      ["Kalte Nebenkosten im Monat (Vorauszahlung)", "120,00 €"],
      ["Bruttokaltmiete im Monat (Kaltmiete und kalte Nebenkosten)", "720,00 €"],
      ["Heizung und Warmwasser im Monat (Vorauszahlung)", "80,00 €"],
      ["Haushaltsstrom im Monat (Vorauszahlung; nicht Teil der Kosten der Unterkunft und Heizung)", "30,00 €"],
      ["Gesamtbetrag im Monat", "830,00 €"],
      ["Kaution", "1.800,00 €"],
    ]);
    expect(Object.fromEntries(m.parteien)["Einziehende Personen"]).toBe("1 Erwachsener, 2 Kinder");
    expect(m.saetze.join(" ")).toContain("unverbindlich");
    expect(m.saetze.join(" ")).toContain("bis zum 18.01.2027");
  });
  it("Ort und Datum: Ort aus der Anschrift des Vermieters, ohne erkennbaren Ort nur das Datum", () => {
    expect(mietangebot(voll).datum).toBe("Leipzig, 04.01.2027");
    expect(mietangebot({ ...voll, vermieter: [{ name: "Vera Vermieter", anschrift: "Postfach" }] }).datum).toBe("04.01.2027");
  });
  it("Strom in den Nebenkosten: Anmerkung darunter, Bruttokaltmiete ohne ihn; ohne Betrag wird keine behauptet", () => {
    const zeilen = (haushaltsstromCent: number | null, kalteNebenkostenCent: number | null = 12_000) =>
      mietangebot({ ...voll, stromInNebenkosten: true, angebot: { ...A, kalteNebenkostenCent, haushaltsstromCent } }).miete.map(([t, w]) => `${t}: ${normal(w)}`);
    expect(zeilen(3_000)).toEqual([
      "Kaltmiete im Monat: 600,00 €",
      "Kalte Nebenkosten im Monat (Vorauszahlung): 150,00 €",
      "Darin enthalten: Strom der Wohnung: rund 30,00 € im Monat",
      "Bruttokaltmiete im Monat (Kaltmiete und kalte Nebenkosten, ohne Strom): 720,00 €",
      "Heizung und Warmwasser im Monat (Vorauszahlung): 80,00 €",
      "Gesamtbetrag im Monat: 830,00 €",
      "Kaution: 1.800,00 €",
    ]);
    expect(zeilen(null).slice(1, 4)).toEqual(["Kalte Nebenkosten im Monat (Vorauszahlung): 120,00 €", "Darin enthalten: Strom der Wohnung: Betrag nicht angegeben", "Heizung und Warmwasser im Monat (Vorauszahlung): 80,00 €"]);
    // Kalte Nebenkosten noch offen: Der Strom steht weiter für sich.
    expect(zeilen(3_000, null).join()).toContain("Haushaltsstrom im Monat");
  });
  it("Fehlendes entfällt; ungeprüfte Aufteilung behauptet keine Bruttokaltmiete", () => {
    const m = mietangebot({ ...voll, wohnflaecheQm: null, zimmer: null, baujahr: null, energietraeger: null, erwachsene: null, kinder: null, gueltigBis: null, angebot: { ...A, heizkostenCent: null, kautionCent: null, freiAb: null, aufteilungPruefen: true } });
    expect(m.mietsache.map(([t]) => t)).toEqual(["Mietsache", "Frühester Einzug"]);
    expect(m.parteien.map(([t]) => t)).toEqual(["Vermieter", "Mietinteressent"]);
    expect(m.miete.map(([t]) => t)).toEqual(["Kaltmiete im Monat", "Nebenkosten im Monat (Vorauszahlung)", "Gesamtbetrag im Monat"]);
    expect(m.saetze).toHaveLength(1);
  });
});

it("Ablauf mit öffentlicher Stelle: Schritte erledigen sich aus den Daten; das Formular nennt den Weg", () => {
  const erledigt = (o: Parameters<typeof amtSchritte>[0]) => amtSchritte(o).map((s) => s.erledigt);
  expect(erledigt({ schreibenVorhanden: false, kostenuebernahmeVorhanden: false, stand: "WILL_ANMIETEN" })).toEqual([false, false, false]);
  expect(erledigt({ schreibenVorhanden: true, kostenuebernahmeVorhanden: true, stand: "AUSGEWAEHLT" })).toEqual([true, true, false]);
  // Schritt 2 nennt beide Wege: Link und eigener Upload
  const bescheid = amtSchritte({ schreibenVorhanden: true, kostenuebernahmeVorhanden: false, stand: "WILL_ANMIETEN" }).find((s) => s.id === "bescheid")!;
  expect(bescheid.text).toMatch(/über den Link „Nachweise und Vertragsdaten“.*Sie laden ihn hier selbst hoch/);
  expect(HINWEIS_UNTERLAGEN.KOSTENUEBERNAHME).toContain("Mietangebot");
});
