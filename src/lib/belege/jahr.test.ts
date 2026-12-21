import { describe, expect, it } from "vitest";
import { abrechnungsJahr, dokumentJahr } from "./jahr";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Jahr eines Dokuments", () => {
  it("nimmt das Belegdatum, auch am Jahreswechsel", () => {
    expect(dokumentJahr({ datum: d("2025-12-31"), erstelltAm: new Date("2026-01-05T10:00:00Z") })).toMatchObject({
      jahre: [2025],
      quelle: "belegdatum",
      ohneBelegdatum: false,
    });
    expect(dokumentJahr({ datum: d("2026-01-01"), erstelltAm: new Date("2025-12-20T10:00:00Z") }).jahre).toEqual([2026]);
  });

  it("ohne Belegdatum: Tag des Hochladens in Berlin, gekennzeichnet", () => {
    // 31.12.2025 23:30 UTC ist in Berlin schon der 1.1.2026
    const j = dokumentJahr({ datum: null, erstelltAm: new Date("2025-12-31T23:30:00Z") });
    expect(j).toMatchObject({ jahre: [2026], quelle: "hochgeladen", ohneBelegdatum: true });
    expect(j.datum.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(dokumentJahr({ datum: null, erstelltAm: new Date("2025-12-31T22:59:00Z") }).jahre).toEqual([2025]);
  });

  it("Beleg einer Buchung gehört in die Jahre seiner Buchungen (Abflussprinzip)", () => {
    const j = dokumentJahr({ datum: d("2025-12-18"), erstelltAm: new Date(), buchungsDaten: [d("2026-01-04"), d("2026-02-04")] });
    expect(j).toMatchObject({ jahre: [2026], quelle: "buchung", ohneBelegdatum: false });
    expect(j.datum).toEqual(d("2025-12-18"));
  });

  it("Dokument einer Abrechnung: Abrechnungsjahr, zusätzlich die Jahre von Buchungen", () => {
    expect(dokumentJahr({ datum: d("2026-04-15"), erstelltAm: new Date(), abrechnungJahr: 2025 })).toMatchObject({ jahre: [2025], quelle: "abrechnung" });
    expect(dokumentJahr({ datum: null, erstelltAm: new Date(), abrechnungJahr: 2025, buchungsDaten: [d("2026-05-02")] }).jahre).toEqual([2025, 2026]);
  });

  it("Abrechnungszeitraum über den Jahreswechsel: es gilt das Abrechnungsjahr, sonst das Jahr des Endes", () => {
    expect(abrechnungsJahr({ jahr: 2025, zeitraumBis: d("2026-06-30") })).toBe(2025);
    expect(abrechnungsJahr({ jahr: null, zeitraumBis: d("2026-06-30") })).toBe(2026);
  });
});
