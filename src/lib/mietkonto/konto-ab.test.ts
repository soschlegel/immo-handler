import { describe, expect, it } from "vitest";
import { berechneKonto } from "./konto";
import { ersterDesVormonats, kontoAbFrageNoetig, kontoAbFuerSpeichern, kontoAbVorgabe, kontoStartFuerSpeichern } from "./konto-ab";
import type { KontoGrundlage } from "./forderungen";
import type { Stufe } from "./stufen";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date | null | undefined) => x?.toISOString().slice(0, 10) ?? null;
const stufe = (ab: string, kalt: number, nk: number | null = null): Stufe => ({ gueltigAb: d(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: nk });
const p = { stichtag: d("2026-12-23"), schonfristTage: 7 };

function grundlage(g: Partial<KontoGrundlage> & { beginn: Date }): KontoGrundlage {
  return { ende: null, stufen: [], anpassungen: [], abrechnungen: [], kontoAb: null, anfangssaldoCent: 0, ...g };
}

describe("Rückfrage „Mietkonto führen ab“ (Regel 1 und 2)", () => {
  it("Erster des Vormonats, auch über den Jahreswechsel", () => {
    expect(iso(ersterDesVormonats(d("2026-12-23")))).toBe("2026-11-01");
    expect(iso(ersterDesVormonats(d("2026-01-15")))).toBe("2025-12-01");
  });

  it("Beginn vor dem Vormonat → Rückfrage; im Vormonat, im laufenden Monat oder in der Zukunft → keine", () => {
    const heute = d("2026-12-23");
    expect(kontoAbFrageNoetig(d("2024-12-01"), heute)).toBe(true);
    expect(kontoAbFrageNoetig(d("2026-10-31"), heute)).toBe(true);
    expect(kontoAbFrageNoetig(d("2026-11-01"), heute)).toBe(false);
    expect(kontoAbFrageNoetig(d("2026-12-01"), heute)).toBe(false);
    expect(kontoAbFrageNoetig(d("2027-02-01"), heute)).toBe(false);
  });

  it("Vorgabe: Erster des laufenden Monats", () => {
    expect(iso(kontoAbVorgabe(d("2026-12-23")))).toBe("2026-12-01");
    expect(iso(kontoAbVorgabe(d("2026-12-01")))).toBe("2026-12-01");
  });
});

describe("Gespeicherter Startpunkt (Regel 3 und 4)", () => {
  it("Monatserster; im Monat des Mietbeginns oder davor → ab Mietbeginn", () => {
    expect(iso(kontoAbFuerSpeichern(d("2024-03-15"), d("2026-12-10")))).toBe("2026-12-01");
    expect(kontoAbFuerSpeichern(d("2024-03-15"), d("2024-03-20"))).toBeNull();
    expect(kontoAbFuerSpeichern(d("2024-03-15"), d("2023-01-01"))).toBeNull();
    expect(kontoAbFuerSpeichern(d("2024-03-15"), null)).toBeNull();
  });

  it("Anfangsstand nur mit Startpunkt", () => {
    expect(kontoStartFuerSpeichern(d("2024-01-01"), d("2026-12-01"), 12_000)).toEqual({ kontoAb: d("2026-12-01"), anfangssaldoCent: 12_000 });
    expect(kontoStartFuerSpeichern(d("2024-01-01"), null, 12_000)).toEqual({ kontoAb: null, anfangssaldoCent: 0 });
    expect(kontoStartFuerSpeichern(d("2024-01-01"), d("2024-01-31"), -5_000)).toEqual({ kontoAb: null, anfangssaldoCent: 0 });
  });
});

describe("Mietkonto mit Startpunkt (Rechnung über berechneKonto)", () => {
  const alt = { beginn: d("2024-01-01"), stufen: [stufe("2024-01-01", 80_000, 20_000)] };

  it("Beginn vor Jahren ohne Startpunkt: alle Monate seit Mietbeginn sind Rückstand (Befund der Bewertung)", () => {
    const k = berechneKonto(grundlage(alt), [], p);
    expect(k.posten).toHaveLength(36);
    expect(k.rueckstandCent).toBe(36 * 100_000);
    expect(iso(k.rueckstandSeit)).toBe("2024-01-04");
  });

  it("Beginn vor Jahren, Konto ab laufendem Monat: nur Dezember zählt, kein Rückstand aus alten Monaten", () => {
    const k = berechneKonto(grundlage({ ...alt, kontoAb: kontoAbFuerSpeichern(alt.beginn, kontoAbVorgabe(p.stichtag)) }), [], p);
    expect(k.posten.map((x) => x.schluessel)).toEqual(["2026-12"]);
    // Dezember ist am 03.12. fällig, nach sieben Tagen Schonfrist rückständig – nur dieser eine Monat
    expect(k.rueckstandCent).toBe(100_000);
    expect(iso(k.rueckstandSeit)).toBe("2026-12-03");
  });

  it("„ab heute“ mit bezahltem laufenden Monat: ausgeglichen", () => {
    const k = berechneKonto(grundlage({ ...alt, kontoAb: d("2026-12-23") }), [{ datum: d("2026-12-02"), betragCent: 100_000 }], p);
    expect(k.posten.map((x) => [x.schluessel, x.zustand])).toEqual([["2026-12", "bezahlt"]]);
    expect(k.saldoCent).toBe(0);
    expect(k.rueckstandCent).toBe(0);
  });

  it("mit Anfangsstand: Rückstand zum Startpunkt zählt als eigene Forderung, Guthaben als Gutschrift", () => {
    const rueck = berechneKonto(grundlage({ ...alt, kontoAb: d("2026-12-01"), anfangssaldoCent: 25_000 }), [{ datum: d("2026-12-02"), betragCent: 100_000 }], p);
    expect(rueck.posten.map((x) => [x.schluessel, x.betragCent])).toEqual([
      ["anfang", 25_000],
      ["2026-12", 100_000],
    ]);
    expect(rueck.saldoCent).toBe(-25_000);
    const guthaben = berechneKonto(grundlage({ ...alt, kontoAb: d("2026-12-01"), anfangssaldoCent: -30_000 }), [{ datum: d("2026-12-02"), betragCent: 70_000 }], p);
    expect(guthaben.saldoCent).toBe(0);
    expect(guthaben.rueckstandCent).toBe(0);
  });

  it("Zahlung vor dem Startpunkt zählt nicht (auch nicht als Guthaben)", () => {
    const k = berechneKonto(grundlage({ ...alt, kontoAb: d("2026-12-01") }), [{ datum: d("2026-11-28"), betragCent: 100_000 }], p);
    expect(k.saldoCent).toBe(-100_000);
    expect(k.guthabenCent).toBe(0);
  });

  it("Teilmonat am Startpunkt: Startpunkt mitten im Monat zählt den ganzen Monat; im Monat des Mietbeginns bleibt die anteilige erste Miete", () => {
    const mitte = berechneKonto(grundlage({ ...alt, kontoAb: kontoAbFuerSpeichern(alt.beginn, d("2026-12-15")) }), [], p);
    expect(mitte.posten.map((x) => [x.schluessel, x.betragCent, x.anteilig ?? null])).toEqual([["2026-12", 100_000, null]]);
    const beginnMitte = { beginn: d("2026-10-16"), stufen: [stufe("2026-10-16", 62_000)] };
    const kontoAb = kontoAbFuerSpeichern(beginnMitte.beginn, d("2026-10-20"));
    expect(kontoAb).toBeNull();
    const k = berechneKonto(grundlage({ ...beginnMitte, kontoAb }), [], p);
    expect(k.posten[0]).toMatchObject({ schluessel: "2026-10", betragCent: 32_000, anteilig: { tage: 16, monatstage: 31 } });
  });
});
