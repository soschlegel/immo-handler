import { describe, expect, it } from "vitest";
import { mietzahlungPasst, neuvermietungPasst, protokollPasst } from "./hervorhebung";

const t = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe("Hervorhebung nach Stand", () => {
  it("„Neuvermietung beginnen“ nicht, solange jemand ohne Enddatum wohnt oder eingetragen ist", () => {
    expect(neuvermietungPasst([])).toBe(true);
    expect(neuvermietungPasst([{ ende: null }])).toBe(false);
    expect(neuvermietungPasst([{ ende: t("2026-03-31") }])).toBe(true);
    expect(neuvermietungPasst([{ ende: t("2026-03-31") }, { ende: null }])).toBe(false);
  });

  it("Protokoll: Einzug bis 30 Tage nach Mietbeginn, Auszug von 60 Tagen vor bis 30 Tage nach Mietende", () => {
    const unbefristet = { beginn: t("2026-06-01"), ende: null };
    expect(protokollPasst("EINZUG", unbefristet, t("2026-01-15"))).toBe(true);
    expect(protokollPasst("EINZUG", unbefristet, t("2026-07-01"))).toBe(true);
    expect(protokollPasst("EINZUG", unbefristet, t("2026-07-02"))).toBe(false);
    expect(protokollPasst("AUSZUG", unbefristet, t("2026-01-15"))).toBe(false);
    expect(protokollPasst("AUSZUG", unbefristet, t("2030-01-15"))).toBe(false);

    const endet = { beginn: t("2020-01-01"), ende: t("2026-06-30") };
    expect(protokollPasst("AUSZUG", endet, t("2026-04-30"))).toBe(false);
    expect(protokollPasst("AUSZUG", endet, t("2026-05-01"))).toBe(true);
    expect(protokollPasst("AUSZUG", endet, t("2026-07-30"))).toBe(true);
    expect(protokollPasst("AUSZUG", endet, t("2026-07-31"))).toBe(false);
    expect(protokollPasst("EINZUG", endet, t("2026-05-01"))).toBe(false);
  });

  it("Protokoll bei sehr kurzer Mietzeit: nie beide zugleich", () => {
    const kurz = { beginn: t("2026-06-01"), ende: t("2026-06-30") };
    expect([protokollPasst("EINZUG", kurz, t("2026-05-20")), protokollPasst("AUSZUG", kurz, t("2026-05-20"))]).toEqual([true, false]);
    expect([protokollPasst("EINZUG", kurz, t("2026-06-05")), protokollPasst("AUSZUG", kurz, t("2026-06-05"))]).toEqual([false, true]);
  });

  it("„Mietzahlung erfassen“ ab Mietbeginn, nach dem Ende nur bei offenem Betrag", () => {
    const mv = { beginn: t("2026-02-01"), ende: t("2026-06-30") };
    expect(mietzahlungPasst(mv, 0, t("2026-01-31"))).toBe(false);
    expect(mietzahlungPasst(mv, 0, t("2026-02-01"))).toBe(true);
    expect(mietzahlungPasst(mv, 0, t("2026-06-30"))).toBe(true);
    expect(mietzahlungPasst(mv, 0, t("2026-07-01"))).toBe(false);
    expect(mietzahlungPasst(mv, -100, t("2026-07-01"))).toBe(true);
    expect(mietzahlungPasst({ ...mv, ende: null }, 0, t("2030-01-01"))).toBe(true);
  });
});
