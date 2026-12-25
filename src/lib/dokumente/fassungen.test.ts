import { describe, expect, it } from "vitest";
import { eintrag } from "./beispiel";
import type { DokumentEintrag } from "./eintrag";
import { fassungenText, gruppiereFassungen, titelKern } from "./fassungen";

/** Ids je Eintrag der Liste, neueste Fassung zuerst */
const ids = (...liste: DokumentEintrag[]) => gruppiereFassungen(liste).map((g) => [g.neueste.id, ...g.aeltere.map((d) => d.id)]);
const mv2 = { art: "mietverhaeltnis", id: "mv2" } as const;
const einheit = { art: "wohnung", id: "w1" } as const;
const abrechnung = { art: "abrechnung", id: "a1" } as const;

describe("derselbe Vorgang (von der App erzeugt)", () => {
  it("dieselbe Abrechnung zweimal erzeugt: die zuletzt erzeugte vorn, auch mit früherem Datum im Schreiben", () => {
    const a = { titel: "Betriebskostenabrechnung 2025 – Erika Muster", kategorie: "ABRECHNUNG", ort: abrechnung, abrechnungsRolle: "ANSCHREIBEN", abrechnungJahr: 2025, vorgang: "Abrechnung:a1" };
    expect(
      ids(
        eintrag({ id: "alt", ...a, datum: "2026-12-20", erstelltAm: "2026-12-01T10:00:00.000Z" }),
        eintrag({ id: "neu", ...a, datum: "2026-12-15", erstelltAm: "2026-12-02T10:00:00.000Z" }),
      ),
    ).toEqual([["neu", "alt"]]);
  });
  it("verschiedene Vorgänge bleiben getrennt, auch bei gleichem Titel", () => {
    expect(ids(eintrag({ id: "a", titel: "Mahnung", vorgang: "Mahnschreiben:1" }), eintrag({ id: "b", titel: "Mahnung", vorgang: "Mahnschreiben:2" }))).toEqual([["a"], ["b"]]);
  });
  it("erzeugt und von Hand hochgeladen wird nie gemischt", () => {
    const a = { titel: "Betriebskostenabrechnung 2025", kategorie: "ABRECHNUNG", ort: abrechnung };
    expect(ids(eintrag({ id: "erzeugt", ...a, vorgang: "Abrechnung:a1" }), eintrag({ id: "hoch", ...a }))).toHaveLength(2);
  });
});

describe("hochgeladene Dokumente", () => {
  it("gleicher Titel und gleiches Jahr am selben Mietverhältnis: neuestes Datum vorn", () => {
    expect(
      ids(
        eintrag({ id: "a", titel: "Nebenkostenabrechnung_2024", datum: "2025-10-26" }),
        eintrag({ id: "b", titel: "nebenkostenabrechnung 2024 (2).pdf", datum: "2025-10-28" }),
        eintrag({ id: "c", titel: "Nebenkostenabrechnung 2024 vom 30.10.2025", datum: "2025-10-30" }),
      ),
    ).toEqual([["c", "b", "a"]]);
  });
  it("Mietvertrag mit gleichem Titel und Jahr", () => {
    const v = { titel: "Mietvertrag Muster – WE 12", kategorie: "MIETVERTRAG" };
    expect(ids(eintrag({ id: "a", ...v, datum: "2022-10-01" }), eintrag({ id: "b", ...v, datum: "2022-10-02" }))).toEqual([["b", "a"]]);
  });

  const getrennt: [string, DokumentEintrag, DokumentEintrag][] = [
    ["Nebenkosten 2023 und 2024", eintrag({ id: "a", titel: "Nebenkostenabrechnung_2023" }), eintrag({ id: "b", titel: "Nebenkostenabrechnung_2024" })],
    ["Hausgeld- und Nebenkostenabrechnung", eintrag({ id: "a", titel: "Hausgeldabrechnung 2024" }), eintrag({ id: "b", titel: "Nebenkostenabrechnung 2024" })],
    ["gleicher Titel an zwei Mietverhältnissen", eintrag({ id: "a", titel: "Nebenkostenabrechnung 2024" }), eintrag({ id: "b", titel: "Nebenkostenabrechnung 2024", ort: mv2 })],
    ["an der Einheit: zwei Mieter im selben Jahr möglich", eintrag({ id: "a", titel: "Nebenkostenabrechnung 2024", ort: einheit }), eintrag({ id: "b", titel: "Nebenkostenabrechnung 2024", ort: einheit })],
    ["ohne Jahr im Titel", eintrag({ id: "a", titel: "Einzelabrechnung Betriebskosten", datum: "2024-12-28" }), eintrag({ id: "b", titel: "Einzelabrechnung Betriebskosten", datum: "2025-01-03" })],
    ["nur das Tagesdatum unterscheidet", eintrag({ id: "a", titel: "Heizkostenabrechnung 31.03.2024" }), eintrag({ id: "b", titel: "Heizkostenabrechnung 30.06.2024" })],
    ["zwei Rechnungen mit Zähler", eintrag({ id: "a", titel: "Rechnung 2024 (1)", kategorie: "RECHNUNG" }), eintrag({ id: "b", titel: "Rechnung 2024 (2)", kategorie: "RECHNUNG" })],
    ["zwei Schreiben", eintrag({ id: "a", titel: "Schreiben 2026 vom 01.03.2026" }), eintrag({ id: "b", titel: "Schreiben 2026 vom 05.04.2026" })],
    ["Fotos sind Seiten", eintrag({ id: "a", titel: "Nebenkostenabrechnung 2024", mimeTyp: "image/jpeg" }), eintrag({ id: "b", titel: "Nebenkostenabrechnung 2024 (2)", mimeTyp: "image/jpeg" })],
    ["andere Rolle", eintrag({ id: "a", titel: "Heizkostenabrechnung 2024", kategorie: "ABRECHNUNG", ort: abrechnung, abrechnungsRolle: "BELEG" }), eintrag({ id: "b", titel: "Heizkostenabrechnung 2024", kategorie: "ABRECHNUNG", ort: abrechnung, abrechnungsRolle: "HEIZKOSTENABRECHNUNG" })],
    ["unterschriebener Vertrag bleibt für sich", eintrag({ id: "a", titel: "Mietvertrag", kategorie: "MIETVERTRAG", unterschrift: "unterschrieben" }), eintrag({ id: "b", titel: "Mietvertrag", kategorie: "MIETVERTRAG" })],
    ["Verträge ohne Datum", eintrag({ id: "a", titel: "Mietvertrag", kategorie: "MIETVERTRAG", datum: null }), eintrag({ id: "b", titel: "Mietvertrag", kategorie: "MIETVERTRAG", datum: null })],
    ["Nachträge", eintrag({ id: "a", titel: "Nachtrag", kategorie: "MIETVERTRAG" }), eintrag({ id: "b", titel: "Nachtrag (2)", kategorie: "MIETVERTRAG" })],
    ["zwei Zeiträume im Titel", eintrag({ id: "a", titel: "Heizkostenabrechnung 2023/2024" }), eintrag({ id: "b", titel: "Heizkostenabrechnung 2023/2024" })],
  ];
  it.each(getrennt)("nicht zusammengefasst: %s", (_, a, b) => {
    expect(ids(a, b)).toEqual([["a"], ["b"]]);
  });

  it("Hausgeldabrechnung an der Einheit gilt für die Einheit", () => {
    const h = { titel: "Hausgeldabrechnung_2024", kategorie: "ABRECHNUNG", ort: einheit };
    expect(ids(eintrag({ id: "a", ...h, datum: "2025-04-01" }), eintrag({ id: "b", ...h, datum: "2025-05-01" }))).toEqual([["b", "a"]]);
  });
  it("die Gruppe steht an der Stelle ihrer ersten Fassung", () => {
    const n = { titel: "Nebenkostenabrechnung 2024" };
    expect(ids(eintrag({ id: "a", ...n }), eintrag({ id: "x", titel: "Brief" }), eintrag({ id: "b", ...n, datum: "2025-02-01" }))).toEqual([["b", "a"], ["x"]]);
  });
});

it("Titelkern", () => {
  expect(titelKern("Nebenkostenabrechnung_2024 (2).pdf")).toBe("nebenkostenabrechnung 2024");
  expect(titelKern("Nebenkostenabrechnung 2024, Stand 28.10.2025")).toBe("nebenkostenabrechnung 2024");
  expect(titelKern("Abrechnung vom 28.10.2025")).toBe("abrechnung vom 28.10.2025");
});
it("Text", () => {
  expect([fassungenText(1), fassungenText(2)]).toEqual(["1 ältere Fassung", "2 ältere Fassungen"]);
});
