import { describe, expect, it } from "vitest";
import {
  darfLesen,
  darfSchreiben,
  darfUnterangabeLoeschen,
  darfVerwalten,
  hatMindestens,
  istMieter,
  istRolle,
  minimaleRolle,
  rolleAusScope,
  rollenRang,
  wirksameRolle,
  ROLLEN,
  VERWALTER_ROLLEN,
  type Akteur,
  type KeyScope,
  type Rolle,
} from "./regeln";

const nutzer = (rolle: Rolle) => ({ id: "n1", email: "a@example.com", name: null, rolle, eingeschraenkt: false });
const sitzung = (rolle: Rolle): Akteur => ({ art: "sitzung", nutzer: nutzer(rolle) });
const key = (rolle: Rolle, scope: KeyScope): Akteur => ({
  art: "key",
  nutzer: nutzer(rolle),
  scope,
  keyPraefix: "immo_abc",
});

describe("Rollenordnung", () => {
  it("ist aufsteigend MIETER < VIEWER < EDITOR < ADMIN", () => {
    expect(rollenRang("MIETER")).toBeLessThan(rollenRang("VIEWER"));
    expect(rollenRang("VIEWER")).toBeLessThan(rollenRang("EDITOR"));
    expect(rollenRang("EDITOR")).toBeLessThan(rollenRang("ADMIN"));
  });

  it("hatMindestens vergleicht nach Rang", () => {
    for (const a of ROLLEN) {
      for (const b of ROLLEN) {
        expect(hatMindestens(a, b)).toBe(rollenRang(a) >= rollenRang(b));
      }
    }
  });

  it("minimaleRolle liefert die niedrigere", () => {
    expect(minimaleRolle("ADMIN", "VIEWER")).toBe("VIEWER");
    expect(minimaleRolle("EDITOR", "ADMIN")).toBe("EDITOR");
    expect(minimaleRolle("EDITOR", "EDITOR")).toBe("EDITOR");
  });

  it("istRolle erkennt nur gültige Rollen", () => {
    expect(istRolle("ADMIN")).toBe(true);
    expect(istRolle("admin")).toBe(false);
    expect(istRolle(undefined)).toBe(false);
  });
});

describe("wirksameRolle", () => {
  it("entspricht bei Sitzung der Nutzerrolle", () => {
    for (const r of ROLLEN) expect(wirksameRolle(sitzung(r))).toBe(r);
  });

  it("ist bei Key das Minimum aus Nutzerrolle und Scope", () => {
    expect(rolleAusScope("READ")).toBe("VIEWER");
    expect(rolleAusScope("WRITE")).toBe("EDITOR");
    expect(wirksameRolle(key("ADMIN", "READ"))).toBe("VIEWER");
    expect(wirksameRolle(key("ADMIN", "WRITE"))).toBe("EDITOR");
    expect(wirksameRolle(key("EDITOR", "WRITE"))).toBe("EDITOR");
    expect(wirksameRolle(key("VIEWER", "WRITE"))).toBe("VIEWER");
    expect(wirksameRolle(key("EDITOR", "READ"))).toBe("VIEWER");
  });
});

describe("darfLesen / darfSchreiben / darfVerwalten", () => {
  const faelle: [string, Akteur, boolean, boolean, boolean][] = [
    ["Sitzung VIEWER", sitzung("VIEWER"), true, false, false],
    ["Sitzung EDITOR", sitzung("EDITOR"), true, true, false],
    ["Sitzung ADMIN", sitzung("ADMIN"), true, true, true],
    ["Key READ, ADMIN", key("ADMIN", "READ"), true, false, false],
    ["Key WRITE, ADMIN", key("ADMIN", "WRITE"), true, true, false],
    ["Key WRITE, VIEWER", key("VIEWER", "WRITE"), true, false, false],
    ["Key WRITE, EDITOR", key("EDITOR", "WRITE"), true, true, false],
    ["Sitzung MIETER", sitzung("MIETER"), false, false, false],
    ["Key READ, MIETER", key("MIETER", "READ"), false, false, false],
    ["Key WRITE, MIETER", key("MIETER", "WRITE"), false, false, false],
  ];

  it.each(faelle)("%s", (_name, akteur, lesen, schreiben, verwalten) => {
    expect(darfLesen(akteur)).toBe(lesen);
    expect(darfSchreiben(akteur)).toBe(schreiben);
    expect(darfVerwalten(akteur)).toBe(verwalten);
  });
});

describe("MIETER", () => {
  it("darf in der Verwaltung nichts: weder lesen, schreiben, verwalten noch Unterangaben löschen", () => {
    for (const a of [sitzung("MIETER"), key("MIETER", "WRITE"), key("MIETER", "READ")]) {
      expect(darfLesen(a)).toBe(false);
      expect(darfSchreiben(a)).toBe(false);
      expect(darfVerwalten(a)).toBe(false);
      expect(darfUnterangabeLoeschen(a)).toBe(false);
      expect(wirksameRolle(a)).toBe("MIETER");
    }
  });

  it("istMieter erkennt nur die Rolle MIETER; VERWALTER_ROLLEN enthält sie nicht", () => {
    expect(istMieter(sitzung("MIETER"))).toBe(true);
    for (const r of VERWALTER_ROLLEN) expect(istMieter(sitzung(r))).toBe(false);
    expect((VERWALTER_ROLLEN as readonly string[]).includes("MIETER")).toBe(false);
    expect(istRolle("MIETER")).toBe(true);
    expect(minimaleRolle("ADMIN", "MIETER")).toBe("MIETER");
  });
});

describe("darfUnterangabeLoeschen (z. B. Kontakt)", () => {
  it("ab EDITOR über die Sitzung, nie über Keys", () => {
    expect(darfUnterangabeLoeschen(sitzung("VIEWER"))).toBe(false);
    expect(darfUnterangabeLoeschen(sitzung("EDITOR"))).toBe(true);
    expect(darfUnterangabeLoeschen(sitzung("ADMIN"))).toBe(true);
    expect(darfUnterangabeLoeschen(key("ADMIN", "WRITE"))).toBe(false);
    expect(darfUnterangabeLoeschen(key("EDITOR", "WRITE"))).toBe(false);
    expect(darfUnterangabeLoeschen(key("ADMIN", "READ"))).toBe(false);
  });
});
