import { describe, expect, it } from "vitest";
import { berechneKonto } from "@/lib/mietkonto/konto";
import { monatsSoll } from "@/lib/mietkonto/stufen";
import { zustandVon, type ZustandDaten } from "./arten";
import { naechsteStaffeln, pruefeStaffeln } from "./staffel";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const stufe = (ab: string, kalt: number, grund = "VEREINBARUNG", nk: number | null = 15_000) => ({ gueltigAb: tag(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: nk, grund });
const neu = (ab: string | null, kalt: number | null) => ({ gueltigAb: ab ? tag(ab) : null, kaltmieteCent: kalt });
const laufzeit = { beginn: tag("2026-03-01"), ende: null };
const basis = [stufe("2026-03-01", 80_000)];

describe("Staffeln prüfen (§ 557a BGB)", () => {
  it("ein Jahr Abstand ab Beginn und zwischen den Staffeln ist in Ordnung", () => {
    expect(pruefeStaffeln(laufzeit, basis, [neu("2028-03-01", 84_000), neu("2027-03-01", 82_000)])).toEqual({ fehler: {}, warnungen: [] });
  });
  it("weniger als ein Jahr und nicht höher: nur Warnungen", () => {
    const r = pruefeStaffeln(laufzeit, basis, [neu("2027-02-01", 82_000), neu("2028-01-31", 82_000)]);
    expect(r.fehler).toEqual({});
    expect(r.warnungen).toHaveLength(3);
    expect(r.warnungen[0]).toContain("§ 557a Abs. 2 BGB");
    expect(r.warnungen.join()).toContain("nicht höher");
  });
  it("Schaltjahr: 29.02. bis 28.02. ist ein Jahr", () => {
    expect(pruefeStaffeln({ beginn: tag("2028-02-29"), ende: null }, [stufe("2028-02-29", 1)], [neu("2029-02-28", 2)]).warnungen).toEqual([]);
  });
  it("eine geänderte Vorauszahlung unterbricht das Jahr nicht", () => {
    const stufen = [...basis, stufe("2026-09-01", 80_000, "BETRIEBSKOSTEN", 17_000)];
    expect(pruefeStaffeln(laufzeit, stufen, [neu("2027-03-01", 82_000)]).warnungen).toEqual([]);
  });
  it("offensichtlicher Unsinn ist ein Fehler", () => {
    const f = (...s: ReturnType<typeof neu>[]) => Object.keys(pruefeStaffeln({ ...laufzeit, ende: tag("2030-12-31") }, [...basis, stufe("2028-03-01", 85_000)], s).fehler);
    expect(f(neu(null, null))).toEqual(["staffeln.0.gueltigAb", "staffeln.0.kaltmiete"]);
    expect(f(neu("2026-03-01", 1))).toEqual(["staffeln.0.gueltigAb"]);
    expect(f(neu("2031-01-01", 1))).toEqual(["staffeln.0.gueltigAb"]);
    expect(f(neu("2028-03-01", 1))).toEqual(["staffeln.0.gueltigAb"]);
    expect(f(neu("2027-03-01", 1), neu("2027-03-01", 2))).toEqual(["staffeln.1.gueltigAb"]);
    expect(f(neu("2027-03-01", 0))).toEqual(["staffeln.0.kaltmiete"]);
  });
  it("nächste Staffeln: nur künftige mit Grund Staffelmiete", () => {
    const stufen = [...basis, stufe("2029-03-01", 86_000, "STAFFEL"), stufe("2027-03-01", 82_000, "STAFFEL"), stufe("2027-09-01", 82_000, "BETRIEBSKOSTEN")];
    expect(naechsteStaffeln(stufen, tag("2027-03-01")).map((x) => x.kaltmieteCent)).toEqual([86_000]);
    expect(naechsteStaffeln(stufen, tag("2027-02-28"))).toHaveLength(2);
  });
});

describe("Mietkonto mit künftigen Staffeln", () => {
  const stufen = [stufe("2026-03-01", 80_000), stufe("2027-03-01", 82_000, "STAFFEL"), stufe("2028-03-01", 84_000, "STAFFEL")];
  it("Soll wechselt genau am Datum der Staffel", () => {
    expect([[2027, 1], [2027, 2], [2028, 1], [2028, 2]].map(([j, m]) => monatsSoll(laufzeit, stufen, j, m)?.kaltmieteCent)).toEqual([80_000, 82_000, 82_000, 84_000]);
  });
  it("vor dem Datum fordert das Konto nur die bisherige Miete", () => {
    const grundlage = { beginn: laufzeit.beginn, ende: null, kontoAb: null, anfangssaldoCent: 0, stufen, anpassungen: [], abrechnungen: [] };
    const k = berechneKonto(grundlage, [], { stichtag: tag("2027-02-28"), schonfristTage: 7 });
    expect(new Set(k.posten.map((p) => p.kaltmieteCent))).toEqual(new Set([80_000]));
    expect(k.posten).toHaveLength(12);
  });
});

describe("Zustand eines Schreibens", () => {
  const z = (p: Partial<ZustandDaten>) => zustandVon({ art: "VERGLEICHSMIETE", versendetAm: null, fristBis: tag("2027-03-31"), wirksamAb: tag("2027-04-01"), ergebnis: null, ergebnisAm: null, ...p }, tag("2027-04-01"));
  it("folgt aus Versand, Frist und Ergebnis", () => {
    expect(z({})).toBe("erzeugt");
    expect(z({ versendetAm: tag("2027-01-15") })).toBe("frist-abgelaufen");
    expect(z({ versendetAm: tag("2027-01-15"), fristBis: tag("2027-04-01") })).toBe("versendet");
    expect(z({ art: "INDEX", fristBis: null, versendetAm: tag("2027-01-15") })).toBe("zu-uebernehmen");
    expect(z({ versendetAm: tag("2027-01-15"), ergebnis: "ZUGESTIMMT", ergebnisAm: tag("2027-02-01") })).toBe("zugestimmt");
  });
});
