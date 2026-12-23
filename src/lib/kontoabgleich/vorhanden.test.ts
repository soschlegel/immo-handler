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
