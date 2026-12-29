// Paket „hausstrom“: Strom der Wohnung aus einer Anlage des Hauses wählbar in der Vorauszahlung auf Betriebskosten enthalten. Alle Angaben erfunden.

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { leseAngaben, werteAus, type Angaben } from "./angaben";
import { ausLetztemVertrag, mitBedingungen, nurBedingungen } from "./bedingungen";
import { fehlerJeFeld, pruefeAngaben } from "./pruefung";
import { schalteStrom, STROM_RISIKO } from "./strom";
import { HEUTE, MODELL, vollstaendig, werte } from "./test-daten";
import { vorbelegung } from "./vorbelegung";
import { setzeVertrag } from "./zusammenbau";

const VARIANTEN: [string, (a: Angaben) => void, string][] = [
  ["Wohnung, Vorauszahlung", () => {}, "424cd772bb82f93e"],
  ["Heizkosten getrennt, Umlage je Kostenart, neue Kosten", (a) => Object.assign(a.betriebskosten, { heizung: "GETRENNT", heizBetrag: "80", jeKostenart: [{ nr: 8, schluessel: "EINHEITEN" }], neueKosten: true, sonstige: "Dachrinnenreinigung" }), "d52fa78968522d40"],
  ["Pauschale, Staffelmiete, Lastschrift", (a) => (Object.assign(a.betriebskosten, { art: "PAUSCHALE" }), Object.assign(a.miete, { erhoehung: "STAFFEL", staffeln: [{ ab: "2028-02-01", betrag: "820" }] }), (a.zahlung.lastschrift = true)), "68e35a9a34a00b80"],
  ["Haus, Indexmiete", (a) => ((a.mietsache.art = "HAUS"), (a.miete.erhoehung = "INDEX")), "83d043990f6397b7"],
];
const hash = (a: Angaben) =>
  createHash("sha256")
    .update(JSON.stringify(setzeVertrag(werte(a)).paragraphen.map((p) => (p.id === "nutzung" ? p.absaetze.slice(-2) : p))))
    .digest("hex")
    .slice(0, 16);

describe("Schalter aus", () => {
  // Prüfsummen des Vertragstexts, vor Vorlage 1.6 erzeugt; seit 1.4 gleich. Ausgenommen ist, was 1.6 ändert: Titel und Anfang von § Nutzung
  // (./belegung.test.ts), dort zählen nur die Absätze zu Tieren und baulichen Veränderungen.
  it.each(VARIANTEN)("wortgleich zu 1.4: %s", (_, aendern, summe) => {
    expect(hash(vollstaendig(aendern))).toBe(summe);
  });

  it("auch mit Bezeichnung und für ältere Entwürfe ohne das Feld", () => {
    const a = vollstaendig((x) => (x.strom = { aktiv: false, anlage: "Photovoltaik" }));
    expect(hash(a)).toBe(VARIANTEN[0][2]);
    expect(pruefeAngaben(werteAus(a), { heute: HEUTE, vollstaendig: true })).toEqual([]);
    const roh = JSON.parse(JSON.stringify(vollstaendig()));
    delete roh.strom;
    expect(leseAngaben(roh).strom).toEqual({ aktiv: false, anlage: "" });
    expect(hash(leseAngaben(roh))).toBe(VARIANTEN[0][2]);
  });
});

/** Angebot: kalt 120,00 €, Heizung 80,00 €, Strom 40,00 € */
const STROM = 4_000;
const vorbelegt = vorbelegung({ ...MODELL, mietverhaeltnis: { ...MODELL.mietverhaeltnis, nebenkostenVorauszahlungCent: 24_000, heizkostenCent: 8_000, haushaltsstromCent: STROM } });
const an = (anlage = "", aendern: (a: Angaben) => void = () => {}) => {
  const a = schalteStrom(structuredClone(vorbelegt), true, STROM);
  a.strom.anlage = anlage;
  aendern(a);
  return a;
};

describe("Schalter an", () => {
  const absaetze = (a: Angaben) => setzeVertrag(werte(a)).paragraphen.find((x) => x.id === "betriebskosten")!.absaetze.map((x) => x.text.replace(/\u00a0/g, " "));

  it("ein Absatz am Ende von § Betriebskosten, ohne Betrag; Strom in der Vorauszahlung, Summe wie im Angebot", () => {
    const a = an("Blockheizkraftwerk im Keller");
    const aus = setzeVertrag(werte(vorbelegt)).paragraphen;
    const ein = setzeVertrag(werte(a)).paragraphen;
    expect(ein.map((p) => p.titel)).toEqual(aus.map((p) => p.titel));
    expect(absaetze(a)).toHaveLength(absaetze(vorbelegt).length + 1);
    expect(absaetze(a).at(-1)).toBe(
      "Der Strom für die Wohnung kommt aus einer Anlage des Hauses (Blockheizkraftwerk im Keller) und wird über den Zähler der Wohnung erfasst. Der Vermieter rechnet ihn mit der jährlichen Betriebskostenabrechnung ab, nach dem gemessenen Verbrauch und zu den Kosten, die ihm dafür berechnet werden. Die Vorauszahlung auf die Betriebskosten enthält ihn. Das Recht des Mieters, einen anderen Stromlieferanten zu wählen, bleibt unberührt.",
    );
    const zeilen = ein.find((p) => p.id === "miete")!.absaetze[1].tabelle!.zeilen.map((z) => z.join(" | ").replace(/\u00a0/g, " "));
    expect(zeilen).toEqual(["Grundmiete (Nettokaltmiete) | 800,00 €", "Vorauszahlung auf die Betriebskosten | 160,00 €", "Vorauszahlung auf Heiz- und Warmwasserkosten | 80,00 €", "Monatlich insgesamt | 1.040,00 €"]);
    // Alles außer § Miete (Beträge) und § Betriebskosten bleibt gleich.
    expect(ein.filter((p) => !["miete", "betriebskosten"].includes(p.id))).toEqual(aus.filter((p) => !["miete", "betriebskosten"].includes(p.id)));
  });

  it("Haus: passender Wortlaut", () => {
    expect(absaetze(an("", (a) => (a.mietsache.art = "HAUS"))).at(-1)).toContain("Der Strom für das Haus kommt aus einer Anlage des Hauses und wird über den Zähler des Hauses erfasst.");
  });

  it("Solaranlage und Pauschale gehen nicht", () => {
    const fehler = (a: Angaben) => fehlerJeFeld(pruefeAngaben(werteAus(a), { heute: HEUTE }));
    for (const x of ["", "Blockheizkraftwerk", "BHKW im Keller"]) expect(fehler(an(x)), x).toEqual({});
    for (const x of ["Solaranlage", "PV-Anlage auf dem Dach", "BHKW und Photovoltaik"]) expect(fehler(an(x)), x).toHaveProperty(["strom.anlage"]);
    expect(fehler(an("", (a) => (a.betriebskosten.art = "PAUSCHALE")))).toHaveProperty(["strom.aktiv"]);
  });

  it("Risikohinweis: höchstens zwei Sätze", () => {
    expect(STROM_RISIKO.match(/\.(\s|$)/g)).toHaveLength(2);
  });
});

describe("Schalter und Betrag", () => {
  const bk = (a: Angaben) => a.betriebskosten.betrag;

  it("ein- und ausschalten rechnet den Strom hinein und heraus, nie doppelt und nie in die Heizkosten", () => {
    expect(vorbelegt).toMatchObject({ strom: { aktiv: false, anlage: "" }, betriebskosten: { betrag: "120,00", heizBetrag: "80,00" } });
    const ein = schalteStrom(vorbelegt, true, STROM);
    expect(ein.betriebskosten).toMatchObject({ betrag: "160,00", heizBetrag: "80,00" });
    expect(bk(schalteStrom(ein, true, STROM))).toBe("160,00");
    expect(schalteStrom(ein, false, STROM)).toEqual(vorbelegt);
  });

  it("ohne Betrag im Angebot oder ohne lesbare Vorauszahlung bleibt das Feld, wie es ist", () => {
    expect(bk(schalteStrom(vorbelegt, true, null))).toBe("120,00");
    for (const betrag of ["", "etwa 100"]) expect(bk(schalteStrom({ ...vorbelegt, betriebskosten: { ...vorbelegt.betriebskosten, betrag } }, true, STROM))).toBe(betrag);
  });

  it("Bedingungen speichern Schalter und Bezeichnung, nie den Betrag; beim Lesen und aus dem letzten Vertrag kommt er dazu", () => {
    const a = an("Blockheizkraftwerk");
    const b = nurBedingungen(a, vorbelegt);
    expect(b).toMatchObject({ strom: { aktiv: true, anlage: "Blockheizkraftwerk" }, betriebskosten: { betrag: "" } });
    expect(mitBedingungen(vorbelegt, b, { stromCent: STROM })).toEqual(a);
    expect(ausLetztemVertrag(vorbelegt, a, STROM)).toMatchObject({ strom: a.strom, betriebskosten: { betrag: "160,00" } });
    expect(nurBedingungen({ ...a, strom: { ...a.strom, aktiv: false } }, vorbelegt).strom).toEqual({ aktiv: false, anlage: "" });
  });
});
