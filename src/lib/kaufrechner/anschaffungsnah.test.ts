import { describe, expect, it } from "vitest";
import { leseEingaben, type Eingaben } from "./eingaben";
import { rechneAnschaffungsnah, nettoAusBrutto } from "./anschaffungsnah";
import { rechneBestandWirkung } from "./bestand-wirkung";
import { rechneKosten } from "./kosten";
import { ruecklageZuschlagQmJahrCent, uebernimmHinweisBetrag, wendeSanierungAn, mittelfristigMonatCent } from "./sanierung";
import { rechneSzenario } from "./szenario";
import { beispiel, RAHMEN, STICHTAG } from "./testhilfe";

// Beispiel: Kaufpreis 300 000 €, Nebenkosten 25 500 € (NRW 6,5 %, Notar 2 %), Bodenanteil 20 %
// → Anschaffungskosten des Gebäudes 325 500 × 80 % = 260 400 €, Grenze 15 % = 39 060 € (netto).
const AK = 26_040_000;
const GRENZE = 3_906_000;

function mit(e: Eingaben, sanierung: Partial<Eingaben["sanierung"]>, investition?: number): Eingaben {
  return leseEingaben({ ...e, kauf: { ...e.kauf, investitionCent: investition ?? e.kauf.investitionCent }, sanierung: { ...e.sanierung, ...sanierung } });
}

describe("15-Prozent-Grenze", () => {
  it("Basis mit Nebenkosten, Grenze in Euro", () => {
    const e = beispiel();
    const a = rechneAnschaffungsnah(e, rechneKosten(e, RAHMEN));
    expect(a.anschaffungskostenGebaeudeCent).toBe(AK);
    expect(a.grenzeCent).toBe(GRENZE);
    expect(a.ampel).toBe("gruen");
    expect(a.ueberschritten).toBe(false);
  });

  it("brutto: netto = brutto / 1,19; genau an der Grenze noch darunter", () => {
    expect(nettoAusBrutto(4_648_140)).toBe(3_906_000);
    const genau = beispiel({ investition: 4_648_140 });
    const a = rechneAnschaffungsnah(genau, rechneKosten(genau, RAHMEN));
    expect(a.geplantNettoCent).toBe(GRENZE);
    expect(a.ueberschritten).toBe(false);
    expect(a.ampel).toBe("gelb");
    expect(a.abstandNettoCent).toBe(0);
    const drueber = beispiel({ investition: 4_648_141 });
    expect(rechneAnschaffungsnah(drueber, rechneKosten(drueber, RAHMEN)).ueberschritten).toBe(true);
  });

  it("„Beträge sind netto“ und weitere Ausgaben der Jahre 2–3 zählen mit", () => {
    const e = mit(beispiel({ investition: 3_000_000 }), { betraegeNetto: true, weitereDreiJahreCent: 906_000 });
    const a = rechneAnschaffungsnah(e, rechneKosten(e, RAHMEN));
    expect(a.geplantCent).toBe(3_906_000);
    expect(a.ueberschritten).toBe(false);
    const e2 = mit(e, { weitereDreiJahreCent: 906_001 });
    const a2 = rechneAnschaffungsnah(e2, rechneKosten(e2, RAHMEN));
    expect(a2.ueberschritten).toBe(true);
    expect(a2.abstandNettoCent).toBe(-1);
  });

  it("Ampel gelb ab 90 %, Abstand brutto umgerechnet", () => {
    const e = mit(beispiel({ investition: 3_515_399 }), { betraegeNetto: true });
    expect(rechneAnschaffungsnah(e, rechneKosten(e, RAHMEN)).ampel).toBe("gruen");
    const e2 = mit(beispiel({ investition: 3_515_400 }), { betraegeNetto: true });
    expect(rechneAnschaffungsnah(e2, rechneKosten(e2, RAHMEN)).ampel).toBe("gelb");
    const b = beispiel({ investition: 1_190_000 }); // netto 10 000 €
    const a = rechneAnschaffungsnah(b, rechneKosten(b, RAHMEN));
    expect(a.abstandNettoCent).toBe(GRENZE - 1_000_000);
    expect(a.abstandCent).toBe(Math.round((GRENZE - 1_000_000) * 1.19));
  });

  it("Steuer: über der Grenze in die AfA, darunter auf Wunsch im ersten Jahr abziehen", () => {
    const ueber = rechneSzenario(beispiel({ investition: 5_000_000 }), "VERMIETUNG", RAHMEN, STICHTAG);
    expect(ueber.vermietung?.investitionAnschaffungsnah).toBe(true);
    expect(ueber.vermietung?.afaBemessungCent).toBe(AK + 5_000_000);
    expect(ueber.anschaffungsnah?.ampel).toBe("rot");

    const unter = beispiel({ investition: 1_000_000 });
    const ohne = rechneSzenario(unter, "VERMIETUNG", RAHMEN, STICHTAG);
    const mitAbzug = rechneSzenario(mit(unter, { erhaltungImErstenJahr: true }), "VERMIETUNG", RAHMEN, STICHTAG);
    expect(ohne.vermietung?.afaBemessungCent).toBe(AK);
    expect(mitAbzug.vermietung?.erhaltungJahr1Cent).toBe(1_000_000);
    expect(mitAbzug.vermietung!.steuerErgebnisJahr1Cent).toBe(ohne.vermietung!.steuerErgebnisJahr1Cent - 1_000_000);
    // Grenzsteuersatz 35 %: 3 500 € mehr Ersparnis
    expect(mitAbzug.vermietung!.steuerwirkungJahrCent - ohne.vermietung!.steuerwirkungJahrCent).toBe(350_000);
    // Option wirkt über der Grenze nicht
    const ueberMit = rechneSzenario(mit(beispiel({ investition: 5_000_000 }), { erhaltungImErstenJahr: true }), "VERMIETUNG", RAHMEN, STICHTAG);
    expect(ueberMit.vermietung?.erhaltungJahr1Cent).toBe(0);
  });

  it("Eigennutzung: keine Grenze", () => {
    expect(rechneSzenario(beispiel({ investition: 5_000_000 }), "EIGENNUTZUNG", RAHMEN, STICHTAG).anschaffungsnah).toBeNull();
  });
});

describe("Sanierung im Szenario", () => {
  const u = (betraege: number[], mittel = 0) => ({
    aufstellung: betraege.map((b, i) => ({ bauteil: `b${i}`, bezeichnung: `Bauteil ${i}`, betragCent: b })),
    mittelfristigCent: mittel,
    gemeinschaftSofortCent: 0,
    gemeinschaftMittelfristigCent: 0,
  });

  it("Übernahme ersetzt die alten Sanierungszeilen, von Hand und aus Hinweisen bleibt", () => {
    const start = beispiel({ investition: 100_000 }); // 1 000 € von Hand
    const einmal = wendeSanierungAn(start, u([500_000, 200_000], 900_000), "2026-12-21");
    expect(einmal.kauf.investitionCent).toBe(800_000);
    expect(einmal.sanierung.aufstellung).toHaveLength(2);
    expect(einmal.sanierung.mittelfristigCent).toBe(900_000);
    const zweimal = wendeSanierungAn(einmal, u([500_000, 200_000], 900_000), "2026-12-22");
    expect(zweimal.kauf.investitionCent).toBe(800_000);
    const hinweis = uebernimmHinweisBetrag(zweimal, { hinweisId: "h1", bezeichnung: "Sonderumlage Dach", betragCent: 300_000, ziel: "investition" });
    expect(hinweis.doppelt).toBe(false);
    expect(hinweis.eingaben.kauf.investitionCent).toBe(1_100_000);
    expect(uebernimmHinweisBetrag(hinweis.eingaben, { hinweisId: "h1", bezeichnung: "x", betragCent: 1, ziel: "investition" }).doppelt).toBe(true);
    const neu = wendeSanierungAn(hinweis.eingaben, u([100_000]), "2026-12-23");
    expect(neu.kauf.investitionCent).toBe(100_000 + 100_000 + 300_000);
    expect(neu.sanierung.aufstellung.map((z) => z.quelle)).toEqual(["sanierung", "hinweis"]);
    const sonst = uebernimmHinweisBetrag(neu, { hinweisId: "h2", bezeichnung: "Sonderumlage", betragCent: 50_000, ziel: "sonstige" });
    expect(sonst.eingaben.kauf.sonstigeCent).toBe(50_000);
  });

  it("mittelfristige Maßnahmen über 10 Jahre in die Rücklage je m² bzw. in die laufenden Kosten", () => {
    // 24 000 € / 10 Jahre / 80 m² = 30 €/m² und Jahr
    const e = mit(beispiel(), { mittelfristigCent: 2_400_000, mittelfristigInRuecklage: true });
    expect(ruecklageZuschlagQmJahrCent(e, 8_000)).toBe(3_000);
    expect(ruecklageZuschlagQmJahrCent(e, null)).toBe(0);
    expect(ruecklageZuschlagQmJahrCent(mit(e, { mittelfristigInRuecklage: false }), 8_000)).toBe(0);
    const erg = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG);
    // (12 + 30) €/m² × 80 m² = 3 360 €
    expect(erg.vermietung?.ruecklageJahrCent).toBe(336_000);
    expect(mittelfristigMonatCent(e)).toBe(20_000);
    expect(rechneSzenario(e, "EIGENNUTZUNG", RAHMEN, STICHTAG).eigennutzung?.mittelfristigMonatCent).toBe(20_000);
  });
});

describe("Wirkung auf den Bestand", () => {
  it("heute gegenüber mit Kauf", () => {
    const e = beispiel();
    const erg = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG);
    const b = { kaltmieteMonatCent: 200_000, rateMonatCent: 120_000, restschuldCent: 30_000_000, einheiten: 2, darlehen: 2, ohneRate: 0, ohneRestschuld: 1, eigentuemer: null };
    const w = rechneBestandWirkung(b, e, "VERMIETUNG", erg);
    expect(w.heute).toEqual({ kaltmieteMonatCent: 200_000, rateMonatCent: 120_000, ueberschussMonatCent: 80_000, schuldenCent: 30_000_000, schuldenFaktorHundertstel: 1250 });
    expect(w.mitKauf.kaltmieteMonatCent).toBe(300_000);
    expect(w.mitKauf.rateMonatCent).toBe(120_000 + erg.finanzierung.rateGesamtCent);
    expect(w.mitKauf.schuldenCent).toBe(30_000_000 + 27_000_000);
    expect(w.annahme).toContain("ohne Restschuld");
    const eigen = rechneBestandWirkung({ ...b, kaltmieteMonatCent: 0 }, e, "EIGENNUTZUNG", rechneSzenario(e, "EIGENNUTZUNG", RAHMEN, STICHTAG));
    expect(eigen.mitKauf.kaltmieteMonatCent).toBe(0);
    expect(eigen.heute.schuldenFaktorHundertstel).toBeNull();
  });
});
