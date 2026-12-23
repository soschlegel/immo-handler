import { describe, expect, it } from "vitest";
import { grenzMonat, pruefeVorhanden, type VorhBuchung } from "./vorhanden";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
const b = (datum: string, betragCent: number, kategorie = "HAUSGELD", beschreibung: string | null = null): VorhBuchung => ({ id: `b${++n}`, datum: d(datum), betragCent, kategorie, beschreibung });

describe("Schon gebucht?", () => {
  it("Hausgeld: von Hand am 01.11. gebucht, Umsatz am 15.11. → selber Monat, Kandidat mit gleichem Betrag", () => {
    const hand = b("2026-11-01", 31_000);
    const r = pruefeVorhanden({ datum: d("2026-11-15"), betragCent: -31_000 }, [{ kategorie: "HAUSGELD", betragCent: 31_000 }], [b("2026-10-01", 31_000), hand]);
    expect(r).toMatchObject({ befund: "monat", kandidaten: [hand.id] });
  });
  it("kein Treffer: Buchung nur im Vormonat bzw. anderer Kategorie → nichts", () => {
    const r = pruefeVorhanden({ datum: d("2026-11-15"), betragCent: -31_000 }, [{ kategorie: "HAUSGELD", betragCent: 31_000 }], [b("2026-10-01", 31_000), b("2026-11-02", 31_000, "INSTANDHALTUNG")]);
    expect(r).toMatchObject({ befund: null, kandidaten: [] });
  });
  it("±3 Tage über den Monatswechsel mit gleichem Betrag zählt", () => {
    const hand = b("2026-12-01", 31_000);
    expect(pruefeVorhanden({ datum: d("2026-11-29"), betragCent: -31_000 }, [{ kategorie: "HAUSGELD", betragCent: 31_000 }], [hand])).toMatchObject({ befund: "monat", kandidaten: [hand.id] });
  });
  it("Darlehen: Jahresbetrag der Zinsen erfasst → ganze Rate Vorschlag; Tilgung allein ohne Befund", () => {
    const jahr = b("2026-12-30", 246_812, "DARLEHENSZINSEN", "Zinsen laut Jahreskontoauszug");
    const teile = [{ kategorie: "DARLEHENSZINSEN", betragCent: 20_140 }, { kategorie: "TILGUNG", betragCent: 51_860 }];
    expect(pruefeVorhanden({ datum: d("2026-11-30"), betragCent: -72_000 }, teile, [jahr])).toMatchObject({ befund: "jahresbetrag", kandidaten: [jahr.id], jahresbetrag: jahr });
    expect(pruefeVorhanden({ datum: d("2026-11-30"), betragCent: -72_000 }, teile, [b("2026-06-30", 51_860, "TILGUNG")]).befund).toBeNull();
  });
  it("Jahresbetrag über das Stichwort nur zusätzlich (Betrag muss größer sein)", () => {
    const teile = [{ kategorie: "GRUNDSTEUER", betragCent: 7_810 }];
    expect(pruefeVorhanden({ datum: d("2026-11-16"), betragCent: -7_810 }, teile, [b("2026-02-15", 15_620, "GRUNDSTEUER", "Grundsteuer Jahr 2026, zwei Raten")]).befund).toBe("jahresbetrag");
    expect(pruefeVorhanden({ datum: d("2026-11-16"), betragCent: -7_810 }, teile, [b("2026-02-15", 15_620, "GRUNDSTEUER", "Rate Februar")]).befund).toBeNull();
  });
  it("Miete: Doppelzahlung, wenn die Zahlung erst auf einen späteren Monat liefe; am Monatsende zählt der Folgemonat", () => {
    expect(grenzMonat(d("2026-11-20"))).toBe("2026-11");
    expect(grenzMonat(d("2026-11-28"))).toBe("2026-12");
    const teile = [{ kategorie: "MIETE", betragCent: 66_000 }, { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 }];
    const hand = b("2026-11-02", 52_000, "MIETE");
    const r = pruefeVorhanden({ datum: d("2026-11-20"), betragCent: 66_000 }, teile, [hand], { ersterMonat: "2027-01" });
    expect(r).toMatchObject({ befund: "doppelzahlung", doppelzahlung: { ersterMonat: "2027-01", grenzMonat: "2026-11" }, kandidaten: [hand.id] });
    expect(pruefeVorhanden({ datum: d("2026-11-29"), betragCent: 66_000 }, teile, [], { ersterMonat: "2026-12" }).befund).toBeNull();
    expect(pruefeVorhanden({ datum: d("2026-12-01"), betragCent: 125_000 }, teile, [], { ersterMonat: "2026-11" }).befund).toBeNull();
  });
  it("Mietzahlung von Hand in zwei Buchungen am selben Tag (Miete + Vorauszahlung) wird als Gruppe erkannt", () => {
    const m = b("2026-12-03", 85_000, "MIETE");
    const v = b("2026-12-03", 18_000, "NEBENKOSTEN_VORAUSZAHLUNG");
    const r = pruefeVorhanden({ datum: d("2026-12-02"), betragCent: 103_000 }, [{ kategorie: "MIETE", betragCent: 103_000 }, { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 }], [m, v], { ersterMonat: "2026-12" });
    expect(r).toMatchObject({ befund: "monat", kandidaten: [m.id, v.id] });
  });
});

describe("Paket „konto3“: Jahresbetrag-Schutz bei Zeilen einer Grundsteuer-Aufteilung", () => {
  const zeile = { kategorie: "GRUNDSTEUER", betragCent: 1_522, jahresCent: 18_640 };
  it("Quartalsrate von Hand 46,60 € (Viertel von 186,40 €) neben einer Zeile 15,22 € → kein Jahresbetrag", () => {
    const r = pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [zeile], [b("2026-02-15", 4_660, "GRUNDSTEUER")]);
    expect(r.befund).toBeNull();
    expect(r.jahresbetrag).toBeNull();
  });
  it("Gegenbeispiel: echte Jahresbuchung 186,40 € → weiter „Jahresbetrag erfasst“", () => {
    const jahr = b("2026-02-15", 18_640, "GRUNDSTEUER");
    expect(pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [zeile], [jahr])).toMatchObject({ befund: "jahresbetrag", jahresbetrag: jahr });
  });
  it("Grenze: ab 75 % des Jahresbetrags (139,80 €) Befund, 139,79 € nicht; „jährlich“ ab mehr als der Viertelrate", () => {
    expect(pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [zeile], [b("2026-02-15", 13_980, "GRUNDSTEUER")]).befund).toBe("jahresbetrag");
    expect(pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [zeile], [b("2026-02-15", 13_979, "GRUNDSTEUER")]).befund).toBeNull();
    expect(pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [zeile], [b("2026-02-15", 4_661, "GRUNDSTEUER", "Grundsteuer jährlich")]).befund).toBe("jahresbetrag");
    expect(pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [zeile], [b("2026-02-15", 4_660, "GRUNDSTEUER", "Grundsteuer jährlich")]).befund).toBeNull();
  });
  it("ohne erfassten Jahresbetrag bleibt die alte Regel (Dreifaches der Zeile)", () => {
    expect(pruefeVorhanden({ datum: d("2026-08-15"), betragCent: -1_522 }, [{ kategorie: "GRUNDSTEUER", betragCent: 1_522 }], [b("2026-02-15", 4_660, "GRUNDSTEUER")]).befund).toBe("jahresbetrag");
  });
});
