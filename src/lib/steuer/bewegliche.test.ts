import { describe, expect, it } from "vitest";
import { afaImJahr, afaText, satzText, type Abschreibungsreihe } from "./abschreibung";
import { NUTZUNGSDAUERN, restwertNachAbgang, sofortabzugMoeglich } from "./bewegliche";
import { pruefPunkte, type PruefEingabe } from "./pruefen";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const gut = (o: Partial<Abschreibungsreihe> = {}): Abschreibungsreihe => ({
  id: "r",
  bezeichnung: "Einbauküche",
  art: "BEWEGLICH",
  bemessungCent: 200_000,
  satzBp: 1000,
  nutzungsdauerJahre: 10,
  beginn: tag("2023-10-15"),
  ende: null,
  ...o,
});
const betraege = (r: Abschreibungsreihe, von: number, bis: number) => Array.from({ length: bis - von + 1 }, (_, i) => afaImJahr(r, von + i)?.cent ?? 0);
const summe = (l: number[]) => l.reduce((s, x) => s + x, 0);

describe("Bewegliche Wirtschaftsgüter (Regel 1)", () => {
  it("2.000 € über 10 Jahre ab Oktober 2023: 50 €, neunmal 200 €, 150 €", () => {
    const r = gut();
    expect(betraege(r, 2022, 2034)).toEqual([0, 5_000, ...Array(9).fill(20_000), 15_000, 0]);
    expect(afaImJahr(r, 2023)).toMatchObject({ monate: 3, vorjahreCent: 0 });
    expect(afaImJahr(r, 2033)).toMatchObject({ monate: 9, letztes: true, vorjahreCent: 185_000 });
    expect(afaImJahr(r, 2022)).toBeNull();
    expect(afaImJahr(r, 2034)).toBeNull();
    expect(afaText(r, afaImJahr(r, 2023)!)).toBe("2.000,00\u00a0€ / 10 Jahre × 3/12 Monate = 50,00\u00a0€");
    expect(afaText(r, afaImJahr(r, 2024)!)).toBe("2.000,00\u00a0€ / 10 Jahre = 200,00\u00a0€");
    expect(afaText(r, afaImJahr(r, 2033)!)).toBe("2.000,00\u00a0€ / 10 Jahre × 9/12 Monate = 150,00\u00a0€ (letztes Jahr: der Rest)");
  });
  it("Rundung: 1.000 € über 3 Jahre ab Januar ergibt genau den Kaufpreis", () => {
    expect(betraege(gut({ bemessungCent: 100_000, nutzungsdauerJahre: 3, beginn: tag("2024-01-01") }), 2024, 2027)).toEqual([33_333, 33_333, 33_334, 0]);
  });
  it("Anschaffung im Dezember: ein Monat, das letzte Jahr elf", () => {
    expect(betraege(gut({ bemessungCent: 120_000, nutzungsdauerJahre: 5, beginn: tag("2024-12-31") }), 2024, 2030)).toEqual([2_000, 24_000, 24_000, 24_000, 24_000, 22_000, 0]);
  });
  it("Ein Jahr Nutzungsdauer; Schaltjahr und Tag im Monat spielen keine Rolle", () => {
    expect(betraege(gut({ nutzungsdauerJahre: 1, beginn: tag("2024-01-31") }), 2024, 2025)).toEqual([200_000, 0]);
    expect(betraege(gut({ beginn: tag("2024-02-29") }), 2024, 2034)).toEqual(betraege(gut({ beginn: tag("2024-02-01") }), 2024, 2034));
  });
  it("Summe = Anschaffungskosten für viele krumme Beträge, Dauern und Monate", () => {
    for (const cent of [1, 7, 99_999, 123_457, 80_001]) {
      for (const jahre of [1, 3, 7, 13, 50]) {
        for (const monat of ["01", "06", "12"]) {
          const l = betraege(gut({ bemessungCent: cent, nutzungsdauerJahre: jahre, beginn: tag(`2020-${monat}-10`) }), 2020, 2071);
          expect(summe(l)).toBe(cent);
          expect(Math.min(...l)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
  it("ohne Nutzungsdauer ein sichtbarer Fehler statt 0", () => {
    expect(() => afaImJahr(gut({ nutzungsdauerJahre: null }), 2024)).toThrow("ohne Nutzungsdauer");
  });
  it("Grundlage als Text: Jahre bzw. Satz", () => {
    expect(satzText(gut())).toBe("10 Jahre");
    expect(satzText(gut({ nutzungsdauerJahre: 1 }))).toBe("1 Jahr");
    expect(satzText(gut({ art: "GEBAEUDE", satzBp: 200, nutzungsdauerJahre: null }))).toBe("2\u00a0%");
  });
});

describe("Abgang (Regel 2)", () => {
  const r = gut({ ende: tag("2026-06-30") });
  it("beendet die Reihe mit dem Monat des Abgangs; Restwert 1.450 €", () => {
    expect(betraege(r, 2023, 2027)).toEqual([5_000, 20_000, 20_000, 10_000, 0]);
    expect(restwertNachAbgang(r)).toBe(145_000);
  });
  it("ohne Abgang null, nach voller Abschreibung 0, Gebäude nie", () => {
    expect(restwertNachAbgang(gut())).toBeNull();
    expect(restwertNachAbgang(gut({ ende: tag("2035-01-01") }))).toBe(0);
    expect(restwertNachAbgang(gut({ art: "GEBAEUDE", ende: tag("2026-06-30") }))).toBeNull();
  });

  const basis: PruefEingabe = {
    jahr: 2026,
    wohnungen: [{ id: "w", titel: "Haus · WE 1", wohnobjektId: "o", vermietetImJahr: true, selbstnutzungen: [], mietvergleich: null }],
    objekte: [],
    abschreibungen: [{ ...r, wohnungId: "w", wohnobjektId: null }],
    ruecklage: new Map(),
    instandhaltung: [{ wohnungId: "w", wohnobjektId: null, betragCent: 900_000, datum: tag("2026-01-10") }],
    verteilt: [{ id: "b", version: 1, wohnungId: "w", wohnobjektId: null, betragCent: 900_000, datum: tag("2026-01-10"), verteilungJahre: 3, restAnsetzenJahr: null, beschreibung: null, beleg: null }],
    tilgung: [],
  };
  it("„Bitte prüfen“ nennt den Restwert nur im Jahr des Abgangs; eine Küche ersetzt keine Gebäude-Abschreibung", () => {
    const p = pruefPunkte(basis);
    // kein „anschaffungsnah“ und kein „verteilungsrest“ durch das bewegliche Gut
    expect(p.map((x) => x.art)).toEqual(["afaFehlt", "abgangRestwert"]);
    expect(p[1].text).toContain("1.450,00\u00a0€");
    expect(pruefPunkte({ ...basis, jahr: 2025 }).map((x) => x.art)).toEqual(["afaFehlt"]);
  });
});

describe("Hinweise im Formular (Regel 3)", () => {
  it("Sofortabzug: 800 € netto „nicht übersteigen“ = 952,00 € brutto", () => {
    expect(sofortabzugMoeglich(95_200, 2024)).toBe(true);
    expect(sofortabzugMoeglich(95_201, 2024)).toBe(false);
    expect(sofortabzugMoeglich(95_200, null)).toBe(true);
    expect(sofortabzugMoeglich(50_000, 2017)).toBe(false);
    expect(sofortabzugMoeglich(null, 2024)).toBe(false);
    expect(sofortabzugMoeglich(0, 2024)).toBe(false);
  });
  it("Möbel: zuerst 10 Jahre (Gastgewerbe), danach 13 Jahre (Büromöbel), beide mit Quelle", () => {
    const m = NUTZUNGSDAUERN.filter((n) => n.text.startsWith("Möbel"));
    expect(m.map((n) => n.jahre)).toEqual([10, 13]);
    expect(m[0].quelle).toMatch(/Gastgewerbe.*Möbel, übrige/);
    expect(m[1].quelle).toMatch(/Büromöbel/);
  });
  it("jeder Vorschlag hat eine Quelle und eine erlaubte Dauer", () => {
    for (const n of NUTZUNGSDAUERN) {
      expect(n.jahre).toBeGreaterThan(0);
      expect(n.quelle.length).toBeGreaterThan(10);
    }
  });
});
