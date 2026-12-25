import { describe, expect, it } from "vitest";
import { EINHEIT_REITER_TITEL, einheitAbschnittHref, einheitReiterTitel, sichtbareEinheitReiter, waehleEinheitReiter, zeigtKaufReiter } from "./einheit-reiter";

/** Die zehn Reiter bis 0.2.62 (Suchparameter `reiter`). */
const BISHERIGE = ["ueberblick", "kauf", "mietverhaeltnisse", "abrechnungen", "finanzen", "aufgaben", "zaehler", "dokumente", "emails", "expose"];

describe("Reiter der Einheit", () => {
  it("Ansicht „Eigenheim“: „Nutzung“ statt „Vermietung“, Exposé nur, wenn es gerade offen ist (Paket „ansicht“)", () => {
    expect(sichtbareEinheitReiter(false, "EIGENHEIM").map((r) => einheitReiterTitel(r, "EIGENHEIM"))).toEqual(["Überblick", "Nutzung", "Geld", "Zähler & Dokumente"]);
    expect(sichtbareEinheitReiter(false, "EIGENHEIM", "expose")).toContain("expose");
    expect(sichtbareEinheitReiter(false, "VERMIETUNG").map((r) => einheitReiterTitel(r, "VERMIETUNG"))).toEqual(sichtbareEinheitReiter(false).map((r) => EINHEIT_REITER_TITEL[r]));
  });

  it("hat fünf Reiter, „Kauf“ nur auf Wunsch", () => {
    expect(sichtbareEinheitReiter(false).map((r) => EINHEIT_REITER_TITEL[r])).toEqual(["Überblick", "Vermietung", "Geld", "Zähler & Dokumente", "Exposé"]);
    expect(sichtbareEinheitReiter(true).map((r) => EINHEIT_REITER_TITEL[r])).toEqual(["Überblick", "Kauf", "Vermietung", "Geld", "Zähler & Dokumente", "Exposé"]);
  });

  it("führt jede bisherige Reiter-Adresse auf einen sichtbaren Reiter, frühere mit Sprung zum Abschnitt", () => {
    for (const kauf of [true, false]) {
      for (const alt of BISHERIGE) {
        const w = waehleEinheitReiter(alt, kauf);
        expect(sichtbareEinheitReiter(kauf), `${alt} (Kauf ${kauf})`).toContain(w.reiter);
        if (w.umleiten) expect(w.abschnitt, alt).toBeTruthy();
      }
    }
    expect(waehleEinheitReiter("zaehler", false)).toEqual({ reiter: "dokumente", abschnitt: "zaehler", umleiten: true });
    expect(waehleEinheitReiter("emails", false)).toEqual({ reiter: "dokumente", abschnitt: "emails", umleiten: true });
    expect(waehleEinheitReiter("abrechnungen", false)).toEqual({ reiter: "finanzen", abschnitt: "abrechnungen", umleiten: true });
    expect(waehleEinheitReiter("aufgaben", false)).toEqual({ reiter: "ueberblick", abschnitt: "aufgaben", umleiten: true });
    expect(waehleEinheitReiter("kauf", false)).toEqual({ reiter: "ueberblick", abschnitt: "kauf", umleiten: true });
    expect(waehleEinheitReiter("kauf", true)).toEqual({ reiter: "kauf", abschnitt: null, umleiten: false });
  });

  it("bleibt bei den gleichen Ids ohne Weiterleitung, Unbekanntes führt auf den Überblick", () => {
    for (const r of ["ueberblick", "mietverhaeltnisse", "finanzen", "dokumente", "expose"]) {
      expect(waehleEinheitReiter(r, false)).toEqual({ reiter: r, abschnitt: null, umleiten: false });
    }
    expect(waehleEinheitReiter(undefined, false).reiter).toBe("ueberblick");
    expect(waehleEinheitReiter(["finanzen", "x"], false).reiter).toBe("finanzen");
    expect(waehleEinheitReiter("unsinn", true)).toEqual({ reiter: "ueberblick", abschnitt: null, umleiten: false });
  });

  it("zeigt „Kauf“ bei Kandidaten und bei gekauften Einheiten mit Kaufrechnung", () => {
    expect(zeigtKaufReiter(true, false, "INTERESSANT")).toBe(true);
    expect(zeigtKaufReiter(false, true, "BESTAND")).toBe(true);
    expect(zeigtKaufReiter(false, false, "BESTAND")).toBe(false);
    expect(zeigtKaufReiter(false, true, "VERWORFEN")).toBe(false);
  });

  it("baut Links auf den neuen Ort früherer Reiter", () => {
    expect(einheitAbschnittHref("w1", "zaehler")).toBe("/wohnungen/w1?reiter=dokumente#zaehler");
    expect(einheitAbschnittHref("w1", "aufgaben")).toBe("/wohnungen/w1?reiter=ueberblick#aufgaben");
  });
});
