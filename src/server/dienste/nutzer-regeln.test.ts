import { describe, expect, it } from "vitest";
import {
  MELDUNG_ADMIN_EMAILS,
  MELDUNG_LETZTER_ADMIN,
  MELDUNG_SELBST_AUSSPERREN,
  MELDUNG_SELBST_HERABSTUFEN,
  pruefeAenderung,
  zaehleAdmins,
  type AenderungsEingabe,
} from "./nutzer-regeln";

const basis: AenderungsEingabe = {
  akteurEmail: "chef@example.com",
  zielEmail: "ziel@example.com",
  zielRolleVorher: "EDITOR",
  neueRolle: "VIEWER",
  adminEmails: ["chef@example.com"],
  anzahlAdmins: 2,
};

describe("pruefeAenderung", () => {
  it("erlaubt normale Änderungen und Aussperren", () => {
    expect(pruefeAenderung(basis)).toBeNull();
    expect(pruefeAenderung({ ...basis, neueRolle: null })).toBeNull();
    expect(pruefeAenderung({ ...basis, neueRolle: "ADMIN" })).toBeNull();
  });

  it("schützt Adressen aus ADMIN_EMAILS vor Herabstufen und Aussperren", () => {
    const ziel = { ...basis, zielEmail: "boss@example.com", adminEmails: ["chef@example.com", "boss@example.com"] };
    expect(pruefeAenderung({ ...ziel, zielRolleVorher: "ADMIN", neueRolle: "VIEWER" })).toBe(MELDUNG_ADMIN_EMAILS);
    expect(pruefeAenderung({ ...ziel, zielRolleVorher: "ADMIN", neueRolle: null })).toBe(MELDUNG_ADMIN_EMAILS);
    expect(pruefeAenderung({ ...ziel, zielRolleVorher: "ADMIN", neueRolle: "ADMIN" })).toBe(MELDUNG_ADMIN_EMAILS);
  });

  it("Selbstschutz: nicht selbst aussperren, nicht selbst herabstufen", () => {
    const selbst = { ...basis, akteurEmail: "ich@example.com", zielEmail: "ich@example.com", zielRolleVorher: "ADMIN" as const };
    expect(pruefeAenderung({ ...selbst, neueRolle: null })).toBe(MELDUNG_SELBST_AUSSPERREN);
    expect(pruefeAenderung({ ...selbst, neueRolle: "EDITOR" })).toBe(MELDUNG_SELBST_HERABSTUFEN);
    expect(pruefeAenderung({ ...selbst, neueRolle: "VIEWER" })).toBe(MELDUNG_SELBST_HERABSTUFEN);
    expect(pruefeAenderung({ ...selbst, neueRolle: "ADMIN" })).toBeNull();
  });

  it("es bleibt mindestens ein Administrator", () => {
    const letzter = { ...basis, adminEmails: [], zielRolleVorher: "ADMIN" as const, anzahlAdmins: 1 };
    expect(pruefeAenderung({ ...letzter, neueRolle: "EDITOR" })).toBe(MELDUNG_LETZTER_ADMIN);
    expect(pruefeAenderung({ ...letzter, neueRolle: null })).toBe(MELDUNG_LETZTER_ADMIN);
    expect(pruefeAenderung({ ...letzter, neueRolle: "ADMIN" })).toBeNull();
    expect(pruefeAenderung({ ...letzter, anzahlAdmins: 2, neueRolle: null })).toBeNull();
    // Wer nicht Admin ist, kann den letzten Admin nicht „verbrauchen“.
    expect(pruefeAenderung({ ...letzter, zielRolleVorher: "EDITOR", neueRolle: null })).toBeNull();
  });
});

describe("zaehleAdmins", () => {
  it("zählt die Vereinigung aus ADMIN_EMAILS und Admin-Einladungen", () => {
    expect(zaehleAdmins([], [])).toBe(0);
    expect(
      zaehleAdmins(
        ["a@x.de", "b@x.de"],
        [
          { email: "b@x.de", rolle: "ADMIN" },
          { email: "c@x.de", rolle: "ADMIN" },
          { email: "d@x.de", rolle: "EDITOR" },
        ],
      ),
    ).toBe(3);
  });
});
