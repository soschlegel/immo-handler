import { describe, expect, it } from "vitest";
import { BUCHUNGS_KATEGORIEN, kategoriePasstZuArt } from "@/lib/finanzen";
import { afaImJahr, afaMonate, afaText } from "./abschreibung";
import { gliedere } from "./gliederung";
import { ruecklageFuer, type HausgeldAngabe } from "./ruecklage";
import { RUBRIK_SEITE, RUBRIKEN, rubrikVon, vorzeichenInRubrik } from "./rubriken";
import { letztesJahr, offenNach, verteilungImJahr } from "./verteilung";
import { zusatzZeilen } from "./zusatz";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Abschreibung (§ 7 Abs. 4, Abs. 1 Satz 4 EStG)", () => {
  const reihe = { id: "r", bezeichnung: "Kauf", bemessungCent: 30_000_000, satzBp: 200, beginn: tag("2024-04-15"), ende: null };

  it("Beispiel aus dem Dateikopf: erstes Jahr monatsgenau ab dem Monat des Beginns, danach voll", () => {
    expect(afaImJahr(reihe, 2023)).toBeNull();
    expect(afaImJahr(reihe, 2024)).toMatchObject({ cent: 450_000, monate: 9, vorjahreCent: 0 });
    expect(afaImJahr(reihe, 2025)).toMatchObject({ cent: 600_000, monate: 12, vorjahreCent: 450_000 });
    expect(afaText(reihe, afaImJahr(reihe, 2024)!)).toBe("300.000,00\u00a0€ × 2\u00a0% × 9/12 Monate = 4.500,00\u00a0€");
  });

  it("letztes Jahr bis einschließlich zum Monat des Endes, danach nichts", () => {
    const r = { ...reihe, ende: tag("2026-03-31") };
    expect(afaMonate(r, 2026)).toBe(3);
    expect(afaImJahr(r, 2026)?.cent).toBe(150_000);
    expect(afaImJahr(r, 2027)).toBeNull();
  });

  it("nie über die Bemessungsgrundlage hinaus (Restwert)", () => {
    const r = { id: "k", bezeichnung: "klein", bemessungCent: 100_000, satzBp: 5_000, beginn: tag("2024-01-01"), ende: null };
    expect(afaImJahr(r, 2024)?.cent).toBe(50_000);
    expect(afaImJahr(r, 2025)?.cent).toBe(50_000);
    expect(afaImJahr(r, 2026)).toBeNull();
    const krumm = { ...r, bemessungCent: 100_001, beginn: tag("2024-07-01") };
    expect([2024, 2025, 2026].map((j) => afaImJahr(krumm, j)?.cent ?? 0)).toEqual([25_000, 50_001, 25_000]);
    expect(afaImJahr(krumm, 2026)).toMatchObject({ begrenzt: true, restwertCent: 25_000 });
  });
});

describe("Verteilung (§ 82b EStDV)", () => {
  const v = { betragCent: 100_000, zahlJahr: 2025, jahre: 3, restAnsetzenJahr: null };
  it("gleiche Teile, Restcent im letzten Jahr, Jahr der Zahlung ist das erste", () => {
    expect([2024, 2025, 2026, 2027, 2028].map((j) => verteilungImJahr(v, j)?.cent ?? 0)).toEqual([0, 33_333, 33_333, 33_334, 0]);
    expect(letztesJahr(v)).toBe(2027);
    expect(offenNach(v, 2025)).toBe(66_667);
    expect(offenNach(v, 2027)).toBe(0);
  });
  it("Rest ansetzen im Jahr: ganzer offener Betrag, danach nichts", () => {
    const r = { ...v, restAnsetzenJahr: 2026 };
    expect([2025, 2026, 2027].map((j) => verteilungImJahr(r, j)?.cent ?? 0)).toEqual([33_333, 66_667, 0]);
    expect(verteilungImJahr(r, 2026)?.rest).toBe(true);
  });
  it("Summe aller Teile ist der Betrag (2 bis 5 Jahre)", () => {
    for (const jahre of [2, 3, 4, 5]) {
      const w = { betragCent: 123_457, zahlJahr: 2025, jahre, restAnsetzenJahr: null };
      let summe = 0;
      for (let j = 2025; j < 2025 + jahre; j++) summe += verteilungImJahr(w, j)!.cent;
      expect(summe).toBe(123_457);
    }
  });
});

describe("Erhaltungsrücklage (BFH IX R 19/24)", () => {
  const angabe = (x: Partial<HausgeldAngabe>): HausgeldAngabe => ({ wohnungId: "w", abrechnungId: "a", zufuehrungCent: null, entnahmeCent: null, planId: null, planCent: null, ...x });
  it("Abrechnung gilt vor dem Wirtschaftsplan; ohne beides „unbekannt“, nicht 0", () => {
    expect(ruecklageFuer(372_000, angabe({ zufuehrungCent: 78_000, planCent: 70_000 }))).toMatchObject({ quelle: "abrechnung", abzugCent: 78_000 });
    expect(ruecklageFuer(372_000, angabe({ planCent: 70_000 }))).toMatchObject({ quelle: "plan", abzugCent: 70_000 });
    expect(ruecklageFuer(372_000, undefined)).toMatchObject({ quelle: "unbekannt", abzugCent: 0 });
    expect(ruecklageFuer(0, angabe({ zufuehrungCent: 78_000, entnahmeCent: 115_000 }))).toMatchObject({ quelle: "ohne", abzugCent: 0, entnahmeCent: 115_000 });
    expect(ruecklageFuer(50_000, angabe({ zufuehrungCent: 78_000 })).hoeherAlsHausgeld).toBe(true);
  });
});

describe("Rubriken (Anlage V, ohne Zeilennummern)", () => {
  it("jede erlaubte Kategorie und Art hat genau eine Rubrik", () => {
    for (const k of BUCHUNGS_KATEGORIEN) {
      for (const art of ["EINNAHME", "AUSGABE"] as const) {
        if (kategoriePasstZuArt(k, art)) expect(RUBRIK_SEITE[rubrikVon(k, art)]).toBeDefined();
      }
    }
    expect(rubrikVon("HAUSGELD", "AUSGABE")).toBe("LAUFENDE_KOSTEN");
    expect(rubrikVon("SONSTIGE", "EINNAHME")).toBe("SONSTIGE_EINNAHMEN");
    expect(vorzeichenInRubrik("UMLAGEN", "AUSGABE")).toBe(-1);
    expect(vorzeichenInRubrik("LAUFENDE_KOSTEN", "EINNAHME")).toBe(-1);
  });

  it("Beispiel aus dem Dateikopf der Gliederung", () => {
    const b = (id: string, art: "EINNAHME" | "AUSGABE", kategorie: "MIETE" | "NEBENKOSTEN_VORAUSZAHLUNG" | "NEBENKOSTEN_ABRECHNUNG" | "HAUSGELD", cent: number) => ({
      id,
      art,
      kategorie,
      betragCent: cent,
      datum: tag("2026-03-01"),
      beschreibung: null,
      beleg: null,
    });
    const zusatz = zusatzZeilen({
      jahr: 2026,
      abschreibungen: [{ id: "r", bezeichnung: "Kauf", bemessungCent: 30_000_000, satzBp: 200, beginn: tag("2026-04-01"), ende: null, wohnungId: "w", wohnobjektId: null }],
      hausgeld: [{ wohnungId: "w", abrechnungId: "a", zufuehrungCent: 78_000, entnahmeCent: null, planId: null, planCent: null }],
      hausgeldVoll: new Map([["w", 372_000]]),
      fruehereVerteilt: [],
      anteilig: (cent) => ({ cent, text: null }),
    }).zeilen;
    const g = gliedere(
      [b("m", "EINNAHME", "MIETE", 960_000), b("v", "EINNAHME", "NEBENKOSTEN_VORAUSZAHLUNG", 156_000), b("e", "AUSGABE", "NEBENKOSTEN_ABRECHNUNG", 12_000), b("h", "AUSGABE", "HAUSGELD", 372_000)],
      0,
      zusatz,
    );
    const r = Object.fromEntries(g.rubriken.map((x) => [x.rubrik, x.cent]));
    expect(r).toMatchObject({ MIETEINNAHMEN: 960_000, UMLAGEN: 144_000, AFA: 450_000, LAUFENDE_KOSTEN: 294_000, SCHULDZINSEN: 0 });
    expect(g).toMatchObject({ einnahmenCent: 1_104_000, werbungskostenCent: 744_000, ueberschussCent: 360_000 });
    expect(g.rubriken).toHaveLength(RUBRIKEN.length);
  });
});
