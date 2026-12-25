import { describe, expect, it } from "vitest";
import { leseDatum } from "@/lib/datum";
import { PDF_ZEICHEN } from "@/lib/schreiben/brief";
import { WGB_SATZ, wgbFelder, wgbOrtDatum } from "./angaben";
import { baueAuszugsbestaetigung } from "./auszug";
import { namenAusZeilen, wgbAufgabeVorschlagen, wgbFrist, wgbStand } from "./regeln";

const d = (s: string) => leseDatum(s)!;
const VERA = { name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig" };
const WOHNUNG = { strasse: "Seeweg 1, App. 3", plz: "12345", ort: "Berlin", lage: "2. OG links" };

describe("Wohnungsgeberbestätigung", () => {
  it("Frist zwei Wochen nach dem Einzug; Vorschlag nur, solange sie läuft, nie beim Stellplatz", () => {
    expect(wgbFrist(d("2027-03-01"))).toEqual(d("2027-03-15"));
    expect(wgbAufgabeVorschlagen("WOHNUNG", d("2027-03-01"), d("2027-03-15"))).toBe(true);
    expect(wgbAufgabeVorschlagen("WOHNUNG", d("2027-03-01"), d("2027-03-16"))).toBe(false);
    expect(wgbAufgabeVorschlagen("STELLPLATZ", d("2027-03-01"), d("2027-03-01"))).toBe(false);
  });
  it("Stand: ausgestellt, offen, bei alten Mietverhältnissen unbekannt statt offen", () => {
    const mv = { beginn: d("2027-03-01"), wgbAusgestelltAm: null, art: "WOHNUNG" };
    expect(wgbStand(mv, d("2027-03-10"))).toEqual({ art: "offen", text: "offen, Frist 15.03.2027" });
    expect(wgbStand({ ...mv, wgbAusgestelltAm: d("2027-03-02") }, d("2027-03-10")).text).toBe("ausgestellt am 02.03.2027");
    expect(wgbStand({ ...mv, beginn: d("2020-01-01") }, d("2027-03-10")).art).toBe("unbekannt");
    expect(wgbStand({ ...mv, art: "STELLPLATZ" }, d("2027-03-10")).art).toBe("entfaellt");
  });
  it("genau die Angaben des § 19 Abs. 3 BMG; Eigentümer nur, wenn er abweicht; alle Vermieter", () => {
    const basis = { wohnungsgeber: [VERA], eigentuemer: null, einzug: d("2027-03-01"), wohnung: WOHNUNG, personen: ["Mara Muster", "Kim Muster"] };
    expect(wgbFelder(basis).map((f) => `${f.titel}: ${f.wert}`)).toEqual([
      "Name des Wohnungsgebers: Vera Vermieter",
      "Anschrift des Wohnungsgebers: Musterweg 1, 04109 Leipzig",
      "Einzugsdatum: 01.03.2027",
      "Straße und Hausnummer der Wohnung: Seeweg 1, App. 3",
      "Lage der Wohnung: 2. OG links",
      "PLZ und Ort der Wohnung: 12345 Berlin",
      "Einziehende Person (1): Mara Muster",
      "Einziehende Person (2): Kim Muster",
    ]);
    const zwei = wgbFelder({ ...basis, wohnungsgeber: [VERA, { name: "Max Miteigentümer", anschrift: "Weg 2, 04109 Leipzig" }], eigentuemer: "Erbengemeinschaft Alt" });
    expect(zwei.map((f) => f.titel)).toContain("Name des Wohnungsgebers (2)");
    expect(zwei.find((f) => f.titel === "Name des Eigentümers")?.wert).toBe("Erbengemeinschaft Alt");
    expect(wgbOrtDatum({ wohnungsgeber: [VERA], datum: d("2027-03-02") })).toBe("Leipzig, 02.03.2027");
    for (const t of [WGB_SATZ, ...zwei.flatMap((f) => [f.titel, f.wert])]) expect(t).toMatch(PDF_ZEICHEN);
  });
  it("weitere Personen je Zeile", () => expect(namenAusZeilen(" Kim Muster \r\n\n Lou Muster;Ari Muster ")).toEqual(["Kim Muster", "Lou Muster", "Ari Muster"]));
});

describe("Bestätigung des Auszugs", () => {
  const e = { vermieter: [{ ...VERA, vertretenDurch: null, email: null, telefon: null }], mieter: [{ name: "Mara Muster" }], mietsache: { art: "WOHNUNG" as const, bezeichnung: "WE 3", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" }, datum: d("2027-06-02"), auszug: d("2027-05-31"), zusatz: null };
  it("freiwillig und ausdrücklich keine Wohnungsgeberbestätigung; ich und wir, Einzahl und Mehrzahl", () => {
    const ich = baueAuszugsbestaetigung(e);
    expect(ich.vorTabelle[0]).toBe("ich bestätige gern, dass Mara Muster am 31.05.2027 ausgezogen ist. Es geht um die Wohnung „WE 3“ in Seeweg 1, 12345 Berlin.");
    expect(ich.vorTabelle[1]).toMatch(/freiwillig.*keine Wohnungsgeberbestätigung nach § 19/);
    expect(ich.betreff).not.toMatch(/Wohnungsgeber/);
    const wir = baueAuszugsbestaetigung({ ...e, vermieter: [...e.vermieter, { ...e.vermieter[0], name: "Max Muster" }], mieter: [{ name: "Mara Muster" }, { name: "Kim Muster" }] });
    expect(wir.vorTabelle[0]).toMatch(/^wir bestätigen gern, dass Mara Muster und Kim Muster am 31\.05\.2027 ausgezogen sind/);
    for (const t of [...ich.vorTabelle, ...wir.vorTabelle, ich.betreff]) expect(t).toMatch(PDF_ZEICHEN);
  });
});
