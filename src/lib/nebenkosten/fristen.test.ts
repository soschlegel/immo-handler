import { describe, expect, it } from "vitest";
import { offeneFrist } from "./fristen";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const mv = (x: Partial<Parameters<typeof offeneFrist>[0]> = {}) => ({
  beginn: tag("2024-01-01"),
  ende: null,
  nebenkostenVorauszahlungCent: null,
  mietstufen: [{ gueltigAb: tag("2024-01-01"), kaltmieteCent: 50_000, nebenkostenVorauszahlungCent: 13_000 }],
  abrechnungen: [],
  ...x,
});

describe("Offene Frist der Nebenkostenabrechnung (eine Stelle für Anzeige und Erinnerung)", () => {
  it("Kalenderjahr: Frist 31.12. des Folgejahres; erledigt durch versendete Abrechnung", () => {
    expect(offeneFrist(mv(), tag("2026-12-22"))).toMatchObject({ jahr: 2025, frist: tag("2026-12-31"), tageBis: 9, abrechnungId: null });
    const versendet = { id: "a", jahr: 2025, status: "VERSENDET", zeitraumVon: tag("2025-01-01"), zeitraumBis: tag("2025-12-31") };
    expect(offeneFrist(mv({ abrechnungen: [versendet] }), tag("2026-12-22"))).toBeNull();
  });

  it("abweichender Abrechnungszeitraum eines Entwurfs bestimmt die Frist; ausgezogene Mieter zählen", () => {
    const entwurf = { id: "e", jahr: 2025, status: "ENTWURF", zeitraumVon: tag("2024-07-01"), zeitraumBis: tag("2025-06-30") };
    expect(offeneFrist(mv({ abrechnungen: [entwurf] }), tag("2026-05-01"))).toMatchObject({ frist: tag("2026-06-30"), abrechnungId: "e", zeitraum: { bis: tag("2025-06-30") } });
    expect(offeneFrist(mv({ ende: tag("2025-03-31") }), tag("2026-12-01"))).toMatchObject({ jahr: 2025 });
    expect(offeneFrist(mv({ ende: tag("2024-12-31") }), tag("2026-12-01"))).toBeNull();
  });

  it("Entwurf eines ausgezogenen Mieters: Die Frist folgt dem Abrechnungszeitraum, nicht dem Auszug", () => {
    // Auszug 31.03.2025, Entwurf über die Mietzeit im Jahr → Abrechnungszeitraum bleibt das Kalenderjahr 2025
    const entwurf = { id: "e", jahr: 2025, status: "ENTWURF", zeitraumVon: tag("2025-01-01"), zeitraumBis: tag("2025-03-31") };
    const f = offeneFrist(mv({ ende: tag("2025-03-31"), abrechnungen: [entwurf] }), tag("2026-12-23"));
    expect(f).toMatchObject({ jahr: 2025, frist: tag("2026-12-31"), tageBis: 8, abrechnungId: "e", zeitraum: { von: tag("2025-01-01"), bis: tag("2025-12-31") } });
    expect(f?.ampel).not.toBe("rot");
    // Einzug mitten im Jahr genauso
    const einzug = { id: "n", jahr: 2025, status: "ENTWURF", zeitraumVon: tag("2025-04-01"), zeitraumBis: tag("2025-12-31") };
    expect(offeneFrist(mv({ beginn: tag("2025-04-01"), mietstufen: [{ gueltigAb: tag("2025-04-01"), kaltmieteCent: 50_000, nebenkostenVorauszahlungCent: 13_000 }], abrechnungen: [einzug] }), tag("2026-12-23"))).toMatchObject({ frist: tag("2026-12-31") });
    // Grundlage (Hausgeldabrechnung) mit eigenem Zeitraum geht vor
    const mitGrundlage = { ...entwurf, grundlage: { zeitraumVon: tag("2024-10-01"), zeitraumBis: tag("2025-09-30") } };
    expect(offeneFrist(mv({ ende: tag("2025-03-31"), abrechnungen: [mitGrundlage] }), tag("2026-08-01"))).toMatchObject({ frist: tag("2026-09-30") });
  });

  it("ohne Vorauszahlung keine Abrechnung nötig", () => {
    expect(offeneFrist(mv({ mietstufen: [{ gueltigAb: tag("2024-01-01"), kaltmieteCent: 50_000, nebenkostenVorauszahlungCent: null }] }), tag("2026-12-22"))).toBeNull();
  });
});
