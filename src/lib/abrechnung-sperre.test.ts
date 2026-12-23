// Regeln fester Abrechnungen (Paket „sperre2“): Feld × Status × Art, Vergleich, Meldungen mit Grund und Weg.

import { describe, expect, it } from "vitest";
import { ABRECHNUNG_FELDER, festMeldung, geaenderteFesteFelder, grundlageMeldung, hauskostenMeldung, istFeldFest, istFesteAbrechnung, type AbrechnungFeld } from "./abrechnung-sperre";
import { bindendeAbrechnungBedingung } from "./buchung-sperre";

const STATUS = ["ENTWURF", "ERHALTEN", "VERSENDET", "ERLEDIGT"];
const FREI: AbrechnungFeld[] = ["status", "notiz", "versendetAm", "ergebnisFaelligAm", "dokumente"];

describe("feste Abrechnung", () => {
  it("nur Nebenkosten ab „versendet“; Hausgeld nie – dieselbe Bedingung wie die Sperre der Buchungen", () => {
    const fest = (art: string) => STATUS.filter((status) => istFesteAbrechnung({ art, status }));
    expect(fest("NEBENKOSTEN")).toEqual(["VERSENDET", "ERLEDIGT"]);
    expect(fest("HAUSGELD")).toEqual([]);
    expect(bindendeAbrechnungBedingung()).toEqual({ art: "NEBENKOSTEN", status: { in: fest("NEBENKOSTEN") } });
  });

  it("Feld × Status: im Entwurf und bei Hausgeld alles frei, sonst nur Status, Notiz, Versand, Fälligkeit, Dokumente", () => {
    const felder = Object.keys(ABRECHNUNG_FELDER) as AbrechnungFeld[];
    for (const status of STATUS) {
      expect(felder.filter((f) => istFeldFest(f, { art: "HAUSGELD", status }))).toEqual([]);
      const frei = felder.filter((f) => !istFeldFest(f, { art: "NEBENKOSTEN", status }));
      expect(frei).toEqual(["VERSENDET", "ERLEDIGT"].includes(status) ? FREI : felder);
    }
  });

  it("Vergleich: nennt geänderte feste Felder; nicht angegeben = bleibt; Datum nach Wert; Notiz frei", () => {
    const a = { art: "NEBENKOSTEN", status: "VERSENDET" };
    const alt = { jahr: 2025, gesamtCent: 100, ergebnisCent: null, zeitraumVon: new Date("2025-01-01"), notiz: "a", personen: 2 };
    expect(geaenderteFesteFelder(a, alt, { ...alt, zeitraumVon: new Date("2025-01-01"), notiz: "b", personen: undefined })).toEqual([]);
    expect(geaenderteFesteFelder(a, alt, { ...alt, gesamtCent: null, zeitraumVon: new Date("2025-02-01"), personen: null })).toEqual(["Beginn des Zeitraums", "Gesamtkosten", "Personenzahl"]);
    expect(geaenderteFesteFelder({ ...a, status: "ENTWURF" }, alt, { gesamtCent: 1 })).toEqual([]);
  });

  it("Meldungen nennen Grund und Weg", () => {
    expect(festMeldung("VERSENDET")).toBe(
      "Die Abrechnung ist versendet. Zum Ändern zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist.",
    );
    expect(festMeldung("ERLEDIGT", "Löschen")).toMatch(/^Die Abrechnung ist erledigt\. Zum Löschen zuerst/);
    const eine = { jahr: 2025, status: "VERSENDET", fuer: "Erika Muster" };
    expect(hauskostenMeldung(2025, [eine])).toBe(
      "Die Hauskosten 2025 stehen fest: Auf ihnen beruht die versendete Nebenkostenabrechnung 2025 für Erika Muster. Zum Ändern dort zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist.",
    );
    expect(hauskostenMeldung(2025, [eine, { ...eine, status: "ERLEDIGT", fuer: null }])).toMatch(/Auf ihnen beruhen 2 versendete bzw\. erledigte Nebenkostenabrechnungen \(für Erika Muster\)\./);
    expect(grundlageMeldung([{ ...eine, fuer: null }])).toBe("Diese Hausgeld-Abrechnung ist die Grundlage für die versendete Nebenkostenabrechnung 2025. Zum Löschen dort zuerst „Status ändern“ auf Entwurf.");
  });
});
