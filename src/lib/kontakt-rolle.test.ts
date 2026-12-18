import { describe, expect, it } from "vitest";
import {
  gruppiereKontakte,
  istKontaktRolle,
  KONTAKT_ROLLE_BEZEICHNUNG,
  KONTAKT_ROLLEN,
  kontaktAnzeigeName,
  rolleErlaubt,
  rollenFuerOrt,
  sortiereKontakte,
} from "./kontakt-rolle";

describe("Rolle je Ort", () => {
  it("Wohnobjekt: Verwaltung, Hausmeister, Beirat, Handwerker, Versorger, Sonstige", () => {
    expect(rollenFuerOrt("wohnobjekt")).toEqual([
      "WEG_VERWALTUNG",
      "MIETVERWALTUNG",
      "HAUSMEISTER",
      "VERWALTUNGSBEIRAT",
      "HANDWERKER",
      "VERSORGER",
      "SONSTIGE",
    ]);
  });
  it("Mietverhältnis: Bürge, Betreuer, Angehörige, Ansprechpartner, Sonstige", () => {
    expect(rollenFuerOrt("mietverhaeltnis")).toEqual(["BUERGE", "BETREUER", "ANGEHOERIGE", "ANSPRECHPARTNER", "SONSTIGE"]);
  });
  it("jede Rolle ist an mindestens einem Ort erlaubt, nur SONSTIGE an beiden", () => {
    for (const r of KONTAKT_ROLLEN) {
      const orte = (["wohnobjekt", "mietverhaeltnis"] as const).filter((o) => rolleErlaubt(r, o));
      expect(orte.length).toBe(r === "SONSTIGE" ? 2 : 1);
    }
  });
  it("lehnt unerlaubte und unbekannte Rollen ab", () => {
    expect(rolleErlaubt("BUERGE", "wohnobjekt")).toBe(false);
    expect(rolleErlaubt("HAUSMEISTER", "mietverhaeltnis")).toBe(false);
    expect(rolleErlaubt("HAUSMEISTER", "wohnobjekt")).toBe(true);
    expect(rolleErlaubt("hausmeister", "wohnobjekt")).toBe(false);
    expect(rolleErlaubt("", "wohnobjekt")).toBe(false);
    expect(rolleErlaubt("__proto__", "wohnobjekt")).toBe(false);
    expect(istKontaktRolle(42)).toBe(false);
  });
  it("Bezeichnungen für alle Rollen; Beirat mit Erläuterung", () => {
    for (const r of KONTAKT_ROLLEN) expect(KONTAKT_ROLLE_BEZEICHNUNG[r]).toBeTruthy();
    expect(KONTAKT_ROLLE_BEZEICHNUNG.VERWALTUNGSBEIRAT).toBe("Verwaltungsbeirat (Vertretung der Eigentümergemeinschaft)");
  });
});

describe("Sortierung und Gruppen", () => {
  const k = (rolle: string, name: string, firma: string | null = null) => ({ rolle, name, firma });

  it("nach Rolle in fester Reihenfolge, dann Name (deutsch, ohne Groß/klein); ohne Namen zählt die Firma", () => {
    const liste = [
      k("SONSTIGE", "Anton"),
      k("HAUSMEISTER", "zander"),
      k("HAUSMEISTER", "Ärger"),
      k("WEG_VERWALTUNG", "", "Verwaltung GmbH"),
      k("HAUSMEISTER", "Bauer"),
      k("VERWALTUNGSBEIRAT", "Müller"),
    ];
    expect(sortiereKontakte(liste).map((x) => kontaktAnzeigeName(x))).toEqual([
      "Verwaltung GmbH",
      "Ärger",
      "Bauer",
      "zander",
      "Müller",
      "Anton",
    ]);
    expect(liste[0].name).toBe("Anton"); // Kopie, Eingabe unverändert
  });

  it("unbekannte Rollen ans Ende; Gruppen nur mit Kontakten, in Reihenfolge", () => {
    expect(sortiereKontakte([k("UNBEKANNT", "A"), k("SONSTIGE", "B")]).map((x) => x.rolle)).toEqual(["SONSTIGE", "UNBEKANNT"]);
    const gruppen = gruppiereKontakte([k("BUERGE", "B"), k("SONSTIGE", "S"), k("BUERGE", "A")]);
    expect(gruppen.map((g) => [g.rolle, g.kontakte.map((x) => x.name)])).toEqual([
      ["BUERGE", ["A", "B"]],
      ["SONSTIGE", ["S"]],
    ]);
    expect(gruppiereKontakte([])).toEqual([]);
  });
});
