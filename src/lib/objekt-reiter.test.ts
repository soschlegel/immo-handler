import { describe, expect, it } from "vitest";
import { abschnittZuAnker, abschnittZuFormular, objektAbschnittHref, objektReiterHref, waehleObjektReiter } from "./objekt-reiter";

const bestand = { gefaltet: false, eintraege: true };

describe("Reiter am Wohnobjekt", () => {
  it("offener Reiter aus der Adresse; Unbekanntes führt zur Übersicht", () => {
    expect(waehleObjektReiter("geld", bestand)).toEqual({ reiter: "geld", abschnitt: null, umleiten: false });
    for (const roh of [undefined, "", "uebersicht", "quatsch", "toString"]) expect(waehleObjektReiter(roh, bestand)).toEqual({ reiter: "uebersicht", abschnitt: null, umleiten: false });
    expect(waehleObjektReiter(["dokumente", "geld"], bestand).reiter).toBe("dokumente");
  });

  it("alte Adressen mit Formular öffnen den Reiter, in dem der Knopf steht", () => {
    const wahl = (formular: string) => waehleObjektReiter(undefined, { ...bestand, formular });
    expect(wahl("buchung:abc")).toEqual({ reiter: "geld", abschnitt: "buchungen", umleiten: true });
    expect(wahl("zaehlerstand-neu.abc")).toEqual({ reiter: "einheiten", abschnitt: "zaehler", umleiten: true });
    expect(wahl("vergleichsmiete")).toEqual({ reiter: "uebersicht", abschnitt: null, umleiten: false });
    // Steht der Reiter dabei, gilt er.
    expect(waehleObjektReiter("dokumente", { ...bestand, formular: "buchung-neu" }).umleiten).toBe(false);
  });

  it("Kaufkandidat: alles auf der Übersicht, mit Sprung zum Abschnitt", () => {
    const kandidat = { gefaltet: true, eintraege: true };
    expect(waehleObjektReiter("geld", kandidat)).toEqual({ reiter: "uebersicht", abschnitt: "buchungen", umleiten: true });
    expect(waehleObjektReiter(undefined, { ...kandidat, formular: "buchung-neu" }).umleiten).toBe(false);
  });

  it("nur einzelne Einheiten sichtbar: Übersicht und Einheiten", () => {
    const huelle = { gefaltet: false, eintraege: false };
    expect(waehleObjektReiter("einheiten", huelle).umleiten).toBe(false);
    expect(waehleObjektReiter("dokumente", huelle)).toEqual({ reiter: "uebersicht", abschnitt: null, umleiten: true });
    expect(waehleObjektReiter(undefined, { ...huelle, formular: "buchung-neu" }).umleiten).toBe(false);
  });

  it("frühere Anker", () => {
    expect(abschnittZuAnker("#wohnungen-titel")).toBe("einheiten");
    expect(abschnittZuAnker("#vertraege-cmy4ou77v")).toBe("vertraege");
    expect(abschnittZuAnker("#darlehen-cmy4ou77v")).toBe("buchungen");
    expect(abschnittZuAnker("#emails")).toBe("emails");
    for (const a of ["", "#", "#kontakte", "#constructor"]) expect(abschnittZuAnker(a)).toBeNull();
    expect(abschnittZuFormular("titel-vorschlaege")).toBe("dokumente");
    expect(abschnittZuFormular("kontakt:x")).toBeNull();
  });

  it("Adressen", () => {
    expect(objektReiterHref("a", "uebersicht")).toBe("/wohnobjekte/a");
    expect(objektAbschnittHref("a", "aufgaben")).toBe("/wohnobjekte/a?reiter=vorgaenge#aufgaben");
  });
});
