import { describe, expect, it } from "vitest";
import { leseEingaben } from "./eingaben";
import { rechneSzenario } from "./szenario";
import { beispiel, RAHMEN, STICHTAG } from "./testhilfe";

describe("Vermietung, Jahr 1", () => {
  const erg = rechneSzenario(beispiel(), "VERMIETUNG", RAHMEN, STICHTAG);
  const v = erg.vermietung!;

  it("Finanzierung des Beispiels", () => {
    expect(erg.kosten.gesamtCent).toBe(32_550_000);
    expect(erg.kosten.differenzCent).toBe(0);
    expect(erg.finanzierung.zinsenJahr1Cent).toBe(720_000);
    expect(erg.finanzierung.tilgungJahr1Cent).toBe(360_000);
  });

  it("Renditen und Faktor", () => {
    expect(v.jahresmieteSollCent).toBe(1_200_000);
    expect(v.mietausfallJahrCent).toBe(24_000);
    expect(v.nichtUmlagefaehigJahrCent).toBe(60_000);
    expect(v.ruecklageJahrCent).toBe(96_000);
    expect(v.kaufpreisfaktorHundertstel).toBe(2_500); // 300 000 / 12 000 = 25,00
    expect(v.bruttoRenditeBp).toBe(400); // 12 000 / 300 000 = 4 %
    // Reinertrag 12 000 − 240 − 600 − 960 = 10 200 €; / 325 500 € = 3,1336 % → 313 bp
    expect(v.nettoRenditeBp).toBe(313);
  });

  it("Überschuss vor Steuern", () => {
    // 10 200 − 7 200 Zinsen − 3 600 Tilgung = −600 € im Jahr → −50 € im Monat
    expect(v.ueberschussVorSteuernMonatCent).toBe(-5_000);
  });

  it("AfA, Steuerergebnis und Steuerersparnis (positiv)", () => {
    expect(v.afaBp).toBe(200);
    expect(v.afaVorgabe).toBe(true);
    // (300 000 + 25 500) × 80 % = 260 400 €; × 2 % = 5 208 €
    expect(v.afaBemessungCent).toBe(26_040_000);
    expect(v.afaJahrCent).toBe(520_800);
    // 12 000 − 240 − 7 200 − 5 208 − 600 = −1 248 € → Ersparnis 1 248 × 35 % = 436,80 €
    expect(v.steuerErgebnisJahr1Cent).toBe(-124_800);
    expect(v.steuerwirkungJahrCent).toBe(43_680);
    // (−600 + 436,80) / 12 = −13,60 €
    expect(v.ueberschussNachSteuernMonatCent).toBe(-1_360);
    // (−163,20 + 3 600) / 55 500 = 6,1924 % → 619 bp
    expect(v.eigenkapitalRenditeBp).toBe(619);
  });

  it("Mehrsteuer bei hoher Miete (Steuerwirkung negativ)", () => {
    const hoch = rechneSzenario(beispiel({ miete: 200_000 }), "VERMIETUNG", RAHMEN, STICHTAG).vermietung!;
    // 24 000 − 480 − 7 200 − 5 208 − 600 = 10 512 € → −3 679,20 €
    expect(hoch.steuerErgebnisJahr1Cent).toBe(1_051_200);
    expect(hoch.steuerwirkungJahrCent).toBe(-367_920);
  });

  it("ohne Miete: Faktor null; ohne Kaufpreis: Brutto null; ohne Eigenkapital: EK-Rendite null", () => {
    const leer = rechneSzenario(leseEingaben({}), "VERMIETUNG", RAHMEN, STICHTAG).vermietung!;
    expect(leer.kaufpreisfaktorHundertstel).toBeNull();
    expect(leer.bruttoRenditeBp).toBeNull();
    expect(leer.eigenkapitalRenditeBp).toBeNull();
  });

  it("ohne Wohnfläche: Rücklage 0 und Hinweis", () => {
    const ohne = rechneSzenario(beispiel(), "VERMIETUNG", { ...RAHMEN, wohnflaecheHundertstelQm: null }, STICHTAG);
    expect(ohne.vermietung?.ruecklageJahrCent).toBe(0);
    expect(ohne.vermietung?.ruecklageOhneFlaeche).toBe(true);
    expect(ohne.hinweise.some((h) => h.includes("Wohnfläche fehlt"))).toBe(true);
  });
});

describe("AfA-Vorgabe je Baujahr", () => {
  const satz = (baujahr: number | null) =>
    rechneSzenario(beispiel(), "VERMIETUNG", { ...RAHMEN, baujahr }, STICHTAG).vermietung!.afaBp;
  it.each([
    [1900, 250],
    [1924, 250],
    [1925, 200],
    [2022, 200],
    [2023, 300],
    [null, 200],
  ])("Baujahr %s → %i bp", (baujahr, bp) => {
    expect(satz(baujahr)).toBe(bp);
  });

  it("ohne Baujahr Hinweis, überschriebener Satz ohne Vorgabe", () => {
    const ohne = rechneSzenario(beispiel(), "VERMIETUNG", { ...RAHMEN, baujahr: null }, STICHTAG);
    expect(ohne.hinweise.some((h) => h.includes("Baujahr unbekannt"))).toBe(true);
    const e = beispiel();
    const eigen = rechneSzenario({ ...e, vermietung: { ...e.vermietung, afaBp: 400 } }, "VERMIETUNG", RAHMEN, STICHTAG);
    expect(eigen.vermietung?.afaBp).toBe(400);
    expect(eigen.vermietung?.afaVorgabe).toBe(false);
  });
});

describe("anschaffungsnahe Investition", () => {
  // Seit Paket „kauf3“: Anschaffungskosten des Gebäudes mit Nebenkosten (325 500 × 80 % = 260 400 €), 15 % davon
  // = 39 060 € netto; Beträge gelten als brutto (netto = brutto / 1,19), 39 060 × 1,19 = 46 481,40 €.
  it("genau 15 % (netto) → nicht in der AfA, mit Hinweis", () => {
    const erg = rechneSzenario(beispiel({ investition: 4_648_140 }), "VERMIETUNG", RAHMEN, STICHTAG);
    expect(erg.vermietung?.investitionAnschaffungsnah).toBe(false);
    expect(erg.vermietung?.afaBemessungCent).toBe(26_040_000);
    expect(erg.hinweise.some((h) => h.includes("Erhaltungsaufwand"))).toBe(true);
  });

  it("über 15 % → in der AfA-Bemessung", () => {
    const erg = rechneSzenario(beispiel({ investition: 4_648_141 }), "VERMIETUNG", RAHMEN, STICHTAG);
    expect(erg.vermietung?.investitionAnschaffungsnah).toBe(true);
    expect(erg.vermietung?.afaBemessungCent).toBe(26_040_000 + 4_648_141);
    expect(erg.hinweise.some((h) => h.includes("Erhaltungsaufwand"))).toBe(false);
  });
});
