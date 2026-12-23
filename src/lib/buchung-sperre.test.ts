// Paket „sperre“: Regeln der Sperre gebundener Buchungen (reine Funktionen, `src/lib/buchung-sperre.ts`).

import { describe, expect, it } from "vitest";
import {
  abrechnungsBindung,
  aenderungsMeldung,
  geaenderteGesperrteFelder,
  sperreVon,
  verteilungsSperre,
  type BindendeAbrechnung,
  type SperrBuchung,
  herkunftHinweis,
  verteilungsRueckfrage,
} from "./buchung-sperre";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const buchung = (x: Partial<SperrBuchung> = {}): SperrBuchung => ({
  id: "b1",
  art: "AUSGABE",
  kategorie: "VERSICHERUNG",
  datum: d("2025-03-03"),
  mietverhaeltnisId: null,
  verteilungJahre: null,
  restAnsetzenJahr: null,
  ...x,
});
const abrechnung = (x: Partial<BindendeAbrechnung> = {}): BindendeAbrechnung => ({
  id: "a1",
  jahr: 2025,
  status: "VERSENDET",
  fuer: "Erika Muster",
  href: "/abrechnungen/a1",
  herkunft: [],
  vorauszahlungen: null,
  ...x,
});

describe("Regel 1: Buchung in einer versendeten Nebenkostenabrechnung", () => {
  it("Posten mit Herkunft (auch über Hauskosten) bindet; andere Buchung nicht", () => {
    const a = abrechnung({ herkunft: ["b1"] });
    expect(abrechnungsBindung(buchung(), [a])?.id).toBe("a1");
    expect(abrechnungsBindung(buchung({ id: "b2" }), [a])).toBeNull();
  });

  it("Vorauszahlung bei Grundlage „gezahlt“: im Zeitraum der Mietzeit gebunden, außerhalb nicht", () => {
    const a = abrechnung({ vorauszahlungen: { mietverhaeltnisId: "mv1", von: d("2025-01-01"), bis: d("2025-12-31") } });
    const vz = (datum: string, x: Partial<SperrBuchung> = {}) => buchung({ art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", mietverhaeltnisId: "mv1", datum: d(datum), ...x });
    expect(abrechnungsBindung(vz("2025-03-03"), [a])?.id).toBe("a1");
    expect(abrechnungsBindung(vz("2025-12-31"), [a])?.id).toBe("a1");
    expect(abrechnungsBindung(vz("2026-01-03"), [a])).toBeNull();
    // anderes Mietverhältnis, Miete statt Vorauszahlung, Nachzahlung (Kategorie Nebenkostenabrechnung)
    expect(abrechnungsBindung(vz("2025-03-03", { mietverhaeltnisId: "mv2" }), [a])).toBeNull();
    expect(abrechnungsBindung(vz("2025-03-03", { kategorie: "MIETE" }), [a])).toBeNull();
    expect(abrechnungsBindung(vz("2025-03-03", { kategorie: "NEBENKOSTEN_ABRECHNUNG" }), [a])).toBeNull();
  });

  it("Teil-Mietzeit: Auszug zum 30.06. – Vorauszahlung im Juli (Altmieter zahlt nach) gehört nicht dazu", () => {
    const a = abrechnung({ vorauszahlungen: { mietverhaeltnisId: "mv1", von: d("2025-01-01"), bis: d("2025-06-30") } });
    const vz = (datum: string) => buchung({ art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", mietverhaeltnisId: "mv1", datum: d(datum) });
    expect(abrechnungsBindung(vz("2025-06-30"), [a])?.id).toBe("a1");
    expect(abrechnungsBindung(vz("2025-07-01"), [a])).toBeNull();
  });

  it("Meldung nennt Zustand, Jahr, Mieter und den Weg; ohne Bereich ohne Mieter", () => {
    expect(sperreVon(buchung(), [abrechnung({ herkunft: ["b1"] })], 2026)?.meldung).toBe(
      "Diese Buchung steht in der versendeten Nebenkostenabrechnung 2025 für Erika Muster – erst die Abrechnung auf „Entwurf“ zurücksetzen (an der Abrechnung „Status ändern“).",
    );
    expect(sperreVon(buchung(), [abrechnung({ herkunft: ["b1"], status: "ERLEDIGT", fuer: null })], 2026)?.meldung).toMatch(/^Diese Buchung steht in der erledigten Nebenkostenabrechnung 2025 – erst/);
  });
});

describe("Regel 2: steuerlich verteilt, erstes Jahr abgelaufen", () => {
  const verteilt = (datum: string, jahre: number, rest: number | null = null) =>
    buchung({ kategorie: "INSTANDHALTUNG", datum: d(datum), verteilungJahre: jahre, restAnsetzenJahr: rest });

  it("Zahlung 2025 auf 3 Jahre: im Jahr 2026 gesperrt (2025–2027), im Jahr 2025 noch nicht", () => {
    expect(verteilungsSperre(verteilt("2025-05-10", 3), 2026)).toEqual({ von: 2025, bis: 2027 });
    expect(verteilungsSperre(verteilt("2025-05-10", 3), 2025)).toBeNull();
    expect(verteilungsSperre(verteilt("2025-12-31", 2), 2026)).toEqual({ von: 2025, bis: 2026 });
  });

  it("beginnt im laufenden Jahr → keine Sperre; nicht verteilt → keine Sperre", () => {
    expect(sperreVon(verteilt("2026-05-10", 3), [], 2026)).toBeNull();
    expect(sperreVon(buchung({ datum: d("2020-01-01") }), [], 2026)).toBeNull();
  });

  it("Meldung mit Zeitraum und Weg; mit angesetztem Rest endet er im Jahr des Rests, der Weg ist derselbe", () => {
    expect(sperreVon(verteilt("2025-05-10", 3), [], 2026)?.meldung).toBe(
      "Diese Buchung ist steuerlich auf 2025–2027 verteilt, 2025 ist abgelaufen – erst die Verteilung aufheben (Buchung bearbeiten, „Steuerlich verteilen“ auf „nicht verteilen“).",
    );
    const mitRest = sperreVon(verteilt("2024-05-10", 5, 2026), [], 2026);
    expect(mitRest).toMatchObject({ grund: "verteilung", von: 2024, bis: 2026 });
    expect(mitRest?.meldung).toMatch(/2024–2026 verteilt.*erst die Verteilung aufheben/);
  });

  it("Abrechnung geht vor Verteilung", () => {
    expect(sperreVon(verteilt("2025-05-10", 3), [abrechnung({ herkunft: ["b1"] })], 2026)?.grund).toBe("abrechnung");
  });
});

describe("Regel 3: gesperrte Felder beim Ändern", () => {
  const alt = { art: "AUSGABE", kategorie: "VERSICHERUNG", betragCent: 10_000, datum: d("2025-03-03"), mietverhaeltnisId: null, steuerrelevant: true };

  it("Betrag und Datum geändert → beide genannt; Beschreibung/Beleg sind nicht Teil der Prüfung", () => {
    expect(geaenderteGesperrteFelder(alt, { ...alt })).toEqual([]);
    expect(geaenderteGesperrteFelder(alt, { ...alt, datum: d("2025-03-03") })).toEqual([]);
    expect(geaenderteGesperrteFelder(alt, { ...alt, betragCent: 10_001, datum: d("2025-03-04") })).toEqual(["Betrag", "Datum"]);
    expect(geaenderteGesperrteFelder(alt, { ...alt, steuerrelevant: false, mietverhaeltnisId: "mv1" })).toEqual(["Mietverhältnis", "„steuerrelevant“"]);
  });

  it("Meldung: ein Feld bzw. mehrere mit „und“", () => {
    const s = sperreVon(buchung(), [abrechnung({ herkunft: ["b1"] })], 2026)!;
    expect(aenderungsMeldung(["Betrag"], s)).toMatch(/^Betrag lässt sich nicht mehr ändern\. Diese Buchung steht/);
    expect(aenderungsMeldung(["Art", "Betrag", "Datum"], s)).toMatch(/^Art, Betrag und Datum lassen sich nicht mehr ändern\./);
  });
});

describe("Regel 5: Verteilung mit abgelaufenem ersten Jahr nur mit Bestätigung ändern", () => {
  const alt = { datum: d("2025-05-10"), verteilungJahre: 3, restAnsetzenJahr: null };

  it("aufheben, Jahre ändern, Rest ansetzen bzw. zurücknehmen → Text; unverändert → keine", () => {
    expect(verteilungsRueckfrage(alt, { verteilungJahre: null, restAnsetzenJahr: null }, 2026)).toBe(
      "Die Verteilung läuft seit 2025. Ist 2025 schon erklärt? Dann ändert das Aufheben die Zahlen der Folgejahre.",
    );
    expect(verteilungsRueckfrage(alt, { verteilungJahre: 4, restAnsetzenJahr: null }, 2026)).toMatch(/Dann ändert das die Zahlen/);
    expect(verteilungsRueckfrage(alt, { verteilungJahre: 3, restAnsetzenJahr: 2026 }, 2026)).not.toBeNull();
    expect(verteilungsRueckfrage({ ...alt, restAnsetzenJahr: 2026 }, { verteilungJahre: 3, restAnsetzenJahr: null }, 2026)).not.toBeNull();
    expect(verteilungsRueckfrage(alt, { verteilungJahre: 3, restAnsetzenJahr: null }, 2026)).toBeNull();
  });

  it("Jahr der Zahlung läuft noch oder vorher nicht verteilt → keine", () => {
    expect(verteilungsRueckfrage(alt, { verteilungJahre: null, restAnsetzenJahr: null }, 2025)).toBeNull();
    expect(verteilungsRueckfrage({ ...alt, verteilungJahre: null }, { verteilungJahre: 3, restAnsetzenJahr: null }, 2026)).toBeNull();
  });
});

describe("Regel 6: Hinweis beim Löschen, welche Posten die Herkunft verlieren", () => {
  it("ein bzw. mehrere Posten; außerhalb des Bereichs ohne Bezeichnung; keiner → null", () => {
    const entwurf = { art: "abrechnung" as const, posten: "Versicherung", jahr: 2025, status: "ENTWURF" };
    expect(herkunftHinweis([])).toBeNull();
    expect(herkunftHinweis([entwurf])).toBe(
      "Daraus stammt der Posten „Versicherung“ der Nebenkostenabrechnung 2025 (Entwurf); er bleibt mit seinem Betrag stehen und verliert die Herkunft.",
    );
    expect(herkunftHinweis([{ ...entwurf, posten: null, status: "ERHALTEN" }, { art: "hauskosten", posten: "Müll", jahr: 2025 }])).toBe(
      "Daraus stammen ein Posten der Nebenkostenabrechnung 2025 (erhalten) und der Posten „Müll“ der Hauskosten 2025; sie bleiben mit ihrem Betrag stehen und verlieren die Herkunft.",
    );
  });
});
