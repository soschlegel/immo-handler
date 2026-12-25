import { describe, expect, it } from "vitest";
import { kontaktSchema, MELDUNG_GEWERK_ROLLE, MELDUNG_NAME_ODER_FIRMA } from "./kontakt-schemata";
import { feldFehlerAus } from "./schemata";

function fehler(eingabe: unknown) {
  const r = kontaktSchema.safeParse(eingabe);
  return r.success ? {} : feldFehlerAus(r.error);
}

describe("kontaktSchema", () => {
  it("leere Felder werden null; Texte getrimmt", () => {
    expect(kontaktSchema.parse({ rolle: "HAUSMEISTER", name: " Klaus Kehr ", email: "", telefon: "  " })).toEqual({
      rolle: "HAUSMEISTER",
      bezeichnung: null,
      name: "Klaus Kehr",
      firma: null,
      email: null,
      telefon: null,
      mobil: null,
      anschrift: null,
      notiz: null,
      gewerke: [],
      bevorzugt: false,
    });
  });

  it("Rolle ist Pflicht und muss bekannt sein", () => {
    expect(fehler({ name: "X" }).rolle).toBe("Bitte eine Rolle wählen.");
    expect(fehler({ rolle: "", name: "X" }).rolle).toBe("Bitte eine Rolle wählen.");
    expect(fehler({ rolle: "CHEF", name: "X" }).rolle).toBe("Bitte eine Rolle wählen.");
    expect(fehler({ rolle: "hausmeister", name: "X" }).rolle).toBe("Bitte eine Rolle wählen.");
  });

  it("mindestens Name oder Firma; nur Firma speichert leeren Namen", () => {
    expect(fehler({ rolle: "SONSTIGE" })).toEqual({ name: MELDUNG_NAME_ODER_FIRMA });
    expect(fehler({ rolle: "SONSTIGE", name: "  ", firma: "" })).toEqual({ name: MELDUNG_NAME_ODER_FIRMA });
    expect(kontaktSchema.parse({ rolle: "VERSORGER", firma: "Stadtwerke" })).toMatchObject({ name: "", firma: "Stadtwerke" });
  });

  it("Gewerke: Ankreuzfelder oder Liste, ohne Doppelte in fester Reihenfolge; nur bei Handwerker und Versorger", () => {
    const basis = { rolle: "HANDWERKER", name: "X" };
    expect(kontaktSchema.parse({ ...basis, gewerke: [{ wert: "MALER" }, { wert: "ELEKTRO" }, { wert: "MALER" }], bevorzugt: "ja" })).toMatchObject({ gewerke: ["ELEKTRO", "MALER"], bevorzugt: true });
    expect(kontaktSchema.parse({ ...basis, gewerke: ["DACH"] }).gewerke).toEqual(["DACH"]);
    expect(kontaktSchema.parse({ ...basis, gewerke: null }).gewerke).toEqual([]);
    expect(Object.keys(fehler({ ...basis, gewerke: ["BAECKER"] }))).toEqual(["gewerke.0"]);
    expect(fehler({ ...basis, gewerke: "MALER" }).gewerke).toMatch(/Liste/);
    expect(fehler({ rolle: "HAUSMEISTER", name: "X", gewerke: ["DACH"] })).toEqual({ gewerke: MELDUNG_GEWERK_ROLLE });
    expect(fehler({ rolle: "BUERGE", name: "X", bevorzugt: true })).toEqual({ gewerke: MELDUNG_GEWERK_ROLLE });
    expect(fehler({ rolle: "HAUSMEISTER", name: "X", gewerke: [], bevorzugt: "nein" })).toEqual({});
  });

  it("prüft E-Mail-Format", () => {
    expect(fehler({ rolle: "SONSTIGE", name: "X", email: "kein-at" }).email).toMatch(/E-Mail/);
    expect(fehler({ rolle: "SONSTIGE", name: "X", email: "a@b" }).email).toMatch(/E-Mail/);
    expect(fehler({ rolle: "SONSTIGE", name: "X", email: "a b@c.de" }).email).toMatch(/E-Mail/);
    expect(kontaktSchema.parse({ rolle: "SONSTIGE", name: "X", email: " a@b.de " }).email).toBe("a@b.de");
  });

  it("prüft Längen an den Grenzen", () => {
    const basis = { rolle: "SONSTIGE", name: "X" };
    expect(fehler({ ...basis, name: "x".repeat(200) })).toEqual({});
    expect(fehler({ ...basis, name: "x".repeat(201) }).name).toBe("Höchstens 200 Zeichen.");
    expect(fehler({ ...basis, firma: "x".repeat(201) }).firma).toBe("Höchstens 200 Zeichen.");
    expect(fehler({ ...basis, bezeichnung: "x".repeat(201) }).bezeichnung).toBe("Höchstens 200 Zeichen.");
    expect(fehler({ ...basis, telefon: "1".repeat(50) })).toEqual({});
    expect(fehler({ ...basis, telefon: "1".repeat(51) }).telefon).toBe("Höchstens 50 Zeichen.");
    expect(fehler({ ...basis, mobil: "1".repeat(51) }).mobil).toBe("Höchstens 50 Zeichen.");
    expect(fehler({ ...basis, anschrift: "x".repeat(501) }).anschrift).toBe("Höchstens 500 Zeichen.");
    expect(fehler({ ...basis, notiz: "x".repeat(2000) })).toEqual({});
    expect(fehler({ ...basis, notiz: "x".repeat(2001) }).notiz).toBe("Höchstens 2000 Zeichen.");
  });

  it("falsche Typen und unbekannte Felder (Ort) werden nicht übernommen", () => {
    expect(fehler({ rolle: "SONSTIGE", name: 42 }).name).toBeTruthy();
    const d = kontaktSchema.parse({ rolle: "SONSTIGE", name: "X", wohnobjektId: "w1", mietverhaeltnisId: "m1", id: "k1" });
    expect(d).not.toHaveProperty("wohnobjektId");
    expect(d).not.toHaveProperty("mietverhaeltnisId");
    expect(d).not.toHaveProperty("id");
  });
});
