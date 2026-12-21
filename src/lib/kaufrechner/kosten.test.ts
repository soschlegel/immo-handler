import { describe, expect, it } from "vitest";
import { leseEingaben, neuesDarlehen, type ObjektRahmen } from "./eingaben";
import { passeDarlehen1An, rechneKosten } from "./kosten";

const NRW: ObjektRahmen = { wohnflaecheHundertstelQm: 8_000, baujahr: 1990, bundesland: "NW" };

describe("rechneKosten", () => {
  // 300 000 € in NRW: Grunderwerbsteuer 6,5 % = 19 500 €; Notar 2 % = 6 000 €; Makler 3,57 % = 10 710 €;
  // sonstige 500 €; Nebenkosten 36 710 €; Investition 10 000 € → Gesamt 346 710 €.
  const e = leseEingaben({
    kauf: { kaufpreisCent: 30_000_000, maklerBp: 357, sonstigeCent: 50_000, investitionCent: 1_000_000 },
    finanzierung: { eigenkapitalCent: 6_000_000, darlehen: [{ betragCent: 28_000_000 }] },
  });

  it("Grunderwerbsteuer aus dem Bundesland", () => {
    const k = rechneKosten(e, NRW);
    expect(k.nebenkosten.grunderwerbsteuerBp).toBe(650);
    expect(k.nebenkosten.grunderwerbsteuerVorgabe).toBe(true);
    expect(k.nebenkosten.grunderwerbsteuerCent).toBe(1_950_000);
    expect(k.nebenkosten.notarGrundbuchCent).toBe(600_000);
    expect(k.nebenkosten.maklerCent).toBe(1_071_000);
    expect(k.nebenkosten.summeCent).toBe(3_671_000);
    expect(k.gesamtCent).toBe(34_671_000);
    // EK-Quote 6 000 000 / 34 671 000 = 17,305 % → 1 731 bp
    expect(k.eigenkapitalquoteBp).toBe(1_731);
    // Differenz 6 000 000 + 28 000 000 − 34 671 000 = −671 000
    expect(k.differenzCent).toBe(-671_000);
  });

  it("Grunderwerbsteuer überschrieben, Bayern und unbekanntes Land", () => {
    const ueber = rechneKosten({ ...e, kauf: { ...e.kauf, grunderwerbsteuerBp: 500 } }, NRW);
    expect(ueber.nebenkosten.grunderwerbsteuerVorgabe).toBe(false);
    expect(ueber.nebenkosten.grunderwerbsteuerCent).toBe(1_500_000);
    expect(rechneKosten(e, { ...NRW, bundesland: "BY" }).nebenkosten.grunderwerbsteuerCent).toBe(1_050_000);
    expect(rechneKosten(e, { ...NRW, bundesland: null }).nebenkosten.grunderwerbsteuerBp).toBe(650);
  });

  it("Gesamtkosten 0 → EK-Quote null", () => {
    expect(rechneKosten(leseEingaben({}), NRW).eigenkapitalquoteBp).toBeNull();
  });
});

describe("passeDarlehen1An", () => {
  it("füllt die Lücke über Darlehen 1, übrige bleiben", () => {
    const e = leseEingaben({
      kauf: { kaufpreisCent: 30_000_000 },
      finanzierung: {
        eigenkapitalCent: 5_000_000,
        darlehen: [{ name: "Bank", betragCent: 1 }, { name: "KfW", betragCent: 10_000_000 }],
      },
    });
    const a = passeDarlehen1An(e, NRW);
    const k = rechneKosten(a, NRW);
    expect(k.differenzCent).toBe(0);
    expect(a.finanzierung.darlehen[0]?.name).toBe("Bank");
    expect(a.finanzierung.darlehen[1]?.betragCent).toBe(10_000_000);
    expect(e.finanzierung.darlehen[0]?.betragCent).toBe(1); // Eingaben unverändert
  });

  it("legt ohne Darlehen eines mit Vorgaben an", () => {
    const e = leseEingaben({ kauf: { kaufpreisCent: 10_000_000 }, finanzierung: { eigenkapitalCent: 1_000_000 } });
    const a = passeDarlehen1An(e, NRW);
    expect(a.finanzierung.darlehen).toHaveLength(1);
    expect(a.finanzierung.darlehen[0]).toEqual(neuesDarlehen({ betragCent: rechneKosten(e, NRW).gesamtCent - 1_000_000 }));
  });

  it("nicht unter 0 bei Überdeckung", () => {
    const e = leseEingaben({
      kauf: { kaufpreisCent: 10_000_000 },
      finanzierung: { eigenkapitalCent: 50_000_000, darlehen: [{ betragCent: 3_000_000 }] },
    });
    expect(passeDarlehen1An(e, NRW).finanzierung.darlehen[0]?.betragCent).toBe(0);
  });
});
