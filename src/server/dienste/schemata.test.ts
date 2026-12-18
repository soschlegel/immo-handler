import { describe, expect, it } from "vitest";
import { RegelFehler } from "@/server/access/fehler";
import { pruefeLoeschbar } from "./gemeinsam";
import {
  feldFehlerAus,
  hausverwaltungSchema,
  mietverhaeltnisSchema,
  wohnobjektSchema,
  wohnungAendernSchema,
  wohnungSchema,
} from "./schemata";

function fehler(schema: { safeParse: (x: unknown) => { success: boolean; error?: unknown } }, eingabe: unknown) {
  const r = schema.safeParse(eingabe);
  if (r.success) return {};
  return feldFehlerAus(r.error as Parameters<typeof feldFehlerAus>[0]);
}

describe("hausverwaltungSchema", () => {
  it("Name ist Pflicht, leere Felder werden null", () => {
    expect(fehler(hausverwaltungSchema, {})).toEqual({ name: "Bitte einen Namen angeben." });
    expect(fehler(hausverwaltungSchema, { name: "   " })).toEqual({ name: "Bitte einen Namen angeben." });
    expect(hausverwaltungSchema.parse({ name: " HV Nord ", email: "", telefon: "  " })).toEqual({
      name: "HV Nord",
      ansprechpartner: null,
      email: null,
      telefon: null,
      anschrift: null,
      notiz: null,
    });
  });
  it("prüft E-Mail und Länge", () => {
    expect(fehler(hausverwaltungSchema, { name: "X", email: "kein-at" }).email).toMatch(/E-Mail/);
    expect(fehler(hausverwaltungSchema, { name: "x".repeat(201) }).name).toBe("Höchstens 200 Zeichen.");
  });
});

describe("wohnobjektSchema", () => {
  const gueltig = { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" };
  it("PLZ fünfstellig, Baujahr ganzzahlig", () => {
    expect(fehler(wohnobjektSchema, { ...gueltig, plz: "1234" }).plz).toMatch(/fünfstellig/);
    expect(fehler(wohnobjektSchema, { ...gueltig, baujahr: "19,5" }).baujahr).toMatch(/Jahr/);
    expect(fehler(wohnobjektSchema, { ...gueltig, baujahr: "999" }).baujahr).toMatch(/Jahr/);
    expect(wohnobjektSchema.parse({ ...gueltig, baujahr: "1998", hausverwaltungId: "" })).toMatchObject({
      baujahr: 1998,
      hausverwaltungId: null,
    });
  });
  it("meldet alle Pflichtfelder", () => {
    expect(Object.keys(fehler(wohnobjektSchema, {})).sort()).toEqual(["name", "ort", "plz", "strasse"]);
  });
});

describe("wohnungSchema", () => {
  it("wandelt Beträge, Datum und Dezimalzahlen", () => {
    const w = wohnungSchema.parse({
      bezeichnung: "WE 1",
      wohnflaecheQm: "65,25",
      zimmer: "2,5",
      kaufdatum: "2019-05-01",
      kaufpreis: "189.000",
    });
    expect(w).toMatchObject({ wohnflaecheQm: "65.25", zimmer: "2.5", kaufpreis: 18900000 });
    expect(w.kaufdatum?.toISOString()).toBe("2019-05-01T00:00:00.000Z");
  });
  it("Grenzfälle", () => {
    expect(fehler(wohnungSchema, { bezeichnung: "A", zimmer: "2,25" }).zimmer).toMatch(/3,5/);
    expect(fehler(wohnungSchema, { bezeichnung: "A", kaufpreis: "12,345" }).kaufpreis).toMatch(/Betrag/);
    expect(fehler(wohnungSchema, { bezeichnung: "A", kaufdatum: "2023-02-30" }).kaufdatum).toMatch(/Datum/);
    expect(fehler(wohnungSchema, { bezeichnung: "A", wohnflaecheQm: "-3" }).wohnflaecheQm).toBeDefined();
  });
  it("Ändern übernimmt nur übergebene Felder", () => {
    expect(wohnungAendernSchema.parse({ kaufpreis: "100", notar: "" })).toEqual({ kaufpreis: 10000, notar: null });
  });
});

describe("mietverhaeltnisSchema", () => {
  const gueltig = { beginn: "2024-01-01", kaltmiete: "850", mieter: [{ name: "Erika" }] };
  it("gültige Eingabe", () => {
    const mv = mietverhaeltnisSchema.parse({ ...gueltig, ende: "", kaution: "2.550" });
    expect(mv).toMatchObject({ kaltmiete: 85000, kaution: 255000, ende: null, nebenkostenVorauszahlung: null });
    expect(mv.mieter).toEqual([{ id: null, name: "Erika", email: null, telefon: null }]);
  });
  it("Ende vor Beginn ist ungültig, gleicher Tag gültig", () => {
    expect(fehler(mietverhaeltnisSchema, { ...gueltig, ende: "2023-12-31" })).toEqual({
      ende: "Das Ende darf nicht vor dem Beginn liegen.",
    });
    expect(mietverhaeltnisSchema.safeParse({ ...gueltig, ende: "2024-01-01" }).success).toBe(true);
  });
  it("mindestens ein Mieter, Mieter mit Namen", () => {
    expect(fehler(mietverhaeltnisSchema, { ...gueltig, mieter: [] }).mieter).toBe("Mindestens ein Mieter ist nötig.");
    expect(fehler(mietverhaeltnisSchema, { ...gueltig, mieter: undefined }).mieter).toBe(
      "Mindestens ein Mieter ist nötig.",
    );
    expect(fehler(mietverhaeltnisSchema, { ...gueltig, mieter: [{ name: "" }] })["mieter.0.name"]).toMatch(/Namen/);
  });
  it("Pflichtfelder und Beträge", () => {
    expect(fehler(mietverhaeltnisSchema, { mieter: [{ name: "x" }] })).toMatchObject({
      beginn: "Bitte den Beginn angeben.",
      kaltmiete: "Bitte die Kaltmiete angeben.",
    });
    expect(fehler(mietverhaeltnisSchema, { ...gueltig, kaltmiete: "-1" }).kaltmiete).toMatch(/Betrag/);
  });
});

describe("pruefeLoeschbar", () => {
  it("lässt durch, wenn nichts daran hängt", () => {
    expect(() => pruefeLoeschbar("Das Wohnobjekt", [[0, "Wohnung", "Wohnungen"]])).not.toThrow();
  });
  it("nennt, was noch daran hängt", () => {
    expect(() =>
      pruefeLoeschbar("Das Wohnobjekt", [
        [2, "Wohnung", "Wohnungen"],
        [0, "Dokument", "Dokumente"],
        [1, "E-Mail", "E-Mails"],
      ]),
    ).toThrow(new RegelFehler("Das Wohnobjekt kann nicht gelöscht werden: Es hängen noch 2 Wohnungen und 1 E-Mail daran."));
    expect(() => pruefeLoeschbar("Die Wohnung", [[1, "Mietverhältnis", "Mietverhältnisse"]])).toThrow(
      "Die Wohnung kann nicht gelöscht werden: Es hängt noch 1 Mietverhältnis daran.",
    );
  });
});
