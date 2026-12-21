import { describe, expect, it } from "vitest";
import { parseAdminEmails, pruefeFreischaltung } from "./freischaltung";

describe("parseAdminEmails", () => {
  it("trennt, trimmt, normalisiert und entfernt Leeres und Doppeltes", () => {
    expect(parseAdminEmails(" Anna@Example.com, ,bob@example.com,anna@example.com ,kein-at")).toEqual([
      "anna@example.com",
      "bob@example.com",
    ]);
  });

  it("liefert eine leere Liste ohne Wert", () => {
    expect(parseAdminEmails(undefined)).toEqual([]);
    expect(parseAdminEmails("")).toEqual([]);
  });
});

describe("pruefeFreischaltung", () => {
  const admins = ["admin@example.com"];

  it("lehnt ohne E-Mail ab", () => {
    expect(
      pruefeFreischaltung({ email: null, emailVerifiziert: true, adminEmails: admins, einladungRolle: null }),
    ).toEqual({ erlaubt: false, grund: "keine-email" });
  });

  it("lehnt unverifizierte Adressen ab, auch Admins", () => {
    expect(
      pruefeFreischaltung({
        email: "admin@example.com",
        emailVerifiziert: false,
        adminEmails: admins,
        einladungRolle: null,
      }),
    ).toEqual({ erlaubt: false, grund: "nicht-verifiziert" });
  });

  it("gibt ADMIN für Adressen aus ADMIN_EMAILS, unabhängig von Groß-/Kleinschreibung", () => {
    expect(
      pruefeFreischaltung({
        email: " Admin@Example.COM ",
        emailVerifiziert: true,
        adminEmails: admins,
        einladungRolle: "VIEWER",
      }),
    ).toEqual({ erlaubt: true, email: "admin@example.com", rolle: "ADMIN", eingeschraenkt: false });
  });

  it("übernimmt die Rolle aus der Einladung", () => {
    expect(
      pruefeFreischaltung({
        email: "gast@example.com",
        emailVerifiziert: true,
        adminEmails: admins,
        einladungRolle: "EDITOR",
      }),
    ).toEqual({ erlaubt: true, email: "gast@example.com", rolle: "EDITOR", eingeschraenkt: false });
  });

  it("lehnt Adressen ohne Einladung ab", () => {
    expect(
      pruefeFreischaltung({
        email: "fremd@example.com",
        emailVerifiziert: true,
        adminEmails: admins,
        einladungRolle: null,
      }),
    ).toEqual({ erlaubt: false, grund: "nicht-freigeschaltet" });
  });
});
