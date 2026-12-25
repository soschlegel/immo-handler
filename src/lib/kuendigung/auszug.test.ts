import { describe, expect, it } from "vitest";
import { PDF_ZEICHEN, type Brief } from "@/lib/schreiben/brief";
import { AUSZUG_SCHRITTE, endeDesAbrechnungszeitraums, faelligkeiten, schonAngelegt, zuSpaetFaellig } from "./aufgaben";
import { baueBestaetigung, type BestaetigungEingabe } from "./schreiben";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("Aufgaben zum Auszug", () => {
  it("Fälligkeiten aus dem Mietende (Beispiel aus dem Dateikopf)", () => {
    const f = faelligkeiten(tag("2027-05-31"), tag("2027-03-05"));
    expect(Object.fromEntries(AUSZUG_SCHRITTE.map((s) => [s, iso(f[s])]))).toEqual({
      TERMIN: "2027-05-03",
      AUSZUGSBESTAETIGUNG: "2027-06-07",
      PROTOKOLL: "2027-05-31",
      ZAEHLER: "2027-05-31",
      KAUTION: "2027-08-31",
      NEBENKOSTEN: "2028-12-31",
      EXPOSE: "2027-04-05",
      NACHMIETER: "2027-05-03",
    });
  });

  it("nie vor heute; Kaution am Monatsende ohne Überlauf", () => {
    const f = faelligkeiten(tag("2026-11-30"), tag("2027-01-10"));
    expect([iso(f.TERMIN), iso(f.PROTOKOLL), iso(f.KAUTION)]).toEqual(["2027-01-10", "2027-01-10", "2027-02-28"]);
  });

  it("Nebenkosten: 31.12. des Folgejahres, auch bei Auszug an den Rändern des Jahres", () => {
    const f = (ende: string) => iso(faelligkeiten(tag(ende), tag("2026-08-01")).NEBENKOSTEN);
    expect(["2026-10-31", "2026-12-31", "2027-01-01"].map(f)).toEqual(["2027-12-31", "2027-12-31", "2028-12-31"]);
  });

  it("abweichender Abrechnungszeitraum: der mit dem Mietende, sonst der jüngste um ganze Jahre verschoben", () => {
    const z = (von: string, bis: string) => ({ von: tag(von), bis: tag(bis) });
    const mai = [z("2024-05-01", "2025-04-30"), z("2025-05-01", "2026-04-30")];
    expect(iso(faelligkeiten(tag("2026-03-31"), tag("2026-01-10"), mai).NEBENKOSTEN)).toBe("2027-04-30");
    expect(iso(endeDesAbrechnungszeitraums(tag("2027-04-30"), mai))).toBe("2027-04-30");
    expect(iso(endeDesAbrechnungszeitraums(tag("2027-05-31"), mai))).toBe("2028-04-30");
    expect(iso(endeDesAbrechnungszeitraums(tag("2028-02-10"), [z("2026-03-01", "2027-02-28")]))).toBe("2028-02-29");
    expect(iso(endeDesAbrechnungszeitraums(tag("2027-05-31"), [z("2025-01-01", "2025-12-31")]))).toBe("2027-12-31");
  });

  it("später fällig als zum geltenden Ende passend: nur offene mit Fälligkeit", () => {
    const f = faelligkeiten(tag("2026-10-31"), tag("2026-08-10"));
    const a = (schritt: string, faelligAm: string | null, erledigt = false) => ({ schritt, erledigt, faelligAm: faelligAm ? tag(faelligAm) : null });
    const r = zuSpaetFaellig([a("PROTOKOLL", "2026-12-31"), a("ZAEHLER", "2026-10-31"), a("TERMIN", "2026-12-03", true), a("KAUTION", null)], f);
    expect(r.map((x) => [x.schritt, iso(x.vorschlag)])).toEqual([["PROTOKOLL", "2026-10-31"]]);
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
    expect(t).not.toContain("bis zum");
  });

  it("früheres Ende wegen der Kündigung des Vermieters: beide Tage, Termin nach dem geltenden, keine Aussage zur Wirksamkeit", () => {
    const frueher = { ende: tag("2027-04-30"), nachMieterkuendigung: { ende: tag("2027-05-31"), vermieterSchreibenVom: tag("2027-01-20") } };
    const t = alles(baueBestaetigung(eingabe(frueher)));
    expect(t).toContain("Nach Ihrer Kündigung würde das Mietverhältnis über die Wohnung");
    expect(t).toContain("am 31.05.2027 enden. Wegen meiner Kündigung vom 20.01.2027 gehe ich vom früheren Ende am 30.04.2027 aus.");
    expect(t).toContain("bis zum 30.04.2027");
    expect(t).not.toMatch(/wirksam|endet am/);
    expect(t).toMatch(PDF_ZEICHEN);
    const spaeter = alles(baueBestaetigung(eingabe({ ...frueher, datum: tag("2027-06-02") })));
    expect(spaeter).toContain("am 31.05.2027 geendet. Wegen meiner Kündigung");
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
