// Paket „nachzug2“: Die Aufstellung der Nebenkostenabrechnung nennt die Mietsache je Art der Einheit (CO2-Kosten,
// Erläuterung der Umlageschlüssel) – reine Umformung, ohne Datenbank.

import { describe, expect, it } from "vitest";
import type { EinheitArt } from "@/lib/nutzung";
import { aufstellungAus } from "./nebenkosten-pdf";
import type { NebenkostenStand } from "./nebenkosten-stand";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

function stand(art: EinheitArt): NebenkostenStand {
  const zeile = { zeit: "ganzer Zeitraum" };
  return {
    abrechnung: { umlagefaehigCent: 50000, co2AnteilVermieterCent: 0, vorauszahlungGrundlage: null, vorauszahlungenCent: 40000, ergebnisCent: 10000, co2KostenCent: 8000, messdienst: null, co2AnteilVermieterProzent: null },
    posten: [
      { umlagefaehig: true, zeile, umlageschluessel: "WOHNFLAECHE", bezeichnung: "Grundsteuer", aufteilung: null, aufteilungVermerk: null, steuerermaessigung: null, lohnanteilCent: null },
      { umlagefaehig: true, zeile, umlageschluessel: "MITEIGENTUM", bezeichnung: "Versicherung", aufteilung: null, aufteilungVermerk: null, steuerermaessigung: null, lohnanteilCent: null },
    ],
    kostenzeitraum: { von: tag("2025-01-01"), bis: tag("2025-12-31") },
    mietzeit: null,
    mietzeitTage: 365,
    personen: null,
    mietverhaeltnis: { mieter: ["Peter Garbe"] },
    wohnung: { id: "w", bezeichnung: "E", art, wohnflaecheQm: art === "STELLPLATZ" ? null : 100, wohnobjekt: { strasse: "Ulmenstraße 8", plz: "09111", ort: "Chemnitz" } },
  } as unknown as NebenkostenStand;
}

describe("Aufstellung je Art der Einheit", () => {
  it("Wohnung wie bisher, Haus und Stellplatz mit eigenem Wort", () => {
    const w = aufstellungAus(stand("WOHNUNG"));
    expect(w.co2![0]).toBe("CO2-Kosten Ihrer Wohnung laut Heizkostenabrechnung: 80,00\u00A0€.");
    expect(w.erlaeuterungen.join(" ")).toContain("Wohnfläche Ihrer Wohnung");
    const h = aufstellungAus(stand("HAUS"));
    expect(h.co2![0]).toMatch(/^CO2-Kosten Ihres Hauses laut Heizkostenabrechnung/);
    expect(h.erlaeuterungen.join(" ")).toContain("Wohnfläche Ihres Hauses");
    expect(h.erlaeuterungen.join(" ")).toContain("Miteigentumsanteil des Hauses");
    const s = aufstellungAus(stand("STELLPLATZ"));
    expect(s.co2![0]).toMatch(/^CO2-Kosten Ihres Stellplatzes/);
    expect(s.erlaeuterungen.join(" ")).toContain("im Verhältnis der Fläche der Mietsache");
    for (const a of [h, s]) expect([...a.erlaeuterungen, ...a.co2!].join(" ")).not.toMatch(/Wohnung\b/);
  });
});
