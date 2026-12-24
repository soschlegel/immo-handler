// Pakete „nachzug2“ und „schreiben2“: Die Aufstellung der Nebenkostenabrechnung nennt die Mietsache je Art der Einheit
// (CO2-Kosten, Erläuterungen, Spalten); Mieterwechsel, zweite Fläche, Differenz zu den Posten – ohne Datenbank.

import { describe, expect, it } from "vitest";
import type { EinheitArt } from "@/lib/nutzung";
import { aufstellungAus } from "./nebenkosten-aufstellung";
import type { NebenkostenStand } from "./nebenkosten-stand";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

function stand(art: EinheitArt, p: { teil?: boolean; umlage?: number } = {}): NebenkostenStand {
  const zeile = (bezeichnung: string, cent: number) => ({ bezeichnung, gesamtCent: 100_000, einheitCent: 30_000, verteilung: "x", mietzeit: "306 von 365 Tagen", betrag: `${cent}`, betragCent: cent });
  const posten = { umlagefaehig: true, kostenart: 1, aufteilungVermerk: null, steuerermaessigung: null, lohnanteilCent: null };
  return {
    abrechnung: { umlagefaehigCent: p.umlage ?? 50_000, co2AnteilVermieterCent: 0, vorauszahlungGrundlage: null, vorauszahlungenText: null, vorauszahlungenCent: 40_000, ergebnisCent: 10_000, co2KostenCent: 8000, messdienst: "Musterdienst", co2AnteilVermieterProzent: null },
    posten: [
      { ...posten, zeile: zeile("Grundsteuer", 25_000), betragCent: 25_000, umlageschluessel: "WOHNFLAECHE", bezeichnung: "Grundsteuer", aufteilungImSchreiben: "TAGE" },
      { ...posten, zeile: zeile("Heizung", 25_000), betragCent: 25_000, umlageschluessel: "MITEIGENTUM", bezeichnung: "Heizung", kostenart: 4, aufteilungImSchreiben: "GRADTAGE" },
    ],
    kostenzeitraum: { von: tag("2025-01-01"), bis: tag("2025-12-31") },
    mietzeit: p.teil ? { von: tag("2025-03-01"), bis: tag("2025-12-31") } : null,
    mietzeitTage: p.teil ? 306 : 365,
    personen: null,
    mietverhaeltnis: { mieter: ["Peter Garbe"] },
    wohnung: { id: "w", bezeichnung: "E", art, wohnflaecheQm: art === "STELLPLATZ" ? null : 100, anschrift: { strasse: "Ulmenstraße 8", plz: "09111", ort: "Chemnitz" } },
  } as unknown as NebenkostenStand;
}

const text = (a: ReturnType<typeof aufstellungAus>) => a.erlaeuterungen.map((e) => `${e.titel}: ${e.text}`).join("\n");

describe("Aufstellung je Art der Einheit", () => {
  it("Wohnung, Haus und Stellplatz mit eigenem Wort", () => {
    const w = text(aufstellungAus(stand("WOHNUNG")));
    expect(w).toContain("CO2-Kosten Ihrer Wohnung laut Heizkostenabrechnung (Musterdienst): 80,00\u00A0€.");
    expect(w).toContain("Wohnfläche Ihrer Wohnung");
    const h = text(aufstellungAus(stand("HAUS")));
    expect(h).toContain("CO2-Kosten Ihres Hauses laut Heizkostenabrechnung");
    expect(h).toContain("Wohnfläche Ihres Hauses");
    expect(h).toContain("Miteigentumsanteil des Hauses");
    const st = text(aufstellungAus(stand("STELLPLATZ")));
    expect(st).toContain("CO2-Kosten Ihres Stellplatzes");
    expect(st).toContain("im Verhältnis der Fläche der Mietsache");
    for (const a of [h, st]) expect(a).not.toMatch(/Wohnung\b/);
  });

  it("Teil-Mietzeit im Titel, Mieterwechsel je Maßstab, zweite Fläche, Stufe, Messdienst", () => {
    const a = aufstellungAus(stand("WOHNUNG", { teil: true }), { messdienstFlaeche: 9_800, co2Stufe: 4 });
    expect(a.titel).toBe("Aufstellung der Betriebskosten 01.03.2025 bis 31.12.2025");
    expect(a.unterzeilen).toEqual(["Ulmenstraße 8 (E), 09111 Chemnitz · Mieter: Peter Garbe", "Abrechnungszeitraum 01.01.2025 bis 31.12.2025 · Ihre Mietzeit darin: 306 Tage"]);
    expect(a.tabelle.spalten).toHaveLength(6);
    const t = text(a);
    expect(t).toMatch(/Mieterwechsel: Aufgeteilt nach Gradtagen.*§ 9b Heizkostenverordnung.*: Heizung\.\nMieterwechsel: Aufgeteilt nach Tagen Ihrer Mietzeit: Grundsteuer\./);
    expect(t).toContain("Angesetzt sind 100,00 m². Der Messdienst rechnet in seiner Abrechnung mit 98,00 m²");
    expect(t).toContain("Stufe 4 von 10");
    expect(t).toContain("Für die Wohnung sind es im ganzen Abrechnungszeitraum 300,00\u00A0€; auf Ihre Mietzeit entfallen davon 250,00\u00A0€.");
  });

  it("weichen die Posten von den umlagefähigen Kosten ab, steht die Differenz als Zeile da", () => {
    const a = aufstellungAus(stand("WOHNUNG", { umlage: 60_000 }));
    expect(a.tabelle.zeilen.at(-1)).toEqual(expect.arrayContaining(["Weitere Betriebskosten", "100,00\u00A0€"]));
    expect(a.summe[1]).toBe("600,00\u00A0€");
  });
});
