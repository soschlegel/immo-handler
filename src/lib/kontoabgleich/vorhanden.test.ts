import { describe, expect, it } from "vitest";
import { findeGleichenBetrag, findeMiete, grenzMonat, pruefeVorhanden, type VorhBuchung } from "./vorhanden";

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

describe("Paket „abgleich“: Rest, Sammelbuchungen, gleicher Betrag, eindeutige Miete", () => {
  const mit = (x: VorhBuchung, restCent: number): VorhBuchung => ({ ...x, restCent });
  it("Jahresbuchung zählt bis Rest 0, danach nur Hinweis", () => {
    const teil = [{ kategorie: "GRUNDSTEUER", betragCent: 1_825, jahresCent: 7_300 }];
    const jahr = b("2025-11-15", 7_300, "GRUNDSTEUER");
    expect(pruefeVorhanden({ datum: d("2025-05-15"), betragCent: -1_825 }, teil, [mit(jahr, 1_825)])).toMatchObject({ befund: "jahresbetrag", kandidaten: [jahr.id] });
    expect(pruefeVorhanden({ datum: d("2025-05-15"), betragCent: -1_825 }, teil, [mit(jahr, 0)])).toMatchObject({ befund: null, kandidaten: [], ausgeschoepft: { id: jahr.id } });
  });
  it("letzte Rate = letzter Rest, kurz nach dem Datum der Jahresbuchung → weiter „jahresbetrag“; der ganze Jahresbetrag auf einmal → „monat“", () => {
    const teil = (betragCent: number) => [{ kategorie: "GRUNDSTEUER", betragCent, jahresCent: 7_300 }];
    const jahr = b("2025-11-15", 7_300, "GRUNDSTEUER");
    expect(pruefeVorhanden({ datum: d("2025-11-17"), betragCent: -1_825 }, teil(1_825), [mit(jahr, 1_825)])).toMatchObject({ befund: "jahresbetrag", exakt: true, kandidaten: [jahr.id] });
    expect(pruefeVorhanden({ datum: d("2025-11-17"), betragCent: -7_300 }, teil(7_300), [jahr])).toMatchObject({ befund: "monat", exakt: true });
  });
  it("Jahresbuchung im Monat des Umsatzes heißt „jahresbetrag“, nicht „monat“", () => {
    const jahr = b("2025-11-15", 372_000);
    expect(pruefeVorhanden({ datum: d("2025-11-03"), betragCent: -31_000 }, [{ kategorie: "HAUSGELD", betragCent: 31_000 }], [jahr]).befund).toBe("jahresbetrag");
  });
  it("Hausgeld und Rücklage am selben Tag zählen zusammen; Monatsbuchungen verschiedener Monate nicht", () => {
    const teil = [{ kategorie: "HAUSGELD", betragCent: 40_000 }];
    const zwei = [b("2025-12-31", 100_000), b("2025-12-30", 60_000)];
    expect(pruefeVorhanden({ datum: d("2025-04-15"), betragCent: -40_000 }, teil, zwei)).toMatchObject({ befund: "jahresbetrag", kandidaten: expect.arrayContaining(zwei.map((x) => x.id)) });
    const monate = ["01", "02", "03", "05"].map((m) => b(`2025-${m}-01`, 40_000));
    expect(pruefeVorhanden({ datum: d("2025-04-15"), betragCent: -40_000 }, teil, monate).befund).toBeNull();
  });
  it("genau gedeckte Miete geht der Doppelzahlung vor; Ende des Monats zählt der Folgemonat", () => {
    const teile = [{ kategorie: "MIETE", betragCent: 61_000 }, { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 }];
    const juli = [b("2025-07-01", 43_000, "MIETE"), b("2025-07-01", 18_000, "NEBENKOSTEN_VORAUSZAHLUNG")];
    const r = pruefeVorhanden({ datum: d("2025-06-27"), betragCent: 61_000 }, teile, juli, { ersterMonat: "2025-08" });
    expect(r).toMatchObject({ befund: "monat", exakt: true, doppelzahlung: null, kandidaten: juli.map((x) => x.id) });
  });
  it("gleicher Betrag: Fenster je Kategorie, Gruppe eines Tages, nur mit Rest", () => {
    const rechnung = { ...b("2025-03-12", 38_000, "INSTANDHALTUNG"), ort: "wohnung:a" };
    const u = (tag: string, cent = -38_000) => ({ datum: d(tag), betragCent: cent });
    expect(findeGleichenBetrag(u("2025-04-12"), [rechnung])).toEqual([rechnung]);
    expect(findeGleichenBetrag(u("2025-04-13"), [rechnung])).toEqual([]);
    expect(findeGleichenBetrag(u("2025-03-12"), [mit(rechnung, 1_000)])).toEqual([]);
    // laufende Zahlung: die Rate des Vormonats ist nicht diese
    expect(findeGleichenBetrag(u("2025-04-15", -31_000), [b("2025-03-15", 31_000)])).toEqual([]);
    const teile = [{ ...b("2025-05-20", 100_000, "INSTANDHALTUNG"), ort: "wohnung:a" }, { ...b("2025-05-20", 50_000, "HAUSGELD"), ort: "wohnung:a" }];
    expect(findeGleichenBetrag(u("2025-05-22", -150_000), teile)).toEqual(teile);
    expect(findeGleichenBetrag(u("2025-05-22", -150_000), [teile[0], { ...teile[1], ort: "wohnung:b" }])).toEqual([]);
  });
  it("eindeutige Miete: genau eine Menge mit einer Miete; zwei Möglichkeiten → mehrere", () => {
    const m = b("2025-12-01", 43_000, "MIETE");
    const n = b("2025-12-01", 18_000, "NEBENKOSTEN_VORAUSZAHLUNG");
    const u = { datum: d("2025-12-02"), betragCent: 61_000 };
    expect(findeMiete(u, [m, n, b("2025-11-01", 61_000, "MIETE")], "2025-12")).toEqual({ eindeutig: [m, n], mehrere: false });
    expect(findeMiete(u, [m, n, b("2025-12-15", 61_000, "MIETE")], "2025-12")).toEqual({ eindeutig: null, mehrere: true });
    expect(findeMiete(u, [b("2025-12-01", 30_500, "MIETE"), b("2025-12-15", 30_500, "MIETE")], "2025-12").eindeutig).toBeNull();
    expect(findeMiete(u, [m], "2025-12")).toEqual({ eindeutig: null, mehrere: false });
  });
});
