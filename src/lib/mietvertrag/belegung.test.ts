// Paket „belegung“ (Vorlage 1.6): Personen bei Einzug und Absatz zur Belegung. Alle Angaben erfunden.

import { describe, expect, it } from "vitest";
import { leseAngaben, werteAus, type Angaben } from "./angaben";
import { mitBedingungen, nurBedingungen } from "./bedingungen";
import { pruefeAngaben } from "./pruefung";
import { HEUTE, MODELL, vollstaendig, werte } from "./test-daten";
import { vorbelegung } from "./vorbelegung";
import { setzeVertrag } from "./zusammenbau";

const mit = (personen: string, aendern: (a: Angaben) => void = () => {}) =>
  vollstaendig((a) => {
    a.mietsache.personen = personen;
    aendern(a);
  });
const nutzung = (a: Angaben) => setzeVertrag(werte(a)).paragraphen.find((p) => p.id === "nutzung")!;
const absaetze = (a: Angaben) => nutzung(a).absaetze.map((x) => x.text.replace(/\u00a0/g, " "));
const hinweise = (a: Angaben) => pruefeAngaben(werteAus(a), { heute: HEUTE, vollstaendig: true });

const IMMER =
  "Ziehen weitere Personen auf Dauer ein, teilt der Mieter dies dem Vermieter mit. Eine Überbelegung ist nicht gestattet. Sie liegt vor, wenn die Zahl der Bewohner im Verhältnis zu Größe und Zuschnitt der Räume den vertragsgemäßen Gebrauch überschreitet. Das gesetzliche Recht des Mieters, Ehegatten, Lebenspartner, Kinder und andere nahe Angehörige in die Wohnung aufzunehmen, und § 553 BGB bleiben unberührt.";

describe("Absatz zur Belegung", () => {
  it("mit Zahl (Mehrzahl, Einzahl) und ohne Zahl", () => {
    expect(absaetze(mit("3"))[0]).toBe(`Zu Beginn des Mietverhältnisses wird die Mietsache von 3 Personen bewohnt. ${IMMER}`);
    expect(absaetze(mit("1"))[0]).toBe(`Zu Beginn des Mietverhältnisses wird die Mietsache von einer Person bewohnt. ${IMMER}`);
    expect(absaetze(mit(""))[0]).toBe(IMMER);
    expect(absaetze(mit("", (a) => (a.mietsache.art = "HAUS")))[0]).toContain("in das Haus aufzunehmen");
  });

  it("nahe Angehörige sind nur einmal geregelt; Untervermietung folgt als zweiter Absatz", () => {
    const alle = absaetze(mit("2"));
    expect(alle).toHaveLength(4);
    expect(alle[1]).toBe(
      "Der Mieter darf die Mietsache oder Teile davon Dritten nur mit Erlaubnis des Vermieters überlassen, insbesondere untervermieten. Ein Anspruch auf Erlaubnis besteht nach § 553 BGB; verweigert der Vermieter sie, gilt § 540 Abs. 1 BGB.",
    );
    expect(alle.join(" ").match(/Angehörige/g)).toHaveLength(1);
  });

  it("Paragraphennummer bleibt wie in Vorlage 1.5", () => {
    expect(nutzung(mit("2")).nummer).toBe(10);
    expect(nutzung(mit("")).nummer).toBe(10);
  });
});

describe("Personen bei Einzug", () => {
  it("nur ganze Zahlen von 1 bis 20 oder leer", () => {
    for (const x of ["", " ", "1", "20"]) expect(werteAus(mit(x)).fehler, x).toEqual({});
    for (const x of ["0", "21", "2,5", "-1", "zwei"]) expect(werteAus(mit(x)).fehler, x).toHaveProperty(["mietsache.personen"]);
  });

  it("weniger Personen als Mieter: Warnung, kein Fehler", () => {
    expect(hinweise(mit("1"))).toEqual([expect.objectContaining({ feld: "mietsache.personen", stufe: "warnung" })]);
    for (const x of ["", "2", "5"]) expect(hinweise(mit(x)), x).toEqual([]);
  });

  it("Vorbelegung: bekannte Personenzahl, sonst Zahl der Mieter; nicht darstellbar = leer", () => {
    const personen = (n?: number | null) => vorbelegung({ ...MODELL, mietverhaeltnis: { ...MODELL.mietverhaeltnis, personen: n } }).mietsache.personen;
    expect(personen(4)).toBe("4");
    expect(personen(null)).toBe("2");
    expect(personen()).toBe("2");
    expect(personen(25)).toBe("");
    expect(vorbelegung({ ...MODELL, mieter: [] }).mietsache.personen).toBe("");
  });

  it("alter Entwurf ohne das Feld bleibt lesbar und nennt keine Zahl", () => {
    const roh = JSON.parse(JSON.stringify(mit("3")));
    delete roh.mietsache.personen;
    const a = leseAngaben(roh);
    expect(a.mietsache.personen).toBe("");
    expect(hinweise(a)).toEqual([]);
    expect(absaetze(a)[0]).toBe(IMMER);
  });

  it("gehört nicht zu den Vertragsbedingungen und bleibt beim Darüberlegen stehen", () => {
    const vorbelegt = mit("3");
    const b = nurBedingungen(vorbelegt, vorbelegt);
    expect(b.mietsache.personen).toBe("");
    expect(mitBedingungen(vorbelegt, b).mietsache.personen).toBe("3");
  });
});
