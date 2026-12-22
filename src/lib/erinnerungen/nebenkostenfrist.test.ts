import { describe, expect, it } from "vitest";
import { abrechnungsFrist, brauchtAbrechnung } from "./nebenkostenfrist";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const stufe = (ab: string, nk: number | null) => ({ gueltigAb: tag(ab), kaltmieteCent: 50000, nebenkostenVorauszahlungCent: nk });

describe("Abrechnungsfrist der Nebenkostenabrechnung", () => {
  it("Vorjahr, Frist 31.12. des laufenden Jahres, Stufen", () => {
    expect(abrechnungsFrist(tag("2026-12-22"))).toEqual({ jahr: 2025, frist: tag("2026-12-31"), stufe: 30 });
    expect(abrechnungsFrist(tag("2026-12-24")).stufe).toBe(7);
    expect(abrechnungsFrist(tag("2026-10-02")).stufe).toBe(90);
    expect(abrechnungsFrist(tag("2026-10-01")).stufe).toBeNull();
    expect(abrechnungsFrist(tag("2027-01-01"))).toEqual({ jahr: 2026, frist: tag("2027-12-31"), stufe: null });
  });

  it("braucht eine Abrechnung: lief im Jahr mit Vorauszahlung", () => {
    expect(brauchtAbrechnung({ beginn: tag("2024-01-01"), ende: null, stufen: [stufe("2024-01-01", 13000)] }, 2025)).toBe(true);
    // im Vorjahr beendet
    expect(brauchtAbrechnung({ beginn: tag("2020-01-01"), ende: tag("2025-03-31"), stufen: [stufe("2020-01-01", 9000)] }, 2025)).toBe(true);
    // vor dem Jahr beendet / erst danach begonnen
    expect(brauchtAbrechnung({ beginn: tag("2020-01-01"), ende: tag("2024-12-31"), stufen: [stufe("2020-01-01", 9000)] }, 2025)).toBe(false);
    expect(brauchtAbrechnung({ beginn: tag("2026-01-01"), ende: null, stufen: [stufe("2026-01-01", 9000)] }, 2025)).toBe(false);
    // ohne Vorauszahlung (Pauschal- oder Inklusivmiete)
    expect(brauchtAbrechnung({ beginn: tag("2024-01-01"), ende: null, stufen: [stufe("2024-01-01", null)] }, 2025)).toBe(false);
    // Vorauszahlung erst ab 2026
    expect(brauchtAbrechnung({ beginn: tag("2024-01-01"), ende: null, stufen: [stufe("2024-01-01", 0), stufe("2026-01-01", 100)] }, 2025)).toBe(false);
    // Vorauszahlung bis Februar 2025, dann keine mehr
    expect(brauchtAbrechnung({ beginn: tag("2024-01-01"), ende: null, stufen: [stufe("2025-03-01", 0), stufe("2024-01-01", 100)] }, 2025)).toBe(true);
  });
});
