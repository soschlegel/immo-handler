import { describe, expect, it } from "vitest";
import { PDF_ZEICHEN, type Brief, type BriefVermieter } from "@/lib/schreiben/brief";
import { rechneIndexmiete, type IndexStand } from "./indexmiete";
import { pruefeVergleichsmieterhoehung, type StufeMitGrund } from "./regeln";
import { baueIndexSchreiben, baueVerlangen, type VerlangenEingabe } from "./schreiben";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const stufe = (ab: string, kalt: number, grund = "VEREINBARUNG", nk: number | null = 19_000): StufeMitGrund => ({ gueltigAb: tag(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: nk, grund });
const vera = { name: "Vera Beispiel", anschrift: "Ahornweg 3, 20095 Hamburg", vertretenDurch: null, email: "vera@example.com", telefon: null };
const max = { ...vera, name: "Max Beispiel", email: null };
const kopf = {
  vermieter: [vera],
  bank: { iban: "DE02120300000000202051", kontoinhaber: "Vera Beispiel", bank: "Beispielbank" },
  mieter: [{ name: "Erika Muster", anrede: "FRAU" as const }],
  mietsache: { art: "WOHNUNG" as const, bezeichnung: "WE 3", strasse: "Lindenallee 12", plz: "22041", ort: "Hamburg" },
  datum: tag("2027-01-15"),
  zugang: tag("2027-01-18"),
  zusatz: null,
};
const verlangen = (p: Partial<VerlangenEingabe> = {}, stufen = [stufe("2018-01-01", 80_000)], abgesenkt = false) => {
  const spanne = { vonCent: 900, bisCent: 1_300, mittelCent: 1_100 };
  const ergebnis = pruefeVergleichsmieterhoehung({ stufen, zugang: kopf.zugang, flaecheHundertstelQm: 8_000, spanne, gebiet: { abgesenkt, quelle: null, bis: null } })!;
  return baueVerlangen({
    ...kopf,
    ergebnis,
    neuCent: 88_000,
    flaecheHundertstelQm: 8_000,
    begruendung: "MIETSPIEGEL",
    spanne,
    quelle: "Mietspiegel Musterstadt 2026, Feld B 4",
    stand: tag("2026-04-01"),
    einordnung: "Baujahr 1994, mittlere Wohnlage",
    qualifizierteAngaben: null,
    vergleichswohnungen: [],
    kappungQuelle: null,
    ...p,
  });
};
const texte = (b: Brief) => [...b.empfaenger, b.betreff, b.anrede, ...b.vorTabelle, ...(b.tabelle ? [...b.tabelle.spalten.map((s) => s.titel), ...b.tabelle.zeilen.flat()] : []), ...b.nachTabelle, ...(b.anlagen ?? [])];
const glatt = (b: Brief) => texte(b).join("\n").replace(/\u00a0/g, " ");
const verboten = /Klage|klagen|gerichtlich|Kündigung|kündigen/i;

describe("Mieterhöhungsverlangen", () => {
  it("nennt Beträge, je m², Begründung, Wartefrist, Kappung, Frist, Beginn und Gesamtmiete", () => {
    const v = verlangen();
    const t = glatt(v.brief);
    for (const x of [
      "ab dem 01.04.2027 um 80,00 € im Monat steigen, von 800,00 € auf 880,00 €",
      "10,00 €",
      "11,00 €",
      "Mietspiegel (Mietspiegel Musterstadt 2026, Feld B 4, Stand 01.04.2026)",
      "zwischen 9,00 € je m² und 13,00 € je m², im Mittel bei 11,00 € je m²",
      "seit Beginn des Mietverhältnisses am 01.01.2018 nicht erhöht",
      "am 01.04.2024, betrug die Kaltmiete 800,00 €",
      "höchstens 20 % steigen (§ 558 Abs. 3 BGB), hier also auf höchstens 960,00 €",
      "bis zum 31.03.2027 zuzustimmen",
      "Vorauszahlung auf die Betriebskosten bleibt bei 190,00 €",
      "insgesamt 1.070,00 €",
      "IBAN DE02 1203",
    ])
      expect(t).toContain(x);
    expect(v.zustimmung.absaetze.join(" ").replace(/\u00a0/g, " ")).toContain("Ich stimme zu, dass die Kaltmiete ab dem 01.04.2027 von 800,00 € um 80,00 € auf 880,00 € im Monat steigt.");
    expect(v.zustimmung.empfaenger).toEqual(["Vera Beispiel", "Ahornweg 3", "20095 Hamburg"]);
    expect(t).not.toMatch(verboten);
  });

  it("Ich- und Wir-Form, mehrere Mieter", () => {
    expect(glatt(verlangen().brief)).not.toMatch(/\b(wir|uns)\b/i);
    const wir = verlangen({ vermieter: [vera, max], mieter: [{ name: "Erika Muster" }, { name: "Jan Muster" }] });
    expect(glatt(wir.brief)).not.toMatch(/\b(ich|mir|mich)\b/i);
    expect(wir.zustimmung).toMatchObject({ mieter: ["Erika Muster", "Jan Muster"], absaetze: [expect.any(String), expect.stringMatching(/^Wir stimmen zu/)] });
  });

  it("drei Vergleichswohnungen mit Lage, Fläche und Miete je m²; Angaben aus dem qualifizierten Mietspiegel", () => {
    const w = (i: number) => ({ anschrift: `Rosenweg ${i}, 2. OG links, 22041 Hamburg`, flaecheHundertstelQm: 7_850, mieteJeQmCent: 1_120 });
    const t = glatt(verlangen({ begruendung: "VERGLEICHSWOHNUNGEN", vergleichswohnungen: [w(4), w(6), w(8)], qualifizierteAngaben: "Feld B 4: 9,00 bis 13,00 €" }).brief);
    expect(t).toContain("2. Rosenweg 6, 2. OG links, 22041 Hamburg: 78,50 m², 11,20 € je m²");
    expect(t).toContain("qualifizierte Mietspiegel enthält für die Wohnung folgende Angaben: Feld B 4");
    expect(t).not.toContain("Bezug auf den Mietspiegel");
  });

  it("Erhöhung wegen Modernisierung wird als außer Betracht genannt; 15 % mit Verordnung; ohne Vorauszahlung keine Gesamtmiete", () => {
    const t = glatt(verlangen({ kappungQuelle: "der Musterverordnung" }, [stufe("2018-01-01", 78_000, "VEREINBARUNG", null), stufe("2026-06-01", 80_000, "MODERNISIERUNG", null)], true).brief);
    expect(t).toContain("(§§ 559 bis 560 BGB) bleiben dabei außer Betracht");
    expect(t).toContain("abgesenkte Grenze nach der Musterverordnung");
    expect(t).toContain("15 % steigen");
    expect(t).toContain("von zusammen 20,00 € zählen dabei nicht mit");
    expect(t).not.toContain("Gesamtmiete");
  });

  it("nur Zeichen der PDF-Schrift", () => {
    for (const b of [verlangen().brief, index(1080, true), index(920, true), index(1080, false)]) for (const x of texte(b)) expect(x).toMatch(PDF_ZEICHEN);
  });
});

function index(neuWert: number, daempfung: boolean, vermieter: BriefVermieter[] = [vera]) {
  const alt: IndexStand = { monat: tag("2025-11-01"), wertZehntel: 1_000, basisjahr: 2020 };
  const neu: IndexStand = { monat: tag("2026-11-01"), wertZehntel: neuWert, basisjahr: 2020 };
  const ergebnis = rechneIndexmiete({ stufen: [stufe("2025-01-01", 80_000)], alt, neu, zugang: kopf.zugang, daempfung: { ab: daempfung ? tag("2027-01-10") : null, gebiet: true } })!;
  return baueIndexSchreiben({ ...kopf, vermieter, ergebnis, alt, neu });
}

describe("Indexerklärung", () => {
  it("nennt Indexstände, Änderung, Rechenweg, Beträge und Beginn", () => {
    const t = glatt(index(1080, false));
    for (const x of ["November 2025", "November 2026", "(2020 = 100)", "108,0 / 100,0 × 100 − 100 = 8,00 %", "800,00 € × 108,0 / 100,0 = 864,00 €", "steigt also um 64,00 €", "ab dem 01.03.2027", "1.054,00 € im Monat"]) expect(t).toContain(x);
    expect(t).not.toMatch(/zustimm|Begrenzung/i);
    expect(t).not.toMatch(verboten);
  });
  it("gedämpft mit Formel, gefallener Index als Senkung", () => {
    expect(glatt(index(1080, true))).toContain("3 % + (8,00 % − 3 %) / 2 = 5,50 %. Die neue Kaltmiete beträgt damit 800,00 € plus 5,50 % = 844,00 €");
    const runter = glatt(index(980, false));
    expect(runter).toContain("gefallen");
    expect(runter).toContain("sinkt also um 16,00 €");
  });
  it("Wir-Form", () => expect(glatt(index(1080, false, [vera, max]))).not.toMatch(/\b(ich|mir|mich)\b/i));
});
