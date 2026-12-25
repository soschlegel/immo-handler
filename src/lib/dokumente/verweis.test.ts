import { describe, expect, it } from "vitest";
import { nichtInAuswahlText, verweisGewechselt } from "./verweis";

describe("Gespeicherter Verweis", () => {
  it.each([
    ["a", "a", false],
    ["b", "a", true],
    ["a", null, true],
    ["a", undefined, true],
    ["", "a", false],
    [null, "a", false],
    [undefined, "a", false],
  ])("neu %o, gespeichert %o → prüfen: %o", (neu, alt, soll) => expect(verweisGewechselt(neu, alt)).toBe(soll));

  it("Hinweis nennt den Ort nur, wenn das Dokument sichtbar ist", () => {
    const ort = { art: "wohnung" as const, id: "w", einheit: "WE 2", objekt: { id: "o", name: "Lindenhof" } };
    expect(nichtInAuswahlText("buchungsbeleg", { ort, abrechnungJahr: null })).toBe("Dieser Beleg liegt inzwischen an der Einheit WE 2, Lindenhof; er bleibt verknüpft.");
    expect(nichtInAuswahlText("unterlage", { ort: { art: "wohnobjekt", id: "o", objekt: ort.objekt }, abrechnungJahr: null })).toBe("Dieses Dokument liegt inzwischen am Objekt Lindenhof; es bleibt verknüpft.");
    expect(nichtInAuswahlText("vertragsbeleg", null)).toBe("Dieser Beleg steht hier nicht mehr zur Auswahl; er bleibt verknüpft.");
  });
});
