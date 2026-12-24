import { describe, expect, it } from "vitest";
import { leereFelder, NIE_UEBERNEHMEN, WEITERER, weitererFelder, weitererWerte } from "./weiterer";

describe("„Anlegen und weiterer Eintrag“", () => {
  it("nur beim Anlegen von Listen-Einträgen, nicht beim Bearbeiten und nicht bei anderen Formularen", () => {
    expect(weitererFelder("buchung-neu")).toEqual(["ort", "datum", "art"]);
    expect(weitererFelder("zaehlerstand-neu.cabc123")).toEqual(["quelle"]);
    expect(weitererFelder("kontakt-neu")).toEqual([]);
    for (const a of ["buchung:cabc", "mietstufe-neu", "abschreibung-neu", "eigentuemer-neu", "dokument-mietspiegel-neu", "", null, undefined]) expect(weitererFelder(a), String(a)).toBeNull();
  });
  it("Anfahrt: Grund und Strecke bleiben, der Tag ist trotz Vorgabe leer", () => {
    expect(weitererFelder("anfahrt-neu")).toEqual(["grund", "entfernung", "hinUndZurueck"]);
    expect(leereFelder("anfahrt-neu")).toEqual({ datum: "" });
    expect(leereFelder("buchung-neu")).toEqual({});
    expect(weitererFelder("wirtschaftsgut-neu")).toEqual([]);
  });
  it("übernimmt nie Betrag, Beleg oder Freitext", () => {
    for (const [art, felder] of Object.entries(WEITERER)) for (const f of felder) expect(NIE_UEBERNEHMEN, `${art}.${f}`).not.toContain(f);
  });
  it("Buchung: Ort, Datum und Art bleiben, der Rest nicht; Dateien nie", () => {
    const daten: [string, unknown][] = [
      ["ort", "wohnung:1"],
      ["art", "AUSGABE"],
      ["kategorie", "VERSICHERUNG"],
      ["betrag", "12,00"],
      ["datum", "2026-12-01"],
      ["steuerrelevant", "nein"],
      ["dokumentId", "d1"],
      ["datei", { name: "beleg.pdf" }],
    ];
    expect(weitererWerte(WEITERER.buchung, daten)).toEqual({ ort: "wohnung:1", art: "AUSGABE", datum: "2026-12-01" });
    expect(weitererWerte([], daten)).toEqual({});
    expect(weitererWerte(["datei"], daten)).toEqual({});
  });
});
