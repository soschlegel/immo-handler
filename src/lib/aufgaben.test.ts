import { describe, expect, it } from "vitest";
import { erledigtAmNach, istBaldFaellig, istUeberfaellig } from "./aufgaben";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const heute = d("2026-12-18");

describe("Fälligkeit von Aufgaben", () => {
  it("überfällig: nur vor heute und nicht erledigt", () => {
    expect(istUeberfaellig({ status: "OFFEN", faelligAm: d("2026-12-17") }, heute)).toBe(true);
    expect(istUeberfaellig({ status: "WARTET", faelligAm: d("2025-01-01") }, heute)).toBe(true);
    expect(istUeberfaellig({ status: "OFFEN", faelligAm: d("2026-12-18") }, heute)).toBe(false);
    expect(istUeberfaellig({ status: "ERLEDIGT", faelligAm: d("2026-12-01") }, heute)).toBe(false);
    expect(istUeberfaellig({ status: "OFFEN", faelligAm: null }, heute)).toBe(false);
  });

  it("bald fällig: heute bis einschließlich heute + 7 Tage, über den Jahreswechsel", () => {
    expect(istBaldFaellig({ status: "OFFEN", faelligAm: d("2026-12-18") }, heute)).toBe(true);
    expect(istBaldFaellig({ status: "IN_ARBEIT", faelligAm: d("2026-12-25") }, heute)).toBe(true);
    expect(istBaldFaellig({ status: "OFFEN", faelligAm: d("2026-12-26") }, heute)).toBe(false);
    expect(istBaldFaellig({ status: "OFFEN", faelligAm: d("2026-12-17") }, heute)).toBe(false);
    expect(istBaldFaellig({ status: "ERLEDIGT", faelligAm: d("2026-12-20") }, heute)).toBe(false);
    expect(istBaldFaellig({ status: "OFFEN", faelligAm: d("2027-01-03") }, d("2026-12-28"))).toBe(true);
  });

  it("erledigtAm: gesetzt beim Wechsel auf ERLEDIGT, geleert beim Zurücksetzen, bleibt bei ERLEDIGT", () => {
    expect(erledigtAmNach({ status: "OFFEN", erledigtAm: null }, "ERLEDIGT", heute)).toEqual(heute);
    expect(erledigtAmNach({ status: "ERLEDIGT", erledigtAm: d("2026-11-01") }, "ERLEDIGT", heute)).toEqual(d("2026-11-01"));
    expect(erledigtAmNach({ status: "ERLEDIGT", erledigtAm: d("2026-11-01") }, "OFFEN", heute)).toBeNull();
    expect(erledigtAmNach({ status: "OFFEN", erledigtAm: null }, "IN_ARBEIT", heute)).toBeNull();
  });
});
