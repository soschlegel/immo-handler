import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MV_ABSCHNITTE, MV_REITER, MV_REITER_TITEL, MV_SEITE, mvAbschnittHref, mvReiterHref } from "./mietverhaeltnis-reiter";

const wahl = (reiter?: string | string[], formular?: string) => MV_SEITE.waehle(reiter, { formular });

describe("Reiter am Mietverhältnis", () => {
  it("offener Reiter aus der Adresse; Unbekanntes führt zur Übersicht", () => {
    expect(wahl("geld")).toEqual({ reiter: "geld", abschnitt: null, umleiten: false });
    for (const roh of [undefined, "", "uebersicht", "quatsch", "toString"]) expect(wahl(roh)).toEqual({ reiter: "uebersicht", abschnitt: null, umleiten: false });
    expect(wahl(["vertrag", "geld"]).reiter).toBe("vertrag");
  });

  it("jeder Reiter außer der Übersicht hat einen Abschnitt, höchstens sechs Reiter", () => {
    const mitInhalt = new Set<string>(Object.values(MV_ABSCHNITTE));
    expect(MV_REITER.filter((r) => r !== "uebersicht" && !mitInhalt.has(r))).toEqual([]);
    expect(MV_REITER.length).toBeLessThanOrEqual(6);
    expect(Object.keys(MV_REITER_TITEL)).toEqual([...MV_REITER]);
  });

  it("frühere Anker der langen Seite", () => {
    const ziel = (a: string) => {
      const x = MV_SEITE.abschnittZuAnker(a);
      return x && mvAbschnittHref("m", x);
    };
    expect(ziel("#mietkonto-titel")).toBe("/mietverhaeltnisse/m?reiter=geld#mietkonto");
    expect(ziel("#kaution-titel")).toBe("/mietverhaeltnisse/m?reiter=geld#kaution");
    expect(ziel("#mahnungen-titel")).toBe("/mietverhaeltnisse/m?reiter=geld#mahnungen");
    expect(ziel("#mietanpassung-titel")).toBe("/mietverhaeltnisse/m?reiter=geld#mietanpassung");
    expect(ziel("#mietvertrag-titel")).toBe("/mietverhaeltnisse/m?reiter=vertrag#mietvertrag");
    expect(ziel("#kuendigung")).toBe("/mietverhaeltnisse/m?reiter=vertrag#kuendigung");
    expect(ziel("#aufhebung-titel")).toBe("/mietverhaeltnisse/m?reiter=vertrag#kuendigung");
    expect(ziel("#abrechnungen-titel")).toBe("/mietverhaeltnisse/m?reiter=abrechnungen#abrechnungen");
    expect(ziel("#schaeden-cmy4ou77v")).toBe("/mietverhaeltnisse/m?reiter=vorgaenge#schaeden");
    for (const a of ["", "#", "#kontakte", "#constructor"]) expect(ziel(a)).toBeNull();
  });

  it("Formular-Adressen ohne Reiter öffnen den Reiter mit dem Knopf und behalten das Formular", () => {
    const w = wahl(undefined, "mietstufe:abc");
    expect(w).toEqual({ reiter: "geld", abschnitt: "miete", umleiten: true });
    expect(MV_SEITE.umleitung("m", { formular: "mietstufe:abc", mehr: "1" }, w)).toBe("/mietverhaeltnisse/m?formular=mietstufe%3Aabc&mehr=1&reiter=geld#miete");
    expect(wahl(undefined, "kautionsbewegung-neu").abschnitt).toBe("kaution");
    expect(wahl(undefined, "auszug-aufgaben").abschnitt).toBe("kuendigung");
    expect(wahl(undefined, "kontakt:x").umleiten).toBe(false);
    // Steht der Reiter dabei, gilt er.
    expect(wahl("dokumente", "mietstufe-neu").umleiten).toBe(false);
  });

  it("jedes Formular mit Adresse in den Bereichen des Mietverhältnisses hat seinen Abschnitt", () => {
    const ordner = ["aufhebung", "kaution", "kuendigung", "mieterhoehung", "mietkonto", "mietvertrag", "uebergabe", "wohnungsgeber"];
    const namen = ordner.flatMap((o) =>
      readdirSync(join("src/components", o))
        .filter((f) => f.endsWith(".tsx"))
        // adresse="x-neu" und die Namen in adresse={…}, z. B. formularName("x", id)
        .flatMap((f) => [...readFileSync(join("src/components", o, f), "utf8").matchAll(/adresse=("[^"]+"|\{[^}]+\})/g)].flatMap((m) => [...m[1].matchAll(/"([a-z-]+)"/g)].map((n) => n[1]))),
    );
    expect(namen).toContain("mietstufe-neu");
    expect(namen.filter((n) => MV_SEITE.abschnittZuFormular(n) === null)).toEqual([]);
  });

  it("Adressen", () => {
    expect(mvReiterHref("m", "uebersicht")).toBe("/mietverhaeltnisse/m");
    expect(mvReiterHref("m", "dokumente")).toBe("/mietverhaeltnisse/m?reiter=dokumente");
  });
});
