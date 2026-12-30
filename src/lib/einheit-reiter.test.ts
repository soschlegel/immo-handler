import { describe, expect, it } from "vitest";
import { EINHEIT_SEITE, einheitAbschnittHref, einheitReiterHref, einheitReiterText, sichtbareEinheitReiter, waehleEinheitReiter, zeigtKaufReiter } from "./einheit-reiter";

const texte = (kauf: boolean, ansicht?: Parameters<typeof einheitReiterText>[1], kandidat = false) => sichtbareEinheitReiter({ kauf, kandidat }, ansicht).map((r) => einheitReiterText(r, ansicht).text);
const OHNE = { kauf: false };

describe("Reiter der Einheit", () => {
  it("Ansicht „Eigenheim“: „Nutzung“ statt „Vermietung“, Exposé nur, wenn es gerade offen ist (Paket „ansicht“)", () => {
    expect(texte(false, "EIGENHEIM")).toEqual(["Übersicht", "Nutzung", "Geld", "Dokumente & Post", "Vorgänge", "Zähler"]);
    expect(sichtbareEinheitReiter(OHNE, "EIGENHEIM", "expose")).toContain("expose");
    expect(texte(false, "VERMIETUNG")).toEqual(texte(false));
  });

  it("„Kauf“ nur auf Wunsch", () => {
    expect(texte(false)).toEqual(["Übersicht", "Vermietung", "Geld", "Dokumente & Post", "Vorgänge", "Zähler", "Exposé"]);
    expect(texte(true)).toEqual([...texte(false), "Kauf"]);
  });

  it("„Kauf“ bei Kaufkandidaten direkt hinter der Übersicht, die übrigen unverändert; im Bestand hinten", () => {
    expect(texte(true, "BEIDES", true)).toEqual(["Übersicht", "Kauf", "Vermietung", "Geld", "Dokumente & Post", "Vorgänge", "Zähler", "Exposé"]);
    expect(texte(true, "EIGENHEIM", true)).toEqual(["Übersicht", "Kauf", "Nutzung", "Geld", "Dokumente & Post", "Vorgänge", "Zähler"]);
    expect(texte(true).at(-1)).toBe("Kauf");
    // ohne den Reiter kommt er auch bei Kandidaten nicht dazu
    expect(texte(false, "BEIDES", true)).toEqual(texte(false));
    expect(einheitReiterHref("w1", "kauf")).toBe("/wohnungen/w1?reiter=kauf");
  });

  it("ohne Reiter „Kauf“ stehen die Kaufdaten auf der Übersicht", () => {
    expect(waehleEinheitReiter("kauf", OHNE)).toEqual({ reiter: "uebersicht", abschnitt: "kauf", umleiten: true });
    expect(EINHEIT_SEITE.umleitung("w1", { reiter: "kauf" }, waehleEinheitReiter("kauf", OHNE))).toBe("/wohnungen/w1#kauf");
    expect(waehleEinheitReiter("kauf", { kauf: true })).toEqual({ reiter: "kauf", abschnitt: null, umleiten: false });
  });

  it("geltende Ids ohne Weiterleitung, Unbekanntes führt auf die Übersicht", () => {
    for (const r of sichtbareEinheitReiter(OHNE)) expect(waehleEinheitReiter(r, OHNE)).toEqual({ reiter: r, abschnitt: null, umleiten: false });
    for (const roh of [undefined, "", "unsinn", "toString"]) expect(waehleEinheitReiter(roh, OHNE)).toEqual({ reiter: "uebersicht", abschnitt: null, umleiten: false });
    expect(waehleEinheitReiter(["geld", "x"], OHNE).reiter).toBe("geld");
  });

  it("zeigt „Kauf“ bei Kandidaten und bei gekauften Einheiten mit Kaufrechnung", () => {
    expect(zeigtKaufReiter(true, false, "INTERESSANT")).toBe(true);
    expect(zeigtKaufReiter(false, true, "BESTAND")).toBe(true);
    expect(zeigtKaufReiter(false, false, "BESTAND")).toBe(false);
    expect(zeigtKaufReiter(false, true, "VERWORFEN")).toBe(false);
  });

  it("Adressen; „Bearbeiten“ kehrt in den offenen Reiter zurück", () => {
    expect(einheitReiterHref("w1", "uebersicht")).toBe("/wohnungen/w1");
    expect(einheitAbschnittHref("w1", "zaehler")).toBe("/wohnungen/w1?reiter=zaehler#zaehler");
    expect(einheitAbschnittHref("w1", "aufgaben")).toBe("/wohnungen/w1?reiter=vorgaenge#aufgaben");
    expect(EINHEIT_SEITE.bearbeitenHref("w1", "uebersicht")).toBe("/wohnungen/w1/bearbeiten");
    expect(EINHEIT_SEITE.bearbeitenHref("w1", "geld")).toBe("/wohnungen/w1/bearbeiten?von=%2Fwohnungen%2Fw1%3Freiter%3Dgeld");
  });
});
