import { describe, expect, it } from "vitest";
import { PDF_ZEICHEN, type Brief } from "@/lib/schreiben/brief";
import { AUSZUG_SCHRITTE, faelligkeiten, schonAngelegt } from "./aufgaben";
import { baueBestaetigung, type BestaetigungEingabe } from "./schreiben";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("Aufgaben zum Auszug", () => {
  it("Fälligkeiten aus dem Mietende (Beispiel aus dem Dateikopf)", () => {
    const f = faelligkeiten(tag("2027-05-31"), tag("2027-03-05"));
    expect(Object.fromEntries(AUSZUG_SCHRITTE.map((s) => [s, iso(f[s])]))).toEqual({
      TERMIN: "2027-05-03",
      PROTOKOLL: "2027-05-31",
      ZAEHLER: "2027-05-31",
      KAUTION: "2027-08-31",
      NEBENKOSTEN: "2028-06-30",
      EXPOSE: "2027-04-05",
      NACHMIETER: "2027-05-03",
    });
  });

  it("nie vor heute; Kaution am Monatsende ohne Überlauf", () => {
    const f = faelligkeiten(tag("2026-11-30"), tag("2027-01-10"));
    expect([iso(f.TERMIN), iso(f.PROTOKOLL), iso(f.KAUTION)]).toEqual(["2027-01-10", "2027-01-10", "2027-02-28"]);
  });

  it("doppelt: eigener Vorgang immer, fremder nur solange offen", () => {
    const a = { id: "a", schritt: "KAUTION" };
    expect(schonAngelegt("KAUTION", [{ ...a, erledigt: true, eigene: true }])?.id).toBe("a");
    expect(schonAngelegt("KAUTION", [{ ...a, erledigt: false, eigene: false }])?.id).toBe("a");
    expect(schonAngelegt("KAUTION", [{ ...a, erledigt: true, eigene: false }])).toBeNull();
    expect(schonAngelegt("TERMIN", [{ ...a, erledigt: false, eigene: true }])).toBeNull();
  });
});

const eingabe = (p: Partial<BestaetigungEingabe> = {}): BestaetigungEingabe => ({
  vermieter: [{ name: "Vera Vermieter", anschrift: "Beispielweg 1, 20095 Hamburg", vertretenDurch: null, email: "vera@example.com", telefon: null }],
  mieter: [{ name: "Erika Muster", anrede: "FRAU" }],
  mietsache: { art: "WOHNUNG", bezeichnung: "WE 3", strasse: "Lindenweg 7", plz: "12345", ort: "Musterstadt" },
  datum: tag("2027-03-05"),
  datumSchreiben: tag("2027-02-28"),
  zugangAm: tag("2027-03-03"),
  ende: tag("2027-05-31"),
  zurueckgegebenAm: null,
  mitKaution: true,
  mitVorauszahlung: true,
  zusatz: null,
  ...p,
});
const alles = (b: Brief) => [b.betreff, ...b.vorTabelle].join("\n");

describe("Schreiben „Bestätigung Ihrer Kündigung“", () => {
  it("Ich-Form: Eingang, Ende, Termin, Schlüssel, Zähler, Kaution, Betriebskosten, Anschrift, Kontakt", () => {
    const t = alles(baueBestaetigung(eingabe()));
    for (const satz of [
      "ich habe Ihre Kündigung vom 28.02.2027 am 03.03.2027 erhalten.",
      "endet am 31.05.2027",
      "möchte ich gern rechtzeitig einen Termin",
      "alle Schlüssel",
      "Zählerstände",
      "Über die Kaution rechne ich nach der Rückgabe der Wohnung ab.",
      "mit der nächsten Abrechnung",
      "neue Anschrift und eine Bankverbindung",
      "vera@example.com",
    ])
      expect(t).toContain(satz);
    expect(t).toMatch(PDF_ZEICHEN);
  });

  it("Wir-Form durchgehend; nach dem Ende in der Vergangenheit", () => {
    const t = alles(baueBestaetigung(eingabe({ vermieter: [{ name: "Grundbesitz Muster GbR", anschrift: "Weg 1", vertretenDurch: null, email: null, telefon: null }], datum: tag("2027-06-02") })));
    expect(t).toContain("wir haben Ihre Kündigung");
    expect(t).toContain("hat am 31.05.2027 geendet");
    expect(t).not.toMatch(/\b(ich|mir|mich)\b/);
    expect(t).not.toContain("spätestens für den");
  });

  it("ohne Datum des Schreibens, ohne Kaution und Vorauszahlung, schon zurückgegeben: Sätze entfallen", () => {
    const t = alles(baueBestaetigung(eingabe({ datumSchreiben: null, mitKaution: false, mitVorauszahlung: false, zurueckgegebenAm: tag("2027-03-01") })));
    expect(t).toContain("Ihre Kündigung am 03.03.2027 erhalten");
    for (const wort of ["Kaution", "Betriebskosten", "Termin", "Schlüssel"]) expect(t).not.toContain(wort);
  });

  it("sagt nichts zur Wirksamkeit und fordert keine Renovierung", () => {
    expect(alles(baueBestaetigung(eingabe()))).not.toMatch(/wirksam|Schönheitsreparatur|renovier|fristgerecht|streichen/i);
  });
});
