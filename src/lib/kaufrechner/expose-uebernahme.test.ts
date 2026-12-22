import { describe, expect, it } from "vitest";
import { anzahlAngaben, exposeDatenSchema, leseExposeDaten, type ExposeDaten } from "./expose-daten";
import { planeUebernahme, pruefZeilen, VORLAEUFIG, type StandUebernahme } from "./expose-uebernahme";

const DATEN: ExposeDaten = {
  bezeichnung: "3-Zimmer-Wohnung am Park",
  strasse: "Parkweg 3",
  plz: "04109",
  ort: "Leipzig",
  bundesland: "SN",
  art: "WOHNUNG",
  baujahr: 1995,
  wohnflaecheQm: 72.5,
  zimmer: 3,
  lage: "2. OG",
  kaufpreisCent: 24_900_000,
  provisionBp: 357,
  hausgeldMonatCent: 32_000,
  vermietet: true,
  kaltmieteMonatCent: 65_000,
  energieausweisArt: "VERBRAUCH",
  energieKennwert: 112.4,
  energieEffizienzklasse: "D",
  energietraeger: "Fernwärme",
  ruecklageCent: 4_500_000,
  zustand: ["Bad 2019 saniert", "Fenster 2008"],
  anbieterName: "Maria Makler",
  anbieterEmail: "maria@example.com",
  fundstellen: { kaufpreisCent: "Kaufpreis: 249.000 €", wohnflaecheQm: "Wohnfläche ca. 72,5 m²" },
};

const LEER: StandUebernahme = {
  objekt: { ...VORLAEUFIG, bundesland: null, baujahr: null, angebotspreisCent: null, notiz: null },
  einheit: { art: "WOHNUNG", wohnflaecheQm: null, grundstuecksflaecheQm: null, zimmer: null, lage: null },
  energieausweisVorhanden: false,
  szenario: { kaufpreisCent: 0, maklerBp: 0, kaltmieteMonatCent: 0, nichtUmlagefaehigMonatCent: 0, kostenMonatCent: 0, vermietetBeiKauf: false },
  kontakte: [],
};

describe("Exposé-Daten (Schema)", () => {
  it("prüft streng beim Eintragen: unbekannte Felder, falsche Werte, lange Fundstellen", () => {
    expect(exposeDatenSchema.safeParse(DATEN).success).toBe(true);
    expect(exposeDatenSchema.safeParse({ preis: 1 }).success).toBe(false);
    expect(exposeDatenSchema.safeParse({ kaufpreisCent: 12.5 }).success).toBe(false);
    expect(exposeDatenSchema.safeParse({ wohnflaecheQm: 72.555 }).success).toBe(false);
    expect(exposeDatenSchema.safeParse({ bundesland: "XX" }).success).toBe(false);
    expect(exposeDatenSchema.safeParse({ fundstellen: { kaufpreisCent: "x".repeat(121) } }).success).toBe(false);
    expect(exposeDatenSchema.safeParse({ fundstellen: { unbekannt: "x" } }).success).toBe(false);
  });

  it("liest gespeicherte Daten nachsichtig (ungültige Felder fallen weg)", () => {
    const d = leseExposeDaten({ kaufpreisCent: 100, plz: "1234", zimmer: "drei", fundstellen: { kaufpreisCent: "Preis", plz: 3, fremd: "x" } });
    expect(d).toEqual({ kaufpreisCent: 100, fundstellen: { kaufpreisCent: "Preis" } });
    expect(leseExposeDaten(null)).toEqual({});
    expect(anzahlAngaben(DATEN)).toBe(23);
  });
});

describe("Prüf-Dialog und Übernahme", () => {
  it("bei leerem Kandidaten ist alles vorangekreuzt (außer Gleichem); Fundstellen stehen an der Zeile", () => {
    const zeilen = pruefZeilen(DATEN, LEER, "21.12.2026");
    expect(zeilen.filter((z) => !z.vorgabe).map((z) => z.schluessel)).toEqual(["art"]);
    expect(zeilen.find((z) => z.schluessel === "art")?.gleich).toBe(true);
    expect(zeilen.find((z) => z.schluessel === "kaufpreis")).toMatchObject({ vorschlag: "249.000,00\u00a0€", heute: null, fundstelle: "Kaufpreis: 249.000 €" });
    expect(zeilen.find((z) => z.schluessel === "wohnflaeche")?.fundstelle).toBe("Wohnfläche ca. 72,5 m²");
    expect(zeilen.map((z) => z.schluessel)).toContain("notiz");
  });

  it("bei Abweichung von einem vorhandenen Wert nicht vorangekreuzt, gleiche Werte als „gleich“", () => {
    const stand: StandUebernahme = { ...LEER, objekt: { ...LEER.objekt, angebotspreisCent: 25_000_000, baujahr: 1995 } };
    const zeilen = pruefZeilen(DATEN, stand, "21.12.2026");
    expect(zeilen.find((z) => z.schluessel === "kaufpreis")).toMatchObject({ vorgabe: false, gleich: false, heute: "250.000,00\u00a0€" });
    expect(zeilen.find((z) => z.schluessel === "baujahr")).toMatchObject({ vorgabe: false, gleich: true });
  });

  it("vorhandener Energieausweis und bekannter Anbieter: keine Zeile", () => {
    const zeilen = pruefZeilen(DATEN, { ...LEER, energieausweisVorhanden: true, kontakte: ["maria@example.com"] }, "21.12.2026");
    expect(zeilen.map((z) => z.schluessel)).not.toContain("energie");
    expect(zeilen.map((z) => z.schluessel)).not.toContain("anbieter");
  });

  it("schreibt nur Angekreuztes", () => {
    const plan = planeUebernahme(DATEN, LEER, ["kaufpreis", "wohnflaeche"], "21.12.2026");
    expect(plan).toEqual({
      objekt: { angebotspreisCent: 24_900_000 },
      einheit: { wohnflaecheQm: 72.5 },
      energieausweis: null,
      kontakt: null,
      szenario: { kauf: { kaufpreisCent: 24_900_000 } },
      felder: ["kaufpreis", "wohnflaeche"],
    });
  });

  it("Hausgeld ohne nicht umlagefähigen Anteil zählt bei Vermietung und Eigennutzung; vermietet mit aktueller Miete", () => {
    const plan = planeUebernahme(DATEN, LEER, ["hausgeld", "kaltmiete", "vermietet", "provision"], "21.12.2026");
    expect(plan.szenario).toEqual({
      kauf: { maklerBp: 357 },
      eigennutzung: { kostenMonatCent: 32_000 },
      vermietung: { nichtUmlagefaehigMonatCent: 32_000, kaltmieteMonatCent: 65_000 },
      miete: { vermietetBeiKauf: true, aktuelleKaltmieteMonatCent: 65_000 },
    });
  });

  it("Notiz wird angehängt, Energieausweis und Kontakt aus den Angaben, unbekannte Schlüssel ignoriert", () => {
    const stand = { ...LEER, objekt: { ...LEER.objekt, notiz: "Alt" } };
    const plan = planeUebernahme(DATEN, stand, ["notiz", "energie", "anbieter", "gibtsnicht"], "21.12.2026");
    expect(plan.objekt.notiz).toMatch(/^Alt\n\nAus dem Exposé \(21\.12\.2026\): Instandhaltungsrücklage: 45\.000,00\u00a0€/);
    expect(plan.energieausweis).toEqual({ art: "VERBRAUCH", kennwert: 112.4, effizienzklasse: "D", energietraeger: "Fernwärme", baujahr: 1995 });
    expect(plan.kontakt).toEqual({ name: "Maria Makler", firma: null, telefon: null, email: "maria@example.com" });
    expect(plan.felder).toEqual(["energie", "anbieter", "notiz"]);
  });
});
