import { describe, expect, it } from "vitest";
import { BOM } from "@/lib/csv";
import { leseEingaben } from "./eingaben";
import { passeDarlehen1An, rechneSzenario, tilgungsplanCsv } from "./index";
import { beispiel, RAHMEN, STICHTAG } from "./testhilfe";

describe("leseEingaben", () => {
  it("leeres, altes oder kaputtes JSON bekommt Vorgaben", () => {
    for (const roh of [null, undefined, {}, "kaputt", 42, [], { kauf: "kaputt", finanzierung: 42, vermietung: [] }]) {
      const e = leseEingaben(roh);
      expect(e.kauf.kaufpreisCent).toBe(0);
      expect(e.kauf.bodenanteilBp).toBe(2_000);
      expect(e.finanzierung.darlehen).toEqual([]);
      expect(e.vermietung.grenzsteuersatzBp).toBe(3_500);
    }
    const teils = leseEingaben({
      version: 0,
      kauf: { kaufpreisCent: "abc", maklerBp: 357 },
      finanzierung: { darlehen: [{ betragCent: -5, sollzinsBp: 400 }], beginn: "2026-13" },
      unbekannt: true,
    });
    expect(teils.version).toBe(1);
    expect(teils.kauf.kaufpreisCent).toBe(0);
    expect(teils.kauf.maklerBp).toBe(357);
    expect(teils.finanzierung.darlehen[0]?.betragCent).toBe(0);
    expect(teils.finanzierung.darlehen[0]?.sollzinsBp).toBe(400);
    expect(teils.finanzierung.beginn).toBeNull();
    // auch damit lässt sich rechnen
    expect(() => rechneSzenario(teils, "VERMIETUNG", RAHMEN, STICHTAG)).not.toThrow();
  });
});

describe("Eigennutzung", () => {
  const e = leseEingaben({
    kauf: { kaufpreisCent: 40_000_000 },
    finanzierung: {
      eigenkapitalCent: 10_000_000,
      darlehen: [{ betragCent: 30_000_000, sollzinsBp: 350, anfTilgungBp: 200, sondertilgungJahrCent: 300_000 }],
    },
    eigennutzung: { ersparteMieteMonatCent: 120_000, kostenMonatCent: 35_000 },
  });
  const erg = rechneSzenario(e, "EIGENNUTZUNG", RAHMEN, STICHTAG);
  const en = erg.eigennutzung!;

  it("nur Eigennutzung gefüllt", () => {
    expect(erg.vermietung).toBeNull();
    expect(erg.umkehr).toBeNull();
    expect(erg.annahmen.eigennutzung).toContain("§ 35a EStG");
    expect(erg.annahmen.eigennutzung).toContain("keine Abschreibung");
  });

  it("Belastung und Mehrbelastung", () => {
    // Rate 30 000 000 × 550 / 120 000 = 137 500 €-Cent; im ersten Jahr regelmäßig gleich → Belastung 137 500 + 35 000
    expect(erg.finanzierung.rateJahr1MonatCent).toBe(137_500);
    expect(en.belastungMonatCent).toBe(172_500);
    expect(en.mehrbelastungMonatCent).toBe(52_500);
  });

  it("getilgt nach 10/20 Jahren = Betrag − Restschuld (mit Sondertilgung)", () => {
    const jahre = erg.finanzierung.jahre;
    expect(en.getilgt10JahreCent).toBe(30_000_000 - jahre[9]!.restschuldCent);
    expect(en.getilgt20JahreCent).toBe(30_000_000 - jahre[19]!.restschuldCent);
    const summe10 = jahre.slice(0, 10).reduce((a, j) => a + j.tilgungCent + j.sondertilgungCent, 0);
    expect(en.getilgt10JahreCent).toBe(summe10);
  });

  it("Stresstest nur Anschlusszins, mit getilgt nach 20 Jahren", () => {
    expect(erg.stresstest.map((s) => s.schluessel)).toEqual(["anschlusszins"]);
    const werte = erg.stresstest[0]!.werte;
    expect(werte.map((w) => w.bezeichnung)).toEqual(["Laufzeit bis schuldenfrei", "Zinsen gesamt", "Getilgt nach 20 Jahren"]);
    expect(werte[0]?.vorher).toBe(erg.finanzierung.laufzeit.monate);
    expect(werte[0]!.wert!).toBeGreaterThan(werte[0]!.vorher!);
    expect(werte[1]!.wert!).toBeGreaterThan(werte[1]!.vorher!);
    expect(werte[2]?.vorher).toBe(en.getilgt20JahreCent);
    expect(werte[2]!.wert!).toBeLessThan(werte[2]!.vorher!);
  });
});

describe("Stresstest Vermietung", () => {
  const erg = rechneSzenario(beispiel(), "VERMIETUNG", RAHMEN, STICHTAG);
  const v = erg.vermietung!;
  const variante = (k: string) => erg.stresstest.find((s) => s.schluessel === k)!;

  it("drei Varianten", () => {
    expect(erg.stresstest.map((s) => s.schluessel)).toEqual(["anschlusszins", "leerstand", "instandhaltung"]);
  });

  it("Anschlusszins: Darlehen A wird nie getilgt → Laufzeit null", () => {
    const w = variante("anschlusszins").werte;
    expect(w[0]).toMatchObject({ einheit: "laufzeit", wert: null, vorher: null });
  });

  it("3 Monate Leerstand: Ausfall 3 000 € statt 240 €", () => {
    // vor Steuern: −600 € − (3 000 − 240) = −3 360 € im Jahr → −280 € im Monat
    const w = variante("leerstand").werte;
    expect(w[0]).toMatchObject({ wert: -28_000, vorher: v.ueberschussVorSteuernMonatCent });
    // Steuerergebnis −1 248 − 2 760 = −4 008 € → Ersparnis 1 402,80 €; (−3 360 + 1 402,80) / 12 = −163,10 €
    expect(w[1]).toMatchObject({ wert: -16_310, vorher: v.ueberschussNachSteuernMonatCent });
  });

  it("Instandhaltung verdoppelt: Rücklage 1 920 € statt 960 €", () => {
    const w = variante("instandhaltung").werte;
    // vor Steuern −600 − 960 = −1 560 € → −130 €; Rücklage steuerlich ohne Wirkung → nach Steuern −13,60 − 80 = −93,60 €
    expect(w[0]?.wert).toBe(-13_000);
    expect(w[1]?.wert).toBe(-9_360);
    // Nettorendite (10 200 − 960) / 325 500 = 2,8387 % → 284 bp
    expect(w[2]).toMatchObject({ einheit: "bp", wert: 284, vorher: 313 });
  });
});

describe("Annahmen und Hinweise", () => {
  it("Annahmen ohne Präfix, Hinweise zu nie und Grunderwerbsteuer (unbekanntes Bundesland)", () => {
    const erg = rechneSzenario(beispiel(), "VERMIETUNG", { ...RAHMEN, bundesland: "TH" }, STICHTAG);
    for (const satz of Object.values(erg.annahmen)) expect(satz.startsWith("So gerechnet")).toBe(false);
    expect(erg.annahmen.finanzierung).toContain("Anschlusszins");
    expect(erg.hinweise.some((h) => h.startsWith("A wird nie getilgt"))).toBe(true);
    // Alle Sätze am 22.12.2026 nachgelesen (sicher): kein „bitte prüfen“ mehr, auch nicht für Thüringen
    expect(erg.hinweise.some((h) => h.includes("Thüringen") && h.includes("prüfen"))).toBe(false);
    const unbekannt = rechneSzenario(beispiel(), "VERMIETUNG", { ...RAHMEN, bundesland: null }, STICHTAG);
    expect(unbekannt.hinweise.some((h) => h.startsWith("Bundesland unbekannt"))).toBe(true);
  });

  it("Lücke wird genannt und verschwindet nach passeDarlehen1An", () => {
    const e = leseEingaben({ kauf: { kaufpreisCent: 10_000_000 }, finanzierung: { eigenkapitalCent: 1_000_000 } });
    expect(rechneSzenario(e, "EIGENNUTZUNG", RAHMEN, STICHTAG).hinweise.some((h) => h.startsWith("Finanzierungslücke"))).toBe(
      true,
    );
    const angepasst = rechneSzenario(passeDarlehen1An(e, RAHMEN), "EIGENNUTZUNG", RAHMEN, STICHTAG);
    expect(angepasst.kosten.differenzCent).toBe(0);
    expect(angepasst.hinweise.some((h) => h.startsWith("Finanzierungslücke"))).toBe(false);
  });
});

describe("tilgungsplanCsv", () => {
  it("Kopf, Abschnitte und keine Formel-Injektion", () => {
    const e = beispiel();
    e.finanzierung.darlehen[0]!.name = '=HYPERLINK("http://x")';
    const csv = tilgungsplanCsv(rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG));
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv).toContain("Jahr;Kalenderjahr;Zinsen;Tilgung;Sondertilgung;Rate;Restschuld\r\n");
    expect(csv).toContain("Summe aller Darlehen");
    expect(csv).toContain(`Darlehen 1;"'=HYPERLINK(""http://x"")"`);
    expect(csv).not.toMatch(/(^|;)=/m);
    // Jahr 1 Summe: Zinsen 7 200 €, Tilgung 3 600 €, Rate 10 800 €
    expect(csv).toContain("1;2027;7200,00;3600,00;0,00;10800,00;");
  });
});

describe("Rechenzeit", () => {
  it("rechneSzenario mit Umkehrfragen und Stresstest unter 200 ms", () => {
    const e = leseEingaben({
      kauf: { kaufpreisCent: 45_000_000, maklerBp: 357, investitionCent: 2_000_000 },
      finanzierung: {
        eigenkapitalCent: 9_000_000,
        darlehen: [
          { betragCent: 30_000_000, sollzinsBp: 385, anfTilgungBp: 150, sondertilgungJahrCent: 500_000 },
          { betragCent: 10_000_000, sollzinsBp: 250, tilgungsart: "rate", rateCent: 40_000, tilgungsfreiMonate: 12 },
        ],
      },
      vermietung: { kaltmieteMonatCent: 140_000, nichtUmlagefaehigMonatCent: 9_000 },
    });
    rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG); // Aufwärmen
    const start = process.cpuUsage(); // Rechenzeit statt Uhrzeit: Andere Tests laufen gleichzeitig
    const erg = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG);
    expect(process.cpuUsage(start).user / 1000).toBeLessThan(200);
    expect(erg.umkehr?.noetigeMieteNachSteuern.status).toBe("ok");
  });
});
