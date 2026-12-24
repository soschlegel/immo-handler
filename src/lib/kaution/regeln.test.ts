import { describe, expect, it } from "vitest";
import { hoechstbetrag, kautionRueckstand, kautionsStand, kautionStatus, nochAbzurechnen, ratenplan, schwelleSicherheit, verjaehrungNachRueckgabe, type Bewegung } from "./regeln";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("Kaution: Stand (Regel 1)", () => {
  it("rechnet eingezahlt, Zinsen, Einbehalte, Rückzahlung, Guthaben und offen", () => {
    const b: Bewegung[] = [
      { datum: tag("2026-03-01"), art: "EINZAHLUNG", betragCent: 60000 },
      { datum: tag("2026-04-07"), art: "EINZAHLUNG", betragCent: 60000 },
      { datum: tag("2026-12-31"), art: "ZINSEN", betragCent: 310 },
    ];
    expect(kautionsStand(180000, b)).toEqual({
      vereinbartCent: 180000,
      eingezahltCent: 120000,
      zinsenCent: 310,
      einbehaltenCent: 0,
      vorlaeufigCent: 0,
      zurueckgezahltCent: 0,
      guthabenCent: 120310,
      offenCent: 60000,
    });
    const s = kautionsStand(180000, [
      ...b,
      { datum: tag("2027-01-10"), art: "EINBEHALT", betragCent: 20000, grund: "NEBENKOSTEN" },
      { datum: tag("2027-01-10"), art: "EINBEHALT", betragCent: 10000, grund: "NK_AUSSTEHEND" },
      { datum: tag("2027-01-15"), art: "RUECKZAHLUNG", betragCent: 90310 },
    ]);
    expect(s).toMatchObject({ einbehaltenCent: 30000, vorlaeufigCent: 10000, zurueckgezahltCent: 90310, guthabenCent: 0 });
    const lage = { abgerechnetAm: null, erledigtAm: null, ende: tag("2026-12-31") };
    const am = tag("2027-02-01");
    // vorläufiger Einbehalt 100 € ist noch nicht verrechnet → offen bzw. abgerechnet
    expect(kautionStatus(lage, s, am)).toBe("offen");
    expect(kautionStatus({ ...lage, abgerechnetAm: tag("2027-01-10") }, s, am)).toBe("abgerechnet");
    expect(kautionStatus({ ...lage, abgerechnetAm: tag("2027-01-10") }, { ...s, vorlaeufigCent: 0 }, am)).toBe("zurueckgezahlt");
  });

  it("ohne vereinbarten Betrag ist nichts offen", () => {
    expect(kautionsStand(null, []).offenCent).toBe(0);
  });
});

describe("Kaution: Teilzahlungen (Regeln 2, 3, 5)", () => {
  it("drei gleiche Raten, Restcent auf der ersten, Fälligkeit nach dem Mietkonto", () => {
    const r = ratenplan(100000, tag("2026-03-01"));
    expect(r.map((x) => x.betragCent)).toEqual([33334, 33333, 33333]);
    // April 2026: Karfreitag 03.04., Ostermontag 06.04. → dritter Werktag 07.04.; Mai: 1. Mai Feiertag → 06.05.
    expect(r.map((x) => iso(x.faelligAm))).toEqual(["2026-03-01", "2026-04-07", "2026-05-06"]);
    expect(ratenplan(null, tag("2026-03-01"))).toEqual([]);
    // Jahreswechsel
    expect(ratenplan(90000, tag("2026-11-15")).map((x) => iso(x.faelligAm))).toEqual(["2026-11-15", "2026-12-03", "2027-01-06"]);
  });

  it("nicht vollständig eingegangen erst nach der Schonfrist; Einzahlungen decken die Raten der Reihe nach", () => {
    const r = ratenplan(100000, tag("2026-03-01"));
    const p = (stichtag: string) => ({ stichtag: tag(stichtag), schonfristTage: 7 });
    expect(kautionRueckstand(r, 66667, p("2026-05-13"))).toBeNull();
    expect(kautionRueckstand(r, 66667, p("2026-05-14"))).toEqual({ offenCent: 33333, seit: tag("2026-05-06"), faelligeRaten: 3 });
    expect(kautionRueckstand(r, 100000, p("2026-06-01"))).toBeNull();
    expect(kautionRueckstand(r, 0, p("2026-03-09"))).toEqual({ offenCent: 33334, seit: tag("2026-03-01"), faelligeRaten: 1 });
    expect(kautionRueckstand(r, 20000, p("2026-04-20"))).toEqual({ offenCent: 46667, seit: tag("2026-03-01"), faelligeRaten: 2 });
  });

  it("Schwelle § 569 Abs. 2a: rückständig mindestens zwei Kaltmieten", () => {
    const r = ratenplan(180000, tag("2026-03-01"));
    const rueck = kautionRueckstand(r, 0, { stichtag: tag("2026-04-20"), schonfristTage: 7 });
    expect(rueck?.offenCent).toBe(120000);
    expect(schwelleSicherheit(rueck, 60000)).toBe(true);
    expect(schwelleSicherheit(rueck, 60001)).toBe(false);
    expect(schwelleSicherheit(null, 60000)).toBe(false);
  });
});

describe("Kaution: Höchstbetrag und Frist (Regel 4, § 548)", () => {
  it("Hinweis über drei Kaltmieten der ersten Stufe", () => {
    expect(hoechstbetrag(190000, 60000)).toEqual({ grenzeCent: 180000, ueberschritten: true });
    expect(hoechstbetrag(180000, 60000).ueberschritten).toBe(false);
    expect(hoechstbetrag(null, 60000).ueberschritten).toBe(false);
  });

  it("sechs Monate nach der Rückgabe, am Monatsende ohne gleichen Tag", () => {
    expect(iso(verjaehrungNachRueckgabe(tag("2026-06-30")))).toBe("2026-12-30");
    expect(iso(verjaehrungNachRueckgabe(tag("2026-08-31")))).toBe("2027-02-28");
  });
});

describe("Kaution: Status ohne Schreiben (Regeln 6 und 7, Paket „kaution2“)", () => {
  const ein = (betragCent: number): Bewegung => ({ datum: tag("2024-04-01"), art: "EINZAHLUNG", betragCent });
  const rueck = (betragCent: number): Bewegung => ({ datum: tag("2026-04-20"), art: "RUECKZAHLUNG", betragCent });
  const schaden = (betragCent: number): Bewegung => ({ datum: tag("2026-04-20"), art: "EINBEHALT", betragCent, grund: "SCHADEN" });
  const heute = tag("2026-12-24");
  const lage = (ende: string | null, erledigtAm: string | null = null) => ({ abgerechnetAm: null, erledigtAm: erledigtAm ? tag(erledigtAm) : null, ende: ende ? tag(ende) : null });
  const pruefe = (l: ReturnType<typeof lage>, b: Bewegung[], vereinbart: number | null = 180000) => {
    const s = kautionsStand(vereinbart, b);
    return [kautionStatus(l, s, heute), nochAbzurechnen(l, s, heute)];
  };

  it("beendet und Guthaben 0 nach Rückzahlung bzw. verrechnetem Einbehalt → zurückgezahlt, kein Hinweis", () => {
    expect(pruefe(lage("2026-03-31"), [ein(180000), rueck(180000)])).toEqual(["zurueckgezahlt", false]);
    expect(pruefe(lage("2026-03-31"), [ein(180000), schaden(30000), rueck(150000)])).toEqual(["zurueckgezahlt", false]);
    expect(pruefe(lage("2026-03-31"), [ein(180000), schaden(180000)])).toEqual(["zurueckgezahlt", false]);
    // letzter Tag der Mietzeit zählt als beendet, der Tag davor nicht
    expect(pruefe(lage("2026-12-24"), [ein(180000), rueck(180000)])).toEqual(["zurueckgezahlt", false]);
    expect(pruefe(lage("2026-12-25"), [ein(180000), rueck(180000)])).toEqual(["offen", false]);
  });

  it("laufendes Mietverhältnis mit Guthaben 0, Rest 100 €, keine Bewegungen → offen", () => {
    expect(pruefe(lage(null), [ein(180000), rueck(180000)])).toEqual(["offen", false]);
    expect(pruefe(lage("2026-03-31"), [ein(180000), schaden(30000), rueck(140000)])).toEqual(["offen", true]);
    expect(pruefe(lage("2026-03-31"), [])).toEqual(["offen", true]);
    expect(pruefe(lage("2026-03-31"), [], null)).toEqual(["offen", false]);
  });

  it("als erledigt markiert: gilt nur nach dem Mietende, auch mit Restguthaben; zurückgezahlt geht vor", () => {
    expect(pruefe(lage("2026-03-31", "2026-04-20"), [])).toEqual(["erledigt", false]);
    expect(pruefe(lage("2026-03-31", "2026-04-20"), [ein(180000), rueck(170000)])).toEqual(["erledigt", false]);
    expect(pruefe(lage(null, "2026-04-20"), [])).toEqual(["offen", false]);
    expect(pruefe(lage("2026-03-31", "2026-04-20"), [ein(180000), rueck(180000)])).toEqual(["zurueckgezahlt", false]);
  });
});
