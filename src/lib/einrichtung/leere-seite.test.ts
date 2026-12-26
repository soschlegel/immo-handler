import { describe, expect, it } from "vitest";
import { ersteSchritte } from "./erste-schritte";
import { leereSeite, ohneAnlegenText, type StartLage } from "./leere-seite";

const lage = (anlegen: StartLage["anlegen"], p: { objekt?: boolean; einheit?: boolean; eingeschraenkt?: boolean } = {}): StartLage => ({
  anlegen,
  eingeschraenkt: p.eingeschraenkt ?? false,
  schritte: ersteSchritte({ objektId: p.objekt ? "o1" : null, wohnungId: p.einheit ? "w1" : null, selbstnutzung: false, mietverhaeltnisId: null, mietzahlung: false }).schritte,
});

describe("Leere Seiten (Paket „einstieg2“)", () => {
  it("ohne Recht zum Anlegen und ohne Objekt: dieselbe Erklärung wie die Übersicht, mit wer es behebt", () => {
    const ohne = leereSeite(lage("ohne-eigentuemer", { eingeschraenkt: true }), null);
    expect(ohne.art).toBe("ohne-anlegen");
    expect(ohne.art === "ohne-anlegen" && ohne.text).toContain("für einen Eigentümer handeln");
    expect(ohne.art === "ohne-anlegen" && ohne.text).toContain("Administrator");
    expect(leereSeite(lage("nur-lesen", { eingeschraenkt: true }), "objekt")).toMatchObject({ art: "ohne-anlegen", text: expect.stringContaining("freigibt") });
    expect(ohneAnlegenText({ anlegen: "nur-lesen", eingeschraenkt: false })).toContain("mit Schreibrecht");
    expect(ohneAnlegenText({ anlegen: "ja", eingeschraenkt: true })).toBeNull();
  });

  it("Reihenfolge: Einheiten brauchen ein Objekt, Mietverhältnisse eine Einheit (mit Link)", () => {
    expect(leereSeite(lage("ja"), "objekt")).toMatchObject({ art: "voraussetzung", href: "/wohnobjekte", text: expect.stringContaining("Erst ein Wohnobjekt anlegen") });
    expect(leereSeite(lage("ja"), "einheit")).toMatchObject({ art: "voraussetzung", href: "/wohnobjekte" });
    expect(leereSeite(lage("ja", { objekt: true }), "einheit")).toMatchObject({ art: "voraussetzung", href: "/wohnobjekte/o1?reiter=einheiten", text: expect.stringContaining("Erst eine Einheit") });
  });

  it("Voraussetzung erfüllt oder keine: eigener Text der Seite", () => {
    expect(leereSeite(lage("ja"), null)).toEqual({ art: "eigene" });
    expect(leereSeite(lage("ja", { objekt: true }), "objekt")).toEqual({ art: "eigene" });
    expect(leereSeite(lage("ja", { objekt: true, einheit: true }), "einheit")).toEqual({ art: "eigene" });
    // Lesen mit Objekt und Einheit: eigener Text (ohne Knopf, den gibt die Seite nur mit Recht)
    expect(leereSeite(lage("nur-lesen", { objekt: true, einheit: true }), "einheit")).toEqual({ art: "eigene" });
    // Lesen mit Objekt, aber ohne Einheit: Erklärung statt „Erst eine Einheit anlegen“
    expect(leereSeite(lage("nur-lesen", { objekt: true }), "einheit").art).toBe("ohne-anlegen");
  });
});
