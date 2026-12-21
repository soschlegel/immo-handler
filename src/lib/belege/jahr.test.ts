import { describe, expect, it } from "vitest";
import { abrechnungJahre, abrechnungsJahr, buchungJahr, dokumentJahr } from "./jahr";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Jahr eines Dokuments", () => {
  it("nimmt das Belegdatum, auch am Jahreswechsel (beide Sichten)", () => {
    for (const sicht of ["steuerlich", "angefallen"] as const) {
      expect(dokumentJahr({ datum: d("2025-12-31"), erstelltAm: new Date("2026-01-05T10:00:00Z") }, sicht)).toMatchObject({
        jahre: [2025],
        quelle: "belegdatum",
        ohneBelegdatum: false,
      });
      expect(dokumentJahr({ datum: d("2026-01-01"), erstelltAm: new Date("2025-12-20T10:00:00Z") }, sicht).jahre).toEqual([2026]);
    }
  });

  it("ohne Belegdatum: Tag des Hochladens in Berlin, gekennzeichnet", () => {
    // 31.12.2025 23:30 UTC ist in Berlin schon der 1.1.2026
    const j = dokumentJahr({ datum: null, erstelltAm: new Date("2025-12-31T23:30:00Z") }, "steuerlich");
    expect(j).toMatchObject({ jahre: [2026], quelle: "hochgeladen", ohneBelegdatum: true });
    expect(j.datum.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(dokumentJahr({ datum: null, erstelltAm: new Date("2025-12-31T22:59:00Z") }, "angefallen").jahre).toEqual([2025]);
  });

  it("Rechnung Dezember, Zahlung Januar: steuerlich im Jahr der Zahlung, angefallen im Jahr des Belegs", () => {
    const r = { datum: d("2025-12-18"), erstelltAm: new Date(), buchungsDaten: [d("2026-01-04")] };
    expect(dokumentJahr(r, "steuerlich")).toMatchObject({ jahre: [2026], quelle: "buchung" });
    expect(dokumentJahr(r, "angefallen")).toMatchObject({ jahre: [2025], quelle: "belegdatum" });
  });

  it("Beleg mit zwei Buchungen in verschiedenen Jahren: steuerlich in beiden, angefallen in genau einem", () => {
    const r = { datum: d("2025-11-01"), erstelltAm: new Date(), buchungsDaten: [d("2026-02-04"), d("2025-12-01")] };
    expect(dokumentJahr(r, "steuerlich").jahre).toEqual([2025, 2026]);
    expect(dokumentJahr(r, "angefallen").jahre).toEqual([2025]);
  });

  it("Dokument ohne Belegdatum mit Buchung: angefallen im Jahr der frühesten Buchung, gekennzeichnet", () => {
    const r = { datum: null, erstelltAm: new Date("2026-06-01T10:00:00Z"), buchungsDaten: [d("2025-03-01"), d("2026-01-01")] };
    expect(dokumentJahr(r, "angefallen")).toMatchObject({ jahre: [2025], quelle: "buchung", ohneBelegdatum: true });
    expect(dokumentJahr(r, "steuerlich").jahre).toEqual([2025, 2026]);
  });

  it("Rechnung ohne Zahlung: in beiden Sichten im Jahr des Belegdatums", () => {
    const r = { datum: d("2025-09-09"), erstelltAm: new Date() };
    expect(dokumentJahr(r, "steuerlich")).toMatchObject({ jahre: [2025], quelle: "belegdatum" });
    expect(dokumentJahr(r, "angefallen")).toMatchObject({ jahre: [2025], quelle: "belegdatum" });
  });

  it("Dokument einer Abrechnung: angefallen nur im Abrechnungsjahr, steuerlich zusätzlich in den Jahren seiner Buchungen", () => {
    const a = { datum: d("2026-04-15"), erstelltAm: new Date(), abrechnungJahr: 2025, buchungsDaten: [d("2026-03-15")] };
    expect(dokumentJahr(a, "angefallen")).toMatchObject({ jahre: [2025], quelle: "abrechnung" });
    expect(dokumentJahr(a, "steuerlich")).toMatchObject({ jahre: [2025, 2026], quelle: "abrechnung" });
    expect(dokumentJahr({ ...a, buchungsDaten: [] }, "steuerlich").jahre).toEqual([2025]);
  });

  it("Abrechnungszeitraum über den Jahreswechsel: es gilt das Abrechnungsjahr, sonst das Jahr des Endes", () => {
    expect(abrechnungsJahr({ jahr: 2025, zeitraumBis: d("2026-06-30") })).toBe(2025);
    expect(abrechnungsJahr({ jahr: null, zeitraumBis: d("2026-06-30") })).toBe(2026);
  });
});

describe("Jahr einer Buchung", () => {
  it("steuerlich immer das Jahr der Zahlung", () => {
    expect(buchungJahr({ datum: d("2026-01-04"), beleg: { datum: d("2025-12-18"), abrechnungJahr: null } }, "steuerlich")).toEqual({ jahr: 2026, nach: "zahlung" });
    expect(buchungJahr({ datum: d("2026-03-15"), beleg: { datum: d("2026-02-01"), abrechnungJahr: 2025 } }, "steuerlich")).toEqual({ jahr: 2026, nach: "zahlung" });
  });

  it("angefallen: Jahr des Belegs bzw. der Abrechnung; ohne Beleg oder Belegdatum das Jahr der Zahlung", () => {
    expect(buchungJahr({ datum: d("2026-01-04"), beleg: { datum: d("2025-12-18"), abrechnungJahr: null } }, "angefallen")).toEqual({ jahr: 2025, nach: "beleg" });
    expect(buchungJahr({ datum: d("2026-03-15"), beleg: { datum: d("2026-02-01"), abrechnungJahr: 2025 } }, "angefallen")).toEqual({ jahr: 2025, nach: "abrechnung" });
    expect(buchungJahr({ datum: d("2026-03-15"), beleg: null }, "angefallen")).toEqual({ jahr: 2026, nach: "zahlung" });
    expect(buchungJahr({ datum: d("2026-03-15"), beleg: { datum: null, abrechnungJahr: null } }, "angefallen")).toEqual({ jahr: 2026, nach: "zahlung" });
  });
});

describe("Jahre einer Abrechnung", () => {
  it("angefallen nur das Abrechnungsjahr; steuerlich zusätzlich die Jahre der Zahlungen", () => {
    const a = { jahr: 2025, zahlungen: [{ datum: d("2026-03-15") }] };
    expect(abrechnungJahre(a, "angefallen")).toEqual([2025]);
    expect(abrechnungJahre(a, "steuerlich")).toEqual([2025, 2026]);
    expect(abrechnungJahre({ jahr: 2025, zahlungen: [] }, "steuerlich")).toEqual([2025]);
  });
});
