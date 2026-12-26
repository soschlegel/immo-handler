// CO2-Angaben der Heizkostenabrechnung (Paket „co2angaben“): wann die Pflicht gilt, was fehlt, „trifft nicht zu“.

import { describe, expect, it } from "vitest";
import { CO2_AUSNAHMEN, co2AngabenFraglich, co2Fund, fehlendeCo2Angaben, type Co2PflichtEingabe } from "./pflichtangaben";

const tag = (s: string) => new Date(`${s}T00:00:00.000Z`);
const HEIZUNG = { id: "h", bezeichnung: "Heizkosten", kostenart: 4, umlagefaehig: true };
const OHNE = { co2KostenCent: null, co2AnteilVermieterProzent: null, co2AnteilVermieterCent: null };
const a = (o: Partial<Co2PflichtEingabe> = {}): Co2PflichtEingabe => ({ art: "NEBENKOSTEN", posten: [HEIZUNG], ...OHNE, co2AusnahmeGrund: null, co2AusnahmeText: null, ...o });
const AB = tag("2025-01-01");

describe("CO2-Angaben", () => {
  it("Hinweis mit Fundstelle und Kürzungsrecht; die App kürzt nicht", () => {
    const f = co2Fund(a(), AB)!;
    expect(f).toMatchObject({ stand: "offen", postenIds: ["h"], kurz: "CO2-Angaben fehlen: CO2-Kosten und Anteil des Vermieters", begruendung: null });
    expect(f.text).toContain("Es fehlen die CO2-Kosten und der Anteil des Vermieters.");
    expect(f.text).toContain("um 3 % kürzen (§ 7 Abs. 3 und 4, § 11 Abs. 2 CO2KostAufG). Die App kürzt nicht.");
  });

  it("nur für Zeiträume, die ab dem 01.01.2023 beginnen", () => {
    expect(co2Fund(a(), tag("2023-01-01"))).not.toBeNull();
    expect(co2Fund(a(), tag("2022-12-31"))).toBeNull();
    expect(co2Fund(a(), tag("2022-07-01"))).toBeNull();
  });

  it("nur Nebenkostenabrechnung mit umlagefähigen Kosten der Arten 4 bis 6, ohne Kostenart nach der Bezeichnung", () => {
    const mit = (o: object) => co2Fund(a({ posten: [{ ...HEIZUNG, ...o }] }), AB);
    for (const kostenart of [4, 5, 6]) expect(mit({ kostenart })).not.toBeNull();
    expect(mit({ kostenart: null })).not.toBeNull();
    expect(mit({ kostenart: null, bezeichnung: "Müllabfuhr" })).toBeNull();
    expect(mit({ kostenart: 2 })).toBeNull();
    expect(mit({ umlagefaehig: false })).toBeNull();
    expect(co2AngabenFraglich(a({ art: "HAUSGELD" }))).toBe(false);
  });

  it("was fehlt: Kosten, Anteil (auch aus Prozent), 0 € brauchen keinen Anteil", () => {
    expect(fehlendeCo2Angaben(OHNE)).toEqual(["CO2-Kosten", "Anteil des Vermieters"]);
    expect(fehlendeCo2Angaben({ ...OHNE, co2KostenCent: 6000 })).toEqual(["Anteil des Vermieters"]);
    expect(fehlendeCo2Angaben({ ...OHNE, co2AnteilVermieterCent: 3000 })).toEqual(["CO2-Kosten"]);
    expect(fehlendeCo2Angaben({ ...OHNE, co2KostenCent: 6000, co2AnteilVermieterProzent: "0" })).toEqual([]);
    expect(fehlendeCo2Angaben({ ...OHNE, co2KostenCent: 6000, co2AnteilVermieterCent: 0 })).toEqual([]);
    expect(fehlendeCo2Angaben({ ...OHNE, co2KostenCent: 0 })).toEqual([]);
    expect(co2Fund(a({ co2KostenCent: 6000 }), AB)!.text).toMatch(/Es fehlt der Anteil des Vermieters\. Eingetragen sind CO2-Kosten von 60,00\s€\./);
  });

  it("trifft nicht zu: Grund mit Fundstelle und eigener Text; unbekannter Grund zählt nicht", () => {
    expect(co2Fund(a({ co2AusnahmeGrund: "KEIN_CO2_BRENNSTOFF", co2AusnahmeText: "Wärmepumpe seit 2021" }), AB)).toMatchObject({
      stand: "trifft_nicht_zu",
      begruendung: "Heizung ganz ohne Brennstoff mit CO2-Kosten, z. B. Wärmepumpe oder Holzpellets (§ 2 Abs. 1 CO2KostAufG) – Wärmepumpe seit 2021",
    });
    expect(co2Fund(a({ co2AusnahmeGrund: "ANDERER", co2AusnahmeText: "eigener Grund" }), AB)!.begruendung).toBe("eigener Grund");
    expect(co2Fund(a({ co2AusnahmeGrund: "X" }), AB)!.stand).toBe("offen");
    expect(new Set(CO2_AUSNAHMEN.map((x) => x.id)).size).toBe(CO2_AUSNAHMEN.length);
  });
});
