import { describe, expect, it } from "vitest";
import { alleDokumenteHref, istEingegrenzt, leseUebersichtWerte, uebersichtHref, uebersichtMarken } from "./uebersicht-filter";

const orte = [{ wert: "wohnung:w1", text: "Lindenhof · WE 1" }];

describe("Filter der Liste „Alle Dokumente“", () => {
  it("liest nur gültige Werte", () => {
    expect(leseUebersichtWerte({ q: " Dach ", ort: "wohnung:w1", kategorie: "RECHNUNG", jahr: "2025", mieter: "1", ohnedatum: "ja", kandidaten: "1", sortierung: "titel" })).toEqual({
      q: "Dach",
      ort: "wohnung:w1",
      kategorie: "RECHNUNG",
      jahr: "2025",
      mieter: "1",
      ohnedatum: "",
      vorgang: "",
      kandidaten: "1",
      sortierung: "titel",
    });
    expect(leseUebersichtWerte({ vorgang: "ohne" }).vorgang).toBe("ohne");
    const leer = leseUebersichtWerte({ ort: "schloss:1", kategorie: "toString", jahr: "25", vorgang: "x", sortierung: "x", q: ["a", "b"] });
    expect(Object.values(leer).every((w) => w === "")).toBe(true);
  });
  it("Adresse und Rückweg ergeben dieselben Werte", () => {
    const werte = leseUebersichtWerte({ q: "Dach & Fach", ort: "wohnung:w1", jahr: "2025" });
    const p = Object.fromEntries(new URL(uebersichtHref(werte, 3), "http://x").searchParams);
    expect(p.seite).toBe("3");
    expect(leseUebersichtWerte(p)).toEqual(werte);
    expect(uebersichtHref(leseUebersichtWerte({}))).toBe("/dokumente");
    expect(alleDokumenteHref({ art: "wohnobjekt", id: "o1" })).toBe("/dokumente?ort=wohnobjekt%3Ao1");
  });
  it("Marken: jede nimmt nur sich selbst weg, die Sortierung bleibt und ist keine", () => {
    const marken = uebersichtMarken(leseUebersichtWerte({ ort: "wohnung:w1", kategorie: "RECHNUNG", ohnedatum: "1", kandidaten: "1", sortierung: "titel" }), orte);
    expect(marken.map((m) => m.text)).toEqual(["Ort: Lindenhof · WE 1", "Art: Rechnung", "ohne Belegdatum", "auch Kaufkandidaten"]);
    expect(marken[1]!.href).toBe("/dokumente?ort=wohnung%3Aw1&ohnedatum=1&kandidaten=1&sortierung=titel");
  });
  it("der Schalter „auch Kaufkandidaten“ grenzt nicht ein", () => {
    expect(istEingegrenzt(leseUebersichtWerte({ kandidaten: "1", sortierung: "titel" }))).toBe(false);
    expect(istEingegrenzt(leseUebersichtWerte({ mieter: "1" }))).toBe(true);
  });
});
