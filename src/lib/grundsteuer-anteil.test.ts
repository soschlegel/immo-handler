import { describe, expect, it } from "vitest";
import { grundsteuerAnteil, tageImJahr } from "./grundsteuer-anteil";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const z = (von: string, bis: string) => ({ von: d(von), bis: d(bis) });

describe("Anteilige Grundsteuer", () => {
  it("Tage im Jahr", () => {
    expect([tageImJahr(2025), tageImJahr(2024), tageImJahr(2100), tageImJahr(2000)]).toEqual([365, 366, 365, 366]);
  });

  it("ganzes Jahr = voller Betrag, Schlüssel direkt", () => {
    expect(grundsteuerAnteil(30_000, 2025, z("2025-01-01", "2025-12-31"))).toEqual({
      betragCent: 30_000,
      tage: 365,
      jahrestage: 365,
      voll: true,
      schluessel: "direkt",
    });
    expect(grundsteuerAnteil(30_001, 2024, z("2024-01-01", "2024-12-31"))?.betragCent).toBe(30_001);
    // Zeitraum über das Jahr hinaus zählt nur im Jahr
    expect(grundsteuerAnteil(30_000, 2025, z("2024-07-01", "2026-06-30"))?.voll).toBe(true);
  });

  it("halbes Jahr 01.07.–31.12.: 184/365 bzw. 184/366 Tage", () => {
    // 30 000 × 184 / 365 = 15 123,29 → 15 123
    expect(grundsteuerAnteil(30_000, 2025, z("2025-07-01", "2025-12-31"))).toMatchObject({
      betragCent: 15_123,
      tage: 184,
      jahrestage: 365,
      voll: false,
      schluessel: "anteilig 184/365 Tage",
    });
    // Schaltjahr: 30 000 × 184 / 366 = 15 081,97 → 15 082
    expect(grundsteuerAnteil(30_000, 2024, z("2024-07-01", "2024-12-31"))).toMatchObject({
      betragCent: 15_082,
      schluessel: "anteilig 184/366 Tage",
    });
    // 01.01.–30.06.: 181 bzw. 182 Tage
    expect(grundsteuerAnteil(36_500, 2025, z("2025-01-01", "2025-06-30"))).toMatchObject({ betragCent: 18_100, tage: 181 });
    expect(grundsteuerAnteil(36_600, 2024, z("2024-01-01", "2024-06-30"))).toMatchObject({ betragCent: 18_200, tage: 182 });
  });

  it("kaufmännisch gerundet: halbe Cent aufwärts, darunter abwärts", () => {
    // 1 × 183 / 366 = 0,5 → 1
    expect(grundsteuerAnteil(1, 2024, z("2024-01-01", "2024-07-01"))).toMatchObject({ betragCent: 1, tage: 183 });
    // 1 × 182 / 365 = 0,4986 → 0
    expect(grundsteuerAnteil(1, 2025, z("2025-01-01", "2025-07-01"))).toMatchObject({ betragCent: 0, tage: 182 });
    // 99 × 1 / 365 = 0,27 → 0; 200 × 1 / 365 = 0,548 → 1
    expect(grundsteuerAnteil(99, 2025, z("2025-03-01", "2025-03-01"))?.betragCent).toBe(0);
    expect(grundsteuerAnteil(200, 2025, z("2025-03-01", "2025-03-01"))?.betragCent).toBe(1);
  });

  it("kein Tag im Jahr → null", () => {
    expect(grundsteuerAnteil(30_000, 2025, z("2024-01-01", "2024-12-31"))).toBeNull();
  });
});
