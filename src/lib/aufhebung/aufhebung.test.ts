import { describe, expect, it } from "vitest";
import { PDF_ZEICHEN } from "@/lib/schreiben/brief";
import { aufhebungSchema, aufhebungVorbelegen, pruefeAufhebung, type Aufhebungsangaben } from "./angaben";
import { AUFHEBUNG_HINWEISBLATT, setzeAufhebungsvertrag } from "./vorlage";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const beispiel = (p: Partial<Aufhebungsangaben> = {}): Aufhebungsangaben => ({
  ...aufhebungVorbelegen({
    vermieter: [{ name: "Vera Vermieter", anschrift: "Beispielweg 1\n20095 Hamburg", vertretenDurch: null }],
    mieter: [{ name: "Erika Muster" }, { name: "Max Muster" }],
    mietsache: { art: "WOHNUNG", bezeichnung: "WE 3", strasse: "Lindenallee 12, App. 3", plz: "22041", ort: "Hamburg" },
    mietvertragVom: tag("2020-02-10"),
    mietbeginn: tag("2020-03-01"),
    ende: null,
  }),
  ende: "2027-06-30",
  rueckgabeAm: "2027-06-28",
  ...p,
});
const text = (a: Aufhebungsangaben) => setzeAufhebungsvertrag(a).paragraphen.map((p) => [`§ ${p.nummer} ${p.titel}`, ...p.absaetze.map((x) => x.text)].join("\n")).join("\n");

describe("Aufhebungsvertrag", () => {
  it("vollständig: Mietsache mit Zusatz, Ende, Rückgabe, Schlüssel, Protokoll, Kaution, Betriebskosten, Schluss", () => {
    const v = setzeAufhebungsvertrag(beispiel());
    const t = text(beispiel());
    expect(v.luecken).toEqual([]);
    expect(pruefeAufhebung(beispiel())).toEqual({});
    for (const x of ["die Wohnung „WE 3“, Lindenallee 12, App. 3, 22041 Hamburg", "Mietvertrag vom 10.02.2020", "mit Ablauf des 30.06.2027", "spätestens am 28.06.2027", "alle Schlüssel", "Übergabeprotokoll", "nach den gesetzlichen Regeln ab", "Schriftform"]) expect(t).toContain(x);
    expect(v.paragraphen.map((p) => p.titel)).toEqual(["Mietverhältnis", "Ende des Mietverhältnisses", "Rückgabe", "Kaution und Betriebskosten", "Schlussbestimmungen"]);
    expect(v.unterschriften.map((u) => u.beschriftung)).toEqual(["Vermieter", "Mieter 1", "Mieter 2"]);
    expect([t, ...AUFHEBUNG_HINWEISBLATT.absaetze].join("\n").replace(/\u00a0/g, " ")).toMatch(PDF_ZEICHEN);
  });

  it("Fassung 1.1 schließt die stillschweigende Verlängerung im Paragrafen zum Ende aus; die übrigen Sätze bleiben", () => {
    const v = setzeAufhebungsvertrag(beispiel());
    expect(v.vorlage.version).toBe("1.1");
    expect(v.paragraphen.find((p) => p.titel === "Ende des Mietverhältnisses")?.absaetze.map((x) => x.text.replace(/\u00a0/g, " "))).toEqual([
      "Die Parteien beenden das Mietverhältnis im Einvernehmen mit Ablauf des 30.06.2027. Eine Kündigung ist dafür nicht nötig.",
      "Bis zu diesem Tag gelten die Vereinbarungen des Mietvertrags weiter, auch die Pflicht zur Zahlung der Miete.",
      "Setzt der Mieter den Gebrauch der Mietsache nach dem Ende des Mietverhältnisses fort, verlängert sich das Mietverhältnis dadurch nicht. § 545 BGB findet keine Anwendung.",
    ]);
  });

  it("gibt keinen Verzicht auf Ansprüche vor", () => {
    expect(text(beispiel({ ausgleich: "MIETER", ausgleichBetrag: "1.500", ausgleichFaelligAm: "2027-07-01" }))).not.toMatch(/verzicht|abgegolten|keine Ansprüche|erledigt/i);
  });

  it("Ausgleichszahlung in beide Richtungen; Freitexte wörtlich und nur, wenn ausgefüllt", () => {
    const an = { ausgleichBetrag: "1.500", ausgleichFaelligAm: "2027-07-01" };
    expect(text(beispiel({ ...an, ausgleich: "MIETER" }))).toMatch(/Der Vermieter zahlt an den Mieter einmalig 1\.500,00\s€\. Der Betrag ist am 01\.07\.2027 fällig\./);
    expect(text(beispiel({ ...an, ausgleich: "VERMIETER" }))).toContain("Der Mieter zahlt an den Vermieter");
    expect(text(beispiel(an))).not.toContain("zahlt an");
    expect(text(beispiel({ einbauten: "Die Küche bleibt.\n\nDie Markise nimmt der Mieter mit." }))).toContain("Die Küche bleibt.\nDie Markise nimmt der Mieter mit.");
  });

  it("ohne hinterlegten Vermieter bleibt eine leere Zeile zum Ausfüllen", () => {
    const a = aufhebungVorbelegen({ vermieter: [], mieter: [], mietsache: { art: "WOHNUNG", bezeichnung: "WE", strasse: "Weg 1", plz: "12345", ort: "Berlin" }, mietvertragVom: null, mietbeginn: tag("2020-03-01"), ende: tag("2027-06-30") });
    expect([a.vermieter, a.mieter]).toEqual([[{ name: "", anschrift: "", vertreter: "" }], [{ name: "" }]]);
    expect(Object.keys(pruefeAufhebung(a))).toEqual(["vermieter.0.name", "vermieter.0.anschrift", "mieter.0.name"]);
  });

  it("Stellplatz ohne Zähler", () => {
    const t = text(beispiel({ art: "STELLPLATZ" }));
    expect(t).toContain("den Stellplatz");
    expect(t).not.toContain("Zählerstände");
  });

  it("fehlende und unpassende Angaben: Lücken in der Vorschau, Fehler je Feld", () => {
    const leer = aufhebungSchema.parse({});
    expect(setzeAufhebungsvertrag(leer).luecken.length).toBeGreaterThan(5);
    expect(Object.keys(pruefeAufhebung(leer))).toEqual(expect.arrayContaining(["vermieter", "mieter", "ende", "rueckgabeAm", "strasse"]));
    expect(pruefeAufhebung(beispiel({ rueckgabeAm: "2027-07-01" }))).toHaveProperty("rueckgabeAm");
    expect(pruefeAufhebung(beispiel({ ende: "2019-01-01", rueckgabeAm: "2019-01-01" }))).toHaveProperty("ende");
    expect(pruefeAufhebung(beispiel({ ausgleich: "MIETER", ausgleichBetrag: "viel" }))).toEqual({ ausgleichBetrag: "Bitte einen Betrag wie 850 oder 1.234,56 angeben.", ausgleichFaelligAm: "Bitte angeben." });
    expect(pruefeAufhebung(beispiel({ ausgleich: "MIETER", ausgleichBetrag: "0", ausgleichFaelligAm: "2027-07-01" }))).toHaveProperty("ausgleichBetrag");
  });
});
