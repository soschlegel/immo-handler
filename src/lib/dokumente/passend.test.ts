import { describe, expect, it } from "vitest";
import { baueAuswahl, sucheDokumente } from "./auswahl";
import { eintrag } from "./beispiel";
import type { DokumentEintrag } from "./eintrag";
import { istPassend, istWaehlbar, sortiertPassende } from "./passend";

const e = (id: string, a: Partial<DokumentEintrag> = {}) => eintrag({ id, ...a });

describe("passend je Verwendung", () => {
  it("unterschriebener Mietvertrag: Verträge ja, Entwürfe nein, erzeugte Vertrags-PDFs nie", () => {
    const vertrag = e("Mietvertrag Muster", { kategorie: "MIETVERTRAG" });
    const entwurf = e("Mietvertrag Muster – Entwurf, noch nicht unterschrieben", { kategorie: "MIETVERTRAG" });
    const erzeugt = e("Mietvertrag Erika", { kategorie: "MIETVERTRAG", vorgang: "Mietvertragsentwurf:1" });
    expect([vertrag, entwurf].map((d) => istPassend("mietvertrag", d))).toEqual([true, false]);
    expect([vertrag, entwurf, erzeugt].map((d) => istWaehlbar("mietvertrag", d))).toEqual([true, true, false]);
    expect(istPassend("mietvertrag", e("Aufhebungsvertrag Muster", { kategorie: "MIETVERTRAG" }))).toBe(false);
    expect(istPassend("aufhebungsvertrag", e("Aufhebungsvertrag Muster", { kategorie: "MIETVERTRAG" }))).toBe(true);
  });
  it("Kündigung: Korrespondenz der letzten zwölf Monate; Älteres mit „Kündigung“ im Titel; erzeugte Schreiben nie", () => {
    const k = { heute: "2026-12-25" };
    expect(istPassend("kuendigung", e("Brief", { datum: "2025-12-25" }), k)).toBe(true);
    expect(istPassend("kuendigung", e("Brief", { datum: "2025-12-24" }), k)).toBe(false);
    expect(istPassend("kuendigung", e("Kündigung Wohnung", { datum: "2020-01-01", kategorie: "SONSTIGES" }), k)).toBe(true);
    expect(istPassend("kuendigung", e("Nebenkostenabrechnung_2025", { datum: "2026-12-20" }), k)).toBe(false);
    expect(istWaehlbar("kuendigung", e("Bestätigung", { vorgang: "Kuendigung:1" }))).toBe(false);
  });
  it("Anlage: nur PDF, nur das Abrechnungsjahr, Heizkosten zuerst", () => {
    const heiz = e("heiz", { titel: "Messdienst", kategorie: "ABRECHNUNG", abrechnungsRolle: "HEIZKOSTENABRECHNUNG", abrechnungJahr: 2025, datum: "2026-01-01" });
    const haus = e("haus", { titel: "Hausgeldabrechnung 2025", kategorie: "ABRECHNUNG", abrechnungJahr: 2025, datum: "2026-05-01" });
    const alt = e("alt", { titel: "Hausgeldabrechnung 2024", kategorie: "ABRECHNUNG", abrechnungJahr: 2024 });
    expect([heiz, haus, alt].map((d) => istPassend("nebenkostenanlage", d, { jahr: 2025 }))).toEqual([true, true, false]);
    expect(sortiertPassende("nebenkostenanlage", [haus, heiz]).map((d) => d.id)).toEqual(["heiz", "haus"]);
    expect(istWaehlbar("nebenkostenanlage", e("bild", { mimeTyp: "image/png" }))).toBe(false);
  });
  it("Schaden: Rechnungen und Angebote, keine Abrechnungen", () => {
    expect(["Angebot Beispiel GmbH", "Rechnung Beispiel GmbH", "Nebenkostenabrechnung 2024", "Brief"].map((t) => istPassend("schaden", e(t)))).toEqual([true, true, false, false]);
  });
  it("Buchungsbeleg: Rechnungen im Jahr der Buchung und davor", () => {
    const r = (datum: string) => istPassend("buchungsbeleg", e("r", { kategorie: "RECHNUNG", datum }), { jahr: 2026 });
    expect([r("2026-02-01"), r("2025-12-20"), r("2024-12-20")]).toEqual([true, true, false]);
  });
  it("Unterlage: Wort des Punkts im Titel oder Dateinamen", () => {
    const punkt = { stichwort: "Protokolle der letzten drei Eigentümerversammlungen" };
    expect(["Protokoll ETV 2024", "Energieausweis"].map((t) => istPassend("unterlage", e(t), punkt))).toEqual([true, false]);
  });
});

describe("Liste der Auswahl", () => {
  const liste = [
    e("v", { titel: "Mietvertrag Muster", kategorie: "MIETVERTRAG", datum: "2022-10-01" }),
    e("n1", { titel: "Nebenkostenabrechnung_2024", datum: "2025-10-26" }),
    e("n2", { titel: "Nebenkostenabrechnung_2024", datum: "2025-10-28" }),
    e("s", { titel: "Kontoauszug", kategorie: "SONSTIGES", datum: "2026-01-05", ort: { art: "wohnung", id: "w" } }),
  ];
  const baue = (p: Partial<Parameters<typeof baueAuswahl>[0]> = {}) =>
    baueAuswahl({ eintraege: liste, verwendung: "mietvertrag", suche: "", wert: "", alle: false, offen: new Set(), ...p }).map((g) => [g.titel, ...g.zeilen.map((z) => (z.art === "dokument" ? (z.eingerueckt ? `- ${z.eintrag.id}` : z.eintrag.id) : `${z.art} ${z.anzahl}`))]);

  it("Passend oben, der Rest hinter „Weitere“; aufgeklappt nach Kategorie mit eingeklappter Fassung", () => {
    expect(baue()).toEqual([["Passend", "v"], [null, "weitere 3"]]);
    expect(baue({ alle: true })).toEqual([["Passend", "v"], ["Korrespondenz", "n2", "fassungen 1"], ["Sonstiges", "s"]]);
    expect(baue({ alle: true, offen: new Set(["n2"]) })[1]).toEqual(["Korrespondenz", "n2", "fassungen 1", "- n1"]);
  });
  it("Suche zeigt Treffer ohne Aufklappen: Titel, Kategorie, Ort, Jahr", () => {
    expect(baue({ suche: "nebenkosten 2024" })).toEqual([["Korrespondenz", "n2", "fassungen 1"]]);
    expect(baue({ suche: "einheit" })).toEqual([["Sonstiges", "s"]]);
    expect(sucheDokumente(liste, "korrespondenz 28.10").map((d) => d.id)).toEqual(["n2"]);
    expect(baue({ suche: "gibt es nicht" })).toEqual([]);
  });
  it("der gewählte Eintrag ist immer zu sehen, auch als ältere Fassung", () => {
    expect(baue({ wert: "n1" })[1]).toEqual(["Korrespondenz", "n2", "fassungen 1", "- n1"]);
  });
  it("ohne Passendes steht alles offen da; nur Passendes braucht keine Überschrift", () => {
    expect(baue({ eintraege: liste.slice(1), verwendung: "schaden" }).map((g) => g[0])).toEqual(["Korrespondenz", "Sonstiges"]);
    expect(baue({ eintraege: liste.slice(0, 1) })).toEqual([[null, "v"]]);
  });
});
