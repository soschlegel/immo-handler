import { describe, expect, it } from "vitest";
import { leseDatum } from "@/lib/datum";
import { leseAngaben, type Angaben } from "./angaben";
import { INTERESSENT_STAENDE, PHASEN } from "./arten";
import { datenschutzHinweis, einleitung, FRAGE, frageSchwelle, FRAGEN_JE_PHASE, HINWEIS } from "./fragen";
import { leseEinstellungen, schwelleVorschlag } from "./link";
import { fristenNach, loeschVormerkung, phaseErlaubt, plusMonate, pruefdatenFrist } from "./regeln";
import { baueVorschlaege, type StandDaten } from "./vorschlaege";

const d = (s: string) => leseDatum(s)!;
const iso = (x: Date | null | undefined) => x?.toISOString().slice(0, 10) ?? null;

describe("Zeitpunkte der Links", () => {
  it("Selbstauskunft erst bei „will anmieten“, Nachweise nur bei „ausgewählt“, nach dem Ende nichts", () => {
    const erlaubt = Object.fromEntries(PHASEN.map((p) => [p, INTERESSENT_STAENDE.filter((s) => phaseErlaubt(p, s))]));
    expect(erlaubt).toEqual({
      BESICHTIGUNG: ["ANFRAGE", "BESICHTIGUNG_GEPLANT", "BESICHTIGT", "WILL_ANMIETEN", "AUSGEWAEHLT"],
      ANMIETUNG: ["WILL_ANMIETEN", "AUSGEWAEHLT"],
      ENTSCHEIDUNG: ["AUSGEWAEHLT"],
    });
  });
});

describe("Fristen zum Löschen", () => {
  it("sechs Monate nach der Absage, Monatsende bleibt Monatsende", () => {
    expect(iso(plusMonate(d("2026-08-31"), 6))).toBe("2027-02-28");
    expect(iso(plusMonate(d("2026-12-15"), 6))).toBe("2027-06-15");
    expect(iso(fristenNach("ABGESAGT", d("2026-12-25")).loeschenAb)).toBe("2027-06-25");
    expect(iso(fristenNach("ZURUECKGEZOGEN", d("2026-12-25")).loeschenAb)).toBe("2027-06-25");
  });
  it("Prüfangaben vier Wochen nach dem Vertrag; ein anderer Stand hebt Vormerkungen auf", () => {
    const f = fristenNach("VERTRAG", d("2027-01-01"));
    expect([iso(f.loeschenAb), iso(f.pruefdatenLoeschenAb)]).toEqual([null, "2027-01-29"]);
    expect(iso(pruefdatenFrist(d("2027-01-01"), 0))).toBe("2027-01-01");
    expect(fristenNach("AUSGEWAEHLT", d("2027-01-01"))).toEqual({ loeschenAb: null, pruefdatenLoeschenAb: null });
  });
  it("nennt auch Vorgänge ohne Bewegung und ist nach dem Löschen der Prüfangaben still", () => {
    const basis = { standSeit: d("2026-01-10"), loeschenAb: null, pruefdatenLoeschenAb: null, pruefdatenGeloeschtAm: null };
    expect(loeschVormerkung({ ...basis, stand: "BESICHTIGT" })).toEqual({ grund: "ohne-bewegung", ab: d("2026-07-10") });
    expect(loeschVormerkung({ ...basis, stand: "ABGESAGT", loeschenAb: d("2026-03-01") })).toEqual({ grund: "ohne-vertrag", ab: d("2026-03-01") });
    expect(loeschVormerkung({ ...basis, stand: "VERTRAG" })?.grund).toBe("pruefdaten");
    expect(loeschVormerkung({ ...basis, stand: "VERTRAG", pruefdatenGeloeschtAm: new Date() })).toBeNull();
  });
});

describe("Einstellungen des Links", () => {
  it("Unlesbares gibt nichts frei; die Schwelle ist das Dreifache der Warmmiete", () => {
    for (const roh of [null, "x", [], { anschrift: "ja", kaltmieteCent: "5", zimmer: 1 }]) expect(leseEinstellungen(roh)).toMatchObject({ anschrift: false, zimmer: false, kaltmieteCent: null, haustiereFragen: false });
    expect(schwelleVorschlag(65000, 18000)).toBe(249000);
    expect(schwelleVorschlag(null, 18000)).toBeNull();
  });
});

describe("Fragen und Hinweise", () => {
  const alle = [
    ...Object.values(FRAGE),
    ...Object.values(HINWEIS),
    frageSchwelle(100000),
    ...PHASEN.flatMap((p) => [einleitung(p, false), einleitung(p, true), ...FRAGEN_JE_PHASE[p]]),
  ].join("\n");
  it("fragt nichts, was die Orientierungshilfe der DSK nicht zulässt, und bittet nie um eine Einwilligung", () => {
    for (const wort of [/familienstand/i, /verheiratet/i, /staatsangeh/i, /herkunft/i, /religion/i, /vorstrafe/i, /schwanger/i, /kinderwunsch/i, /partei/i, /mieterverein/i, /seit wann/i, /unterhalt/i, /kredit/i, /einwillig/i, /zustimmen, dass/i, /mietschuldenfrei/i]) expect(alle).not.toMatch(wort);
  });
  it("vor der Besichtigung keine wirtschaftlichen Angaben", () => {
    expect(FRAGEN_JE_PHASE.BESICHTIGUNG.join(" ")).not.toMatch(/einkommen|beruf|arbeitgeber|insolvenz|räumung/i);
  });
  it("Information nach Art. 13 DSGVO: Verantwortliche, Rechtsgrundlage je Zeitpunkt, Dauer, Rechte, Beschwerde", () => {
    const text = (p: (typeof PHASEN)[number]) => datenschutzHinweis(p, [{ name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig", kontakt: null }]).map((x) => x.text).join("\n");
    expect(text("BESICHTIGUNG")).toContain("Art. 6 Abs. 1 Buchst. f DSGVO");
    expect(text("BESICHTIGUNG")).toContain("widersprechen");
    for (const p of ["ANMIETUNG", "ENTSCHEIDUNG"] as const) expect(text(p)).toContain("Art. 6 Abs. 1 Buchst. b DSGVO");
    for (const p of PHASEN) {
      expect(text(p)).toContain("Vera Vermieter, Musterweg 1, 04109 Leipzig");
      expect(text(p)).toMatch(/sechs Monate/);
      expect(text(p)).toContain("Aufsichtsbehörde beschweren");
    }
  });
});

describe("Vorschläge aus den Eingaben", () => {
  const eigene = { erwachsene: null, kinder: null, iban: null, kontoinhaber: null, notfallName: null, notfallTelefon: null, notfallBeziehung: null };
  const stand: StandDaten = { personen: [{ vorname: "Mara", name: "Muster", telefon: "0341 1", email: null }], eigene };
  const a = (p: Partial<Extract<Angaben, { phase: "BESICHTIGUNG" }>["daten"]>): Angaben => ({ phase: "BESICHTIGUNG", daten: { vorname: "Mara", name: "Muster", anschrift: null, telefon: null, email: null, wunschtermine: null, ...p } });
  const b = leseAngaben("ANMIETUNG", { personen: [{ vorname: "Jo", name: "Test", beruf: "Bäcker", einkommenCent: 300000 }, { vorname: "mara", name: "MUSTER" }], erwachsene: 2, kinder: 0, insolvenz: true })!;

  it("nennt nur Unterschiede; leere Eingaben löschen nichts; die jüngste Eingabe gewinnt", () => {
    expect(baueVorschlaege(stand, [a({ telefon: "0341 1" })])).toEqual([]);
    const v = baueVorschlaege(stand, [a({ telefon: "0341 2" }), a({ telefon: "0341 3", email: "mara@example.com" })]);
    expect(v.map((x) => [x.schluessel, x.bisher, x.neu])).toEqual([
      ["person.0.telefon", "0341 1", "0341 3"],
      ["person.0.email", "", "mara@example.com"],
    ]);
  });
  it("ordnet Personen über den Namen zu und schlägt weitere als neue Person vor", () => {
    const v = baueVorschlaege(stand, [b]);
    expect(v.filter((x) => x.neuePerson).map((x) => [x.schluessel, x.neu])).toEqual([
      ["person.1.vorname", "Jo"],
      ["person.1.name", "Test"],
    ]);
    // nur Schreibweise des Namens der vorhandenen Person
    expect(v.filter((x) => x.schluessel.startsWith("person.0.")).map((x) => x.neu)).toEqual(["mara", "MUSTER"]);
    expect(v.filter((x) => x.schluessel.startsWith("eigen.")).map((x) => [x.schluessel, x.wert])).toEqual([["eigen.erwachsene", "2"], ["eigen.kinder", "0"]]);
  });
  it("schlägt Antworten zur Prüfung nie vor", () => {
    expect(JSON.stringify(baueVorschlaege(stand, [b]))).not.toMatch(/Bäcker|300000|insolvenz/i);
  });
  it("liest beschädigtes JSON ohne Fehler", () => {
    expect(leseAngaben("ENTSCHEIDUNG", { personen: "x", iban: 5 })).toMatchObject({ daten: { personen: [], iban: null } });
    expect(leseAngaben("ANMIETUNG", null)).toBeNull();
  });
});
