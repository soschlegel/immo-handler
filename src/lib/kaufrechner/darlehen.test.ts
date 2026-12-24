import { describe, expect, it } from "vitest";
import { type DarlehenEingabe, finanzierungEingabeSchema, neuesDarlehen } from "./eingaben";
import { rechneDarlehen, rechneFinanzierung, restschuldNach } from "./darlehen";
import { MAX_MONATE } from "./rechnen";

const BEGINN = "2026-12";

/**
 * Unabhängige Kontrollrechnung (bewusst einfach, ohne „nie“-Erkennung): Monatszins mit Math.round (für positive
 * Werte gleich der kaufmännischen Rundung), Zahlung = min(Rate, Rest + Zins), Sondertilgung im Monat 12, 24, …
 * während der Zinsbindung.
 */
function kontrolle(d: DarlehenEingabe, maxMonate = 1200) {
  const anschluss = d.anschlusszinsBp ?? d.sollzinsBp + 100;
  const rate =
    d.tilgungsart === "tilgung" ? Math.round((d.betragCent * (d.sollzinsBp + d.anfTilgungBp)) / 120_000) : d.rateCent;
  let rest = d.betragCent;
  let zinsen = 0;
  let restZb = -1;
  let monat = 0;
  while (rest > 0 && monat < maxMonate) {
    monat++;
    const zins = Math.round((rest * (monat <= d.zinsbindungJahre * 12 ? d.sollzinsBp : anschluss)) / 120_000);
    zinsen += zins;
    if (monat > d.tilgungsfreiMonate) rest -= Math.min(rate, rest + zins) - zins;
    if (monat % 12 === 0 && monat <= d.zinsbindungJahre * 12) rest -= Math.min(d.sondertilgungJahrCent, rest);
    if (monat === d.zinsbindungJahre * 12) restZb = rest;
  }
  return { monate: monat, rest, zinsen, restZb: restZb < 0 ? 0 : restZb };
}

describe("Annuitätendarlehen", () => {
  // 200 000 € zu 3,5 % Sollzins + 2 % anfänglicher Tilgung:
  // Rate = 20 000 000 × 550 / 120 000 = 91 666,67 → 91 667 Cent (916,67 €)
  // Zins Monat 1 = 20 000 000 × 350 / 120 000 = 58 333,33 → 58 333 Cent; Tilgung = 91 667 − 58 333 = 33 334 Cent
  const d = neuesDarlehen({ betragCent: 20_000_000, sollzinsBp: 350, anfTilgungBp: 200, zinsbindungJahre: 10 });
  const lauf = rechneDarlehen(d, 0, BEGINN);

  it("Rate und erster Monat", () => {
    expect(lauf.ergebnis.rateCent).toBe(91_667);
    expect(restschuldNach(lauf, 1)).toBe(20_000_000 - 33_334);
    expect(lauf.ergebnis.anlaufRateCent).toBe(0);
  });

  it("Laufzeit, Zinsen und Restschuld wie die Kontrollrechnung", () => {
    const k = kontrolle(d);
    expect(lauf.ergebnis.laufzeit.status).toBe("getilgt");
    expect(lauf.ergebnis.laufzeit.monate).toBe(k.monate);
    expect(lauf.ergebnis.zinsenGesamtCent).toBe(k.zinsen);
    expect(lauf.ergebnis.restschuldZinsbindungCent).toBe(k.restZb);
    expect(lauf.ergebnis.laufzeit.ende).toBe(
      `${2026 + Math.floor((11 + k.monate) / 12)}-${String(((11 + k.monate) % 12) + 1).padStart(2, "0")}`,
    );
  });

  it("Laufzeit passt zur geschlossenen Formel (± 1 Monat, Anschlusszins ignoriert ab Jahr 11)", () => {
    // gleiches Darlehen mit Anschlusszins = Sollzins: n = −ln(1 − i·K/R) / ln(1 + i), i = 3,5 %/12
    const ohneSprung = rechneDarlehen({ ...d, anschlusszinsBp: 350 }, 0, BEGINN);
    const i = 0.035 / 12;
    const n = -Math.log(1 - (i * 20_000_000) / 91_667) / Math.log(1 + i);
    expect(Math.abs((ohneSprung.ergebnis.laufzeit.monate ?? 0) - Math.ceil(n))).toBeLessThanOrEqual(1);
  });

  it("Jahreszeilen: Summe der Tilgungen = Betrag, Kalenderjahr des letzten Monats", () => {
    const jahre = lauf.ergebnis.jahre;
    expect(jahre[0]?.kalenderjahr).toBe(2027);
    expect(jahre.reduce((a, j) => a + j.tilgungCent + j.sondertilgungCent, 0)).toBe(20_000_000);
    expect(jahre.reduce((a, j) => a + j.zinsenCent, 0)).toBe(lauf.ergebnis.zinsenGesamtCent);
    expect(jahre[jahre.length - 1]?.restschuldCent).toBe(0);
    expect(jahre[9]?.restschuldCent).toBe(lauf.ergebnis.restschuldZinsbindungCent);
    expect(lauf.ergebnis.zinsbindungEnde).toBe("2036-12");
  });
});

describe("Sondertilgung, Anlaufzeit, Anschlusszins", () => {
  const basis = neuesDarlehen({ betragCent: 10_000_000, sollzinsBp: 300, anfTilgungBp: 200, zinsbindungJahre: 10 });

  it("Sondertilgung am Ende des Darlehensjahres (Monat 12), nur in der Zinsbindung", () => {
    const ohne = rechneDarlehen(basis, 0, BEGINN);
    const mit = rechneDarlehen({ ...basis, sondertilgungJahrCent: 500_000 }, 0, BEGINN);
    // Monat 1–12 gleich, dann 5 000 € weniger Restschuld
    expect(restschuldNach(mit, 11)).toBe(restschuldNach(ohne, 11));
    expect(restschuldNach(mit, 12)).toBe(restschuldNach(ohne, 12) - 500_000);
    expect(mit.ergebnis.jahre[0]?.sondertilgungCent).toBe(500_000);
    expect(mit.ergebnis.jahre[0]?.zinsenCent).toBe(ohne.ergebnis.jahre[0]?.zinsenCent);
    expect(mit.ergebnis.jahre[1]!.zinsenCent).toBeLessThan(ohne.ergebnis.jahre[1]!.zinsenCent);
    const k = kontrolle({ ...basis, sondertilgungJahrCent: 500_000 });
    expect(mit.ergebnis.laufzeit.monate).toBe(k.monate);
    expect(mit.ergebnis.restschuldZinsbindungCent).toBe(k.restZb);
    // nach der Zinsbindung keine Sondertilgung mehr
    expect(mit.ergebnis.jahre.slice(10).every((j) => j.sondertilgungCent === 0)).toBe(true);
  });

  it("tilgungsfreie Anlaufzeit: nur Zinsen", () => {
    const lauf = rechneDarlehen({ ...basis, tilgungsfreiMonate: 6 }, 0, BEGINN);
    // Anlaufrate = 10 000 000 × 300 / 120 000 = 25 000 Cent
    expect(lauf.ergebnis.anlaufRateCent).toBe(25_000);
    expect(restschuldNach(lauf, 6)).toBe(10_000_000);
    // Monat 7: Rate 41 667 (10 000 000 × 500 / 120 000), Zins 25 000 → Tilgung 16 667
    expect(restschuldNach(lauf, 7)).toBe(10_000_000 - 16_667);
    expect(lauf.ergebnis.jahre[0]?.zinsenCent).toBe(6 * 25_000 + kontrolleZinsen7bis12());
    expect(lauf.ergebnis.laufzeit.monate).toBe(kontrolle({ ...basis, tilgungsfreiMonate: 6 }).monate);

    function kontrolleZinsen7bis12() {
      let rest = 10_000_000;
      let summe = 0;
      for (let m = 7; m <= 12; m++) {
        const zins = Math.round((rest * 300) / 120_000);
        summe += zins;
        rest -= 41_667 - zins;
      }
      return summe;
    }
  });

  it("Anschlusszins nach der Zinsbindung (Monat 13 bei 1 Jahr Bindung)", () => {
    const d = { ...basis, zinsbindungJahre: 1, anschlusszinsBp: 500 };
    const lauf = rechneDarlehen(d, 0, BEGINN);
    const rest12 = restschuldNach(lauf, 12);
    const zins13 = Math.round((rest12 * 500) / 120_000);
    expect(restschuldNach(lauf, 13)).toBe(rest12 - (41_667 - zins13));
    expect(lauf.ergebnis.anschlusszinsBp).toBe(500);
    expect(lauf.ergebnis.zinsenGesamtCent).toBe(kontrolle(d).zinsen);
    // ohne Angabe: Sollzins + 1 Prozentpunkt
    expect(rechneDarlehen(basis, 0, BEGINN).ergebnis.anschlusszinsBp).toBe(400);
  });
});

describe("Sonderfälle", () => {
  it("0 % Zins: Rate = Betrag × Tilgung / 120 000, keine Zinsen", () => {
    // 12 000 € zu 0 % mit 10 % Tilgung: Rate 1 200 000 × 1 000 / 120 000 = 10 000 → genau 120 Monate
    const lauf = rechneDarlehen(
      neuesDarlehen({ betragCent: 1_200_000, sollzinsBp: 0, anfTilgungBp: 1_000, anschlusszinsBp: 0 }),
      0,
      BEGINN,
    );
    expect(lauf.ergebnis.rateCent).toBe(10_000);
    expect(lauf.ergebnis.laufzeit).toEqual({ status: "getilgt", monate: 120, ende: "2036-12" });
    expect(lauf.ergebnis.zinsenGesamtCent).toBe(0);
  });

  it("0 % Zins und 0 % Tilgung → nie", () => {
    const lauf = rechneDarlehen(neuesDarlehen({ betragCent: 1_000_000, sollzinsBp: 0, anfTilgungBp: 0 }), 0, BEGINN);
    expect(lauf.ergebnis.laufzeit.status).toBe("nie");
  });

  it("Rate kleiner als Zins → nie, schnell und mit endlicher Tabelle", () => {
    const start = process.cpuUsage(); // Rechenzeit statt Uhrzeit: Andere Tests laufen gleichzeitig
    const lauf = rechneDarlehen(
      neuesDarlehen({ betragCent: 1_000_000, sollzinsBp: 500, tilgungsart: "rate", rateCent: 100, zinsbindungJahre: 10 }),
      0,
      BEGINN,
    );
    expect(process.cpuUsage(start).user / 1000).toBeLessThan(50);
    expect(lauf.ergebnis.laufzeit).toEqual({ status: "nie", monate: null, ende: null });
    expect(lauf.ergebnis.jahre.length).toBeLessThanOrEqual(40); // Zinsbindung 10 + 30 Jahre
    // ungedeckter Zins erhöht die Restschuld
    expect(restschuldNach(lauf, 12)).toBeGreaterThan(1_000_000);
  });

  it("Rate genau gleich Zins → nie (Anschlusszins höher)", () => {
    // anfängliche Tilgung 0: Rate = Zins = 1 000 000 × 400 / 120 000 = 3 333,33 → 3 333 Cent
    const lauf = rechneDarlehen(neuesDarlehen({ betragCent: 1_000_000, sollzinsBp: 400, anfTilgungBp: 0 }), 0, BEGINN);
    expect(lauf.ergebnis.rateCent).toBe(3_333);
    expect(lauf.ergebnis.laufzeit.status).toBe("nie");
    expect(restschuldNach(lauf, 120)).toBe(1_000_000);
  });

  it("Rate gleich Zins, aber niedrigerer Anschlusszins → nach der Zinsbindung getilgt", () => {
    const d = neuesDarlehen({ betragCent: 1_000_000, sollzinsBp: 400, anfTilgungBp: 0, zinsbindungJahre: 2, anschlusszinsBp: 200 });
    const lauf = rechneDarlehen(d, 0, BEGINN);
    expect(lauf.ergebnis.laufzeit.status).toBe("getilgt");
    expect(lauf.ergebnis.restschuldZinsbindungCent).toBe(1_000_000);
    expect(lauf.ergebnis.laufzeit.monate).toBe(kontrolle(d).monate);
  });

  it("Rate gleich Zins mit Sondertilgung → getilgt über die Sondertilgung", () => {
    const d = neuesDarlehen({
      betragCent: 1_000_000,
      sollzinsBp: 400,
      anfTilgungBp: 0,
      zinsbindungJahre: 10,
      sondertilgungJahrCent: 200_000,
    });
    const lauf = rechneDarlehen(d, 0, BEGINN);
    expect(lauf.ergebnis.laufzeit.status).toBe("getilgt");
    expect(lauf.ergebnis.laufzeit.monate).toBe(kontrolle(d).monate);
  });

  it("sehr lange Laufzeit → zu-lang nach MAX_MONATE, Tabelle gedeckelt", () => {
    // 10 000 € zu 0 % mit 0,01 % Tilgung: Rate 8 Cent → 125 000 Monate
    const lauf = rechneDarlehen(
      neuesDarlehen({ betragCent: 1_000_000, sollzinsBp: 0, anfTilgungBp: 1, anschlusszinsBp: 0 }),
      0,
      BEGINN,
    );
    expect(lauf.ergebnis.rateCent).toBe(8);
    expect(lauf.ergebnis.laufzeit.status).toBe("zu-lang");
    expect(restschuldNach(lauf, MAX_MONATE)).toBe(1_000_000 - 8 * MAX_MONATE);
    expect(lauf.ergebnis.jahre.length).toBe(40);
  });

  it("Betrag 0 → getilgt nach 0 Monaten, keine Jahre", () => {
    const lauf = rechneDarlehen(neuesDarlehen({ betragCent: 0, tilgungsart: "rate", rateCent: 50_000 }), 0, BEGINN);
    expect(lauf.ergebnis.laufzeit).toEqual({ status: "getilgt", monate: 0, ende: BEGINN });
    expect(lauf.ergebnis.jahre).toEqual([]);
    expect(lauf.ergebnis.rateCent).toBe(0);
  });
});

describe("Finanzierung gesamt", () => {
  it("summiert je Planjahr, längste Laufzeit, „nie“ gewinnt", () => {
    const a = neuesDarlehen({ name: "A", betragCent: 10_000_000, sollzinsBp: 300, anfTilgungBp: 300 });
    const b = neuesDarlehen({ name: "B", betragCent: 5_000_000, sollzinsBp: 200, anfTilgungBp: 1_000 });
    const f = rechneFinanzierung(finanzierungEingabeSchema.parse({ darlehen: [a, b] }), BEGINN).finanzierung;
    const [ea, eb] = f.darlehen;
    expect(f.laufzeit.monate).toBe(Math.max(ea!.laufzeit.monate!, eb!.laufzeit.monate!));
    expect(f.jahre[0]?.zinsenCent).toBe(ea!.jahre[0]!.zinsenCent + eb!.jahre[0]!.zinsenCent);
    expect(f.zinsenJahr1Cent).toBe(f.jahre[0]?.zinsenCent);
    expect(f.rateGesamtCent).toBe(ea!.rateCent + eb!.rateCent);
    expect(f.rateJahr1MonatCent).toBe(Math.round((f.zinsenJahr1Cent + f.tilgungJahr1Cent) / 12));
    expect(f.jahre.length).toBe(ea!.jahre.length);
    expect(f.jahre[f.jahre.length - 1]?.restschuldCent).toBe(0);

    const nie = neuesDarlehen({ name: "C", betragCent: 1_000_000, sollzinsBp: 400, anfTilgungBp: 0 });
    const g = rechneFinanzierung(finanzierungEingabeSchema.parse({ darlehen: [a, nie] }), BEGINN).finanzierung;
    expect(g.laufzeit.status).toBe("nie");
    expect(g.laufzeit.monate).toBeNull();
  });

  it("ohne Darlehen: getilgt nach 0 Monaten", () => {
    const f = rechneFinanzierung(finanzierungEingabeSchema.parse({}), BEGINN).finanzierung;
    expect(f.laufzeit).toEqual({ status: "getilgt", monate: 0, ende: BEGINN });
    expect(f.jahre).toEqual([]);
    expect(f.rateJahr1MonatCent).toBe(0);
  });
});
