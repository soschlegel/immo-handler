import { describe, expect, it } from "vitest";
import { formatiereDatum } from "./datum";
import { kuendigungsTermin, plusMonate, terminFehler, vertragsStand, type VertragsEntscheidungen, type VertragsLaufzeit } from "./vertraege";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
/** ohne Angabe: keine Entscheidung (Vorgabe) */
const stand = (v: VertragsLaufzeit & Partial<VertragsEntscheidungen>, heute: Date) => vertragsStand({ sollWeiterlaufen: false, nichtKuendigenTermin: null, ...v }, heute);
const f = (x: Date | null) => (x ? formatiereDatum(x) : null);

describe("plusMonate", () => {
  it("gleicher Tag, gekürzt auf kürzere Monate", () => {
    expect(f(plusMonate(d("2026-01-15"), 1))).toBe("15.02.2026");
    expect(f(plusMonate(d("2026-01-30"), 1))).toBe("28.02.2026");
    expect(f(plusMonate(d("2028-01-30"), 1))).toBe("29.02.2028");
    expect(f(plusMonate(d("2026-11-15"), 3))).toBe("15.02.2027");
    expect(f(plusMonate(d("2026-03-15"), -3))).toBe("15.12.2025");
  });

  it("Monatsenden bleiben Monatsenden, auch im Schaltjahr", () => {
    expect(f(plusMonate(d("2026-01-31"), 1))).toBe("28.02.2026");
    expect(f(plusMonate(d("2026-06-30"), -3))).toBe("31.03.2026");
    expect(f(plusMonate(d("2026-12-31"), -3))).toBe("30.09.2026");
    expect(f(plusMonate(d("2027-02-28"), 12))).toBe("29.02.2028");
    expect(f(plusMonate(d("2028-02-29"), 12))).toBe("28.02.2029");
    expect(f(plusMonate(d("2028-05-31"), -3))).toBe("29.02.2028");
  });
});

describe("Kündigungstermin und Stand", () => {
  const heute = d("2026-12-18");

  it("Kündigungstermin = Ende minus Frist; ohne Ende oder Frist keiner", () => {
    expect(f(kuendigungsTermin(d("2027-03-31"), 3))).toBe("31.12.2026");
    expect(f(kuendigungsTermin(d("2027-03-15"), 0))).toBe("15.03.2027");
    expect(kuendigungsTermin(null, 3)).toBeNull();
    expect(kuendigungsTermin(d("2027-03-31"), null)).toBeNull();
  });

  it("handeln: Kündigungstermin heute bis heute + 90 Tage", () => {
    // Termin in 60 Tagen (16.02.2027), Ende 16.05.2027
    const s = stand({ ende: d("2027-05-16"), kuendigungsfristMonate: 3, verlaengerungMonate: null }, heute);
    expect([f(s.naechstesEnde), f(s.kuendigungBis), s.handeln, s.beendet]).toEqual(["16.05.2027", "16.02.2027", true, false]);
    expect(stand({ ende: d("2027-03-18"), kuendigungsfristMonate: 0, verlaengerungMonate: null }, heute).handeln).toBe(true); // genau 90 Tage
    expect(stand({ ende: d("2027-03-19"), kuendigungsfristMonate: 0, verlaengerungMonate: null }, heute).handeln).toBe(false);
    expect(stand({ ende: d("2026-12-18"), kuendigungsfristMonate: 0, verlaengerungMonate: null }, heute).handeln).toBe(true);
    expect(stand({ ende: d("2027-05-16"), kuendigungsfristMonate: null, verlaengerungMonate: null }, heute).handeln).toBe(false);
  });

  it("ohne Verlängerung: verstrichenes Ende = beendet, kein Handlungsbedarf", () => {
    const s = stand({ ende: d("2026-06-30"), kuendigungsfristMonate: 3, verlaengerungMonate: null }, heute);
    expect([f(s.naechstesEnde), s.handeln, s.beendet]).toEqual(["30.06.2026", false, true]);
  });

  it("automatische Verlängerung: nächstes Ende, dessen Kündigungstermin noch nicht verstrichen ist", () => {
    // Ende 31.12.2026, Frist 3 Monate → Termin 30.09.2026 verstrichen → verlängert bis 31.12.2027, Termin 30.09.2027
    let s = stand({ ende: d("2026-12-31"), kuendigungsfristMonate: 3, verlaengerungMonate: 12 }, heute);
    expect([f(s.naechstesEnde), f(s.kuendigungBis), s.handeln, s.beendet]).toEqual(["31.12.2027", "30.09.2027", false, false]);
    // Termin genau heute → noch nicht verstrichen
    s = stand({ ende: d("2027-03-18"), kuendigungsfristMonate: 3, verlaengerungMonate: 12 }, heute);
    expect([f(s.naechstesEnde), f(s.kuendigungBis), s.handeln]).toEqual(["18.03.2027", "18.12.2026", true]);
    // weit zurückliegendes Ende, Verlängerung um 1 Monat, ohne Frist
    s = stand({ ende: d("2020-01-31"), kuendigungsfristMonate: null, verlaengerungMonate: 1 }, heute);
    expect(f(s.naechstesEnde)).toBe("31.12.2026");
  });

  it("Verlängerung über ein Schaltjahr: Monatsende 28.02. wird 29.02.", () => {
    const s = stand({ ende: d("2027-02-28"), kuendigungsfristMonate: 1, verlaengerungMonate: 12 }, d("2027-02-01"));
    expect([f(s.naechstesEnde), f(s.kuendigungBis)]).toEqual(["29.02.2028", "31.01.2028"]);
  });

  it("ohne Ende: nichts zu tun", () => {
    expect(stand({ ende: null, kuendigungsfristMonate: 3, verlaengerungMonate: 12 }, heute)).toEqual({
      naechstesEnde: null,
      kuendigungBis: null,
      handeln: false,
      entscheidung: null,
      beendet: false,
    });
  });
});

describe("Entscheidungen gegen die Kündigung", () => {
  const heute = d("2026-12-18");
  // Kündigungstermin 16.02.2027, danach 16.02.2028
  const v = { ende: d("2027-05-16"), kuendigungsfristMonate: 3, verlaengerungMonate: 12 };
  const kern = (s: ReturnType<typeof stand>) => [f(s.kuendigungBis), s.handeln, s.entscheidung];

  it("Vorgabe: Handlungsbedarf wie bisher", () => {
    expect(kern(stand(v, heute))).toEqual(["16.02.2027", true, null]);
  });

  it("„Soll weiterlaufen“: nie Handlungsbedarf, auch ohne Ende; der Termin bleibt lesbar", () => {
    expect(kern(stand({ ...v, sollWeiterlaufen: true }, heute))).toEqual(["16.02.2027", false, "dauerhaft"]);
    expect(kern(stand({ ...v, sollWeiterlaufen: true }, d("2028-02-01")))).toEqual(["16.02.2028", false, "dauerhaft"]);
    expect(stand({ ...v, ende: null, sollWeiterlaufen: true }, heute).entscheidung).toBe("dauerhaft");
  });

  it("„Diesmal nicht kündigen“: bis einschließlich zum Termin ruhig, nach der Verlängerung wieder fällig", () => {
    const e = { ...v, nichtKuendigenTermin: d("2027-02-16") };
    expect(kern(stand(e, heute))).toEqual(["16.02.2027", false, "termin"]);
    expect(kern(stand(e, d("2027-02-16")))).toEqual(["16.02.2027", false, "termin"]);
    expect(kern(stand(e, d("2027-02-17")))).toEqual(["16.02.2028", false, null]);
    expect(kern(stand(e, d("2027-12-01")))).toEqual(["16.02.2028", true, null]);
  });

  it("geänderte Laufzeit: Die Entscheidung zu einem anderen Termin greift nicht", () => {
    expect(kern(stand({ ...v, kuendigungsfristMonate: 2, nichtKuendigenTermin: d("2027-02-16") }, heute))).toEqual(["16.03.2027", true, null]);
  });

  it("wählbar ist nur der geltende, offene Termin", () => {
    expect(terminFehler(v, d("2027-02-16"), heute)).toBeNull();
    expect(terminFehler(v, null, heute)).toBeNull();
    expect(terminFehler(v, d("2027-02-17"), heute)).toContain("16.02.2027");
    expect(terminFehler({ ...v, kuendigungsfristMonate: null }, d("2027-02-16"), heute)).toContain("keinen offenen");
    expect(terminFehler({ ...v, verlaengerungMonate: null }, d("2027-02-16"), d("2027-02-17"))).toContain("keinen offenen");
  });
});
