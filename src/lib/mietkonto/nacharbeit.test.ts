// Nacharbeit Paket „mietkonto“ (Entscheidungen des Eigentümers): Mietzahlung Monat für Monat, „erledigt“ gilt als
// ausgeglichen, Fehlbetrag nur im Saldo.

import { describe, expect, it } from "vitest";
import { kommendeMonate, offeneMonate, teileMonatlich } from "./aufteilung";
import type { KontoGrundlage } from "./forderungen";
import { berechneKonto } from "./konto";
import type { Stufe } from "./stufen";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const stufe = (ab: string, kalt: number, nk: number | null = null): Stufe => ({ gueltigAb: d(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: nk });
const grundlage = (p: Partial<KontoGrundlage> & { beginn: Date }): KontoGrundlage => ({ ende: null, stufen: [], anpassungen: [], abrechnungen: [], kontoAb: null, anfangssaldoCent: 0, ...p });
const p = { stichtag: d("2026-12-22"), schonfristTage: 7 };

describe("Mietzahlung Monat für Monat", () => {
  const g = grundlage({ beginn: d("2026-12-01"), stufen: [stufe("2026-12-01", 64_000, 13_000)] });
  const teile = (betrag: number, zahlungen: { datum: Date; betragCent: number }[] = []) => {
    const k = berechneKonto(g, zahlungen, p);
    return teileMonatlich(betrag, offeneMonate(k), kommendeMonate(g, g.stufen, g.anpassungen, p.stichtag), k.restGuthabenCent);
  };

  it("zwei Monatsmieten auf einmal: je Monat Miete und Vorauszahlung", () => {
    const a = teile(154_000);
    expect([a.mieteCent, a.vorauszahlungCent]).toEqual([128_000, 26_000]);
    expect(a.monate.map((m) => m.schluessel)).toEqual(["2026-12", "2027-01"]);
  });

  it("Teilzahlung: erst Miete, dann Vorauszahlung des ältesten Monats", () => {
    expect(teile(50_000)).toMatchObject({ mieteCent: 50_000, vorauszahlungCent: 0 });
    expect(teile(70_000)).toMatchObject({ mieteCent: 64_000, vorauszahlungCent: 6_000 });
  });

  it("schon teilweise bezahlter Monat: zuerst sein Rest (Vorauszahlung), dann der nächste", () => {
    const a = teile(77_000, [{ datum: d("2026-12-02"), betragCent: 70_000 }]);
    expect(a.monate).toEqual([
      { schluessel: "2026-12", kaltCent: 0, nkCent: 7_000 },
      { schluessel: "2027-01", kaltCent: 64_000, nkCent: 6_000 },
    ]);
  });

  it("vorhandenes Guthaben deckt kommende Monate zuerst", () => {
    const a = teile(77_000, [{ datum: d("2026-12-02"), betragCent: 154_000 }]);
    expect(a.monate.map((m) => m.schluessel)).toEqual(["2027-02"]);
  });

  it("Stufe und Monats-Anpassung in kommenden Monaten; Rest nach 12 Monaten als Miete; Ende begrenzt", () => {
    const mit = grundlage({
      beginn: d("2026-12-01"),
      stufen: [stufe("2026-12-01", 64_000, 13_000), stufe("2027-02-01", 70_000, 15_000)],
      anpassungen: [{ monat: d("2027-01-01"), kaltmieteCent: 0, nebenkostenVorauszahlungCent: 0, grund: "Minderung" }],
    });
    const k = berechneKonto(mit, [], p);
    const kommend = kommendeMonate(mit, mit.stufen, mit.anpassungen, p.stichtag);
    expect(kommend).toHaveLength(12);
    expect(kommend[0]).toEqual({ schluessel: "2027-01", kaltCent: 0, nkCent: 0 });
    expect(kommend[1]).toEqual({ schluessel: "2027-02", kaltCent: 70_000, nkCent: 15_000 });
    const a = teileMonatlich(77_000 + 85_000 + 1_000, offeneMonate(k), kommend, k.restGuthabenCent);
    expect([a.mieteCent, a.vorauszahlungCent]).toEqual([64_000 + 70_000 + 1_000, 28_000]);
    const alles = teileMonatlich(10_000_000, offeneMonate(k), kommend);
    expect(alles.ueberschussCent).toBeGreaterThan(0);
    expect(alles.monate).toHaveLength(12);
    const ende = grundlage({ beginn: d("2026-12-01"), ende: d("2027-01-15"), stufen: [stufe("2026-12-01", 62_000, 13_000)] });
    expect(kommendeMonate(ende, ende.stufen, [], p.stichtag)).toEqual([{ schluessel: "2027-01", kaltCent: 30_000, nkCent: 6_290 }]);
  });

  it("offene Nachzahlung aus einer Abrechnung bedient eine Mietzahlung nicht", () => {
    const mit = { ...g, abrechnungen: [{ id: "a", jahr: 2025, ergebnisCent: 20_000, faelligAm: d("2026-12-05") }] };
    const k = berechneKonto(mit, [{ datum: d("2026-12-02"), betragCent: 100_000 }], p);
    expect(k.posten.find((x) => x.art === "ABRECHNUNG")).toMatchObject({ offenCent: 20_000 });
    expect(offeneMonate(k)).toEqual([]);
  });
});

describe("Abrechnung „erledigt“ gilt als ausgeglichen", () => {
  const basis = grundlage({ beginn: d("2026-10-01"), stufen: [stufe("2026-10-01", 0)] });
  const mit = (ergebnisCent: number, erledigt: boolean) => ({ ...basis, abrechnungen: [{ id: "a", jahr: 2025, ergebnisCent, faelligAm: d("2026-11-15"), erledigt }] });
  const nk = (betragCent: number) => ({ datum: d("2026-11-20"), betragCent, abrechnung: true });

  it("Nachzahlung erledigt ohne, mit voller und mit Teilbuchung: beglichen, Saldo 0, kein Rückstand", () => {
    for (const zahlungen of [[], [nk(30_000)], [nk(10_000)]]) {
      const k = berechneKonto(mit(30_000, true), zahlungen, p);
      expect(k.posten.find((x) => x.art === "ABRECHNUNG")).toMatchObject({ art: "ABRECHNUNG", erledigt: true, zustand: "bezahlt", offenCent: 0 });
      expect([k.saldoCent, k.rueckstandCent]).toEqual([0, 0]);
    }
  });

  it("Guthaben erledigt mit und ohne Erstattung: Saldo 0; Erstattung darüber hinaus nur im Saldo", () => {
    expect(berechneKonto(mit(-8_000, true), [], p).saldoCent).toBe(0);
    expect(berechneKonto(mit(-8_000, true), [nk(-8_000)], p).saldoCent).toBe(0);
    const zuViel = berechneKonto(mit(-8_000, true), [nk(-10_000)], p);
    expect([zuViel.saldoCent, zuViel.rueckstandCent]).toEqual([-2_000, 0]);
  });

  it("versendet bleibt: Teilbuchung lässt den Rest offen, Guthaben ohne Erstattung steht im Saldo", () => {
    const k = berechneKonto(mit(30_000, false), [nk(10_000)], p);
    expect(k.posten.find((x) => x.art === "ABRECHNUNG")).toMatchObject({ gezahltCent: 10_000, offenCent: 20_000, rueckstaendig: true });
    expect([k.saldoCent, k.rueckstandCent]).toEqual([-20_000, 20_000]);
    expect(berechneKonto(mit(-8_000, false), [], p).saldoCent).toBe(8_000);
    expect(berechneKonto(mit(-8_000, false), [nk(-8_000)], p).saldoCent).toBe(0);
  });
});
