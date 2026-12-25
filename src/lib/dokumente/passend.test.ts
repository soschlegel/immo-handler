import { describe, expect, it } from "vitest";
import { baueAuswahl, sucheDokumente } from "./auswahl";
import { eintrag } from "./beispiel";
import { ortGenauigkeit, ortText, type DokumentEintrag, type DokumentOrt } from "./eintrag";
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
    for (const t of ["Angebot Eckventil", "Rechnung Beispiel GmbH", "Einzelabrechnung", "Kostenvoranschlag Fenster"]) expect(istPassend("kuendigung", e(t, { datum: "2026-12-01" }), k), t).toBe(false);
    expect(istPassend("kuendigung", e("Brief", { dateiname: "angebot-1.pdf", datum: "2026-12-01" }), k)).toBe(false);
    expect(istPassend("kuendigung", e("Kündigung nach Abrechnung", { datum: "2026-12-01" }), k)).toBe(true);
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

describe("Ort in der Auswahl", () => {
  const haus = { id: "o1", name: "Lindenhof" };
  const an = (ort: DokumentOrt, abrechnungJahr: number | null = null) => e(`${ort.art}-${ort.id}`, { ort, abrechnungJahr });
  const we = an({ art: "wohnung", id: "w1", einheit: "WE 12", objekt: haus });
  const mv = an({ art: "mietverhaeltnis", id: "m1", einheit: "WE 12", objekt: haus, mietbeginn: "2022-10-01" });
  const objekt = an({ art: "wohnobjekt", id: "o1", objekt: haus });
  const texte = (...liste: DokumentEintrag[]) => liste.map((d) => ortText(d, ortGenauigkeit(liste)));
  it("ein Ort: kurz; mehrere: Einheit mit Bezeichnung", () => {
    expect(texte(we)).toEqual(["an der Einheit"]);
    expect(texte(we, mv, objekt)).toEqual(["an der Einheit WE 12", "am Mietverhältnis", "am Objekt"]);
  });
  it("mehrere Häuser und Mietverhältnisse bleiben unterscheidbar", () => {
    const anderes = an({ art: "wohnung", id: "w2", einheit: "WE 12", objekt: { id: "o2", name: "Ahornweg" } });
    expect(texte(we, anderes, objekt)).toEqual(["an der Einheit WE 12, Lindenhof", "an der Einheit WE 12, Ahornweg", "am Objekt Lindenhof"]);
    const mv2 = an({ art: "mietverhaeltnis", id: "m2", einheit: "WE 12", objekt: haus, mietbeginn: "2025-01-01" });
    expect(texte(mv, mv2)).toEqual(["am Mietverhältnis WE 12 (ab 01.10.2022)", "am Mietverhältnis WE 12 (ab 01.01.2025)"]);
    expect(texte(mv, mv2, an({ art: "abrechnung", id: "a1", einheit: "WE 12", objekt: haus }, 2024))[2]).toBe("an der Abrechnung 2024 WE 12");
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
