// Paket „nachzug2“: Mustertexte nennen die Mietsache je Art der Einheit über `mietsacheWort` (Wohnung, Haus,
// Stellplatz) – Nebenkosten-Schreiben und -Aufstellung, Zahlungserinnerung/Mahnung und Kaution über `mietsacheText`.

import { describe, expect, it } from "vitest";
import { EINHEIT_ARTEN, mietsacheWort } from "@/lib/nutzung";
import { mietsacheText, PDF_ZEICHEN } from "@/lib/schreiben/brief";
import { schluesselErlaeuterung, UMLAGESCHLUESSEL } from "./schluessel";
import { baueSchreiben, SCHREIBEN_VORLAGE, type SchreibenEingabe } from "./schreiben";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const ort = { strasse: "Ulmenstraße 8", plz: "09111", ort: "Chemnitz" };

function eingabe(art: SchreibenEingabe["mietsache"]["art"], bezeichnung: string): SchreibenEingabe {
  return {
    vermieter: [{ name: "Anna Beispiel", anschrift: "Beispielweg 1, 20095 Hamburg", vertretenDurch: null, email: null, telefon: null }],
    bank: null,
    mieter: ["Peter Garbe"],
    mietsache: { art, bezeichnung, ...ort },
    zeitraum: { von: tag("2025-01-01"), bis: tag("2025-12-31") },
    mietzeit: null,
    kostenCent: 12000,
    co2AbzugCent: 0,
    vorauszahlungenCent: 12000,
    ergebnisCent: 0,
    datum: tag("2026-02-01"),
    faelligAm: tag("2026-03-03"),
    ersatzAufteilung: false,
    neueVorauszahlung: null,
  };
}

describe("Wort für die Mietsache je Art", () => {
  it("Formen je Art; unbekannte Art gilt als Wohnung", () => {
    expect(EINHEIT_ARTEN.map((a) => mietsacheWort(a, "ihr"))).toEqual(["Ihrer Wohnung", "Ihres Hauses", "Ihres Stellplatzes"]);
    expect(EINHEIT_ARTEN.map((a) => mietsacheWort(a, "genitiv"))).toEqual(["der Wohnung", "des Hauses", "des Stellplatzes"]);
    expect(EINHEIT_ARTEN.map((a) => mietsacheWort(a, "akkusativ"))).toEqual(["die Wohnung", "das Haus", "den Stellplatz"]);
    expect(EINHEIT_ARTEN.map((a) => mietsacheWort(a, "wohnflaeche"))).toEqual(["Ihrer Wohnung", "Ihres Hauses", "der Mietsache"]);
    expect(mietsacheWort("UNBEKANNT", "ihr")).toBe("Ihrer Wohnung");
  });

  it("Erläuterung der Umlageschlüssel: Wohnung wortgleich wie bisher, Haus und Stellplatz mit eigenem Wort", () => {
    // Wortlaut bis Vorlage 1.1 (Wohnung) bleibt unverändert
    expect(schluesselErlaeuterung("WOHNFLAECHE", "WOHNUNG")).toBe("Die Kosten werden im Verhältnis der Wohnfläche Ihrer Wohnung zur Wohnfläche aller beteiligten Einheiten verteilt.");
    expect(schluesselErlaeuterung("MITEIGENTUM", "WOHNUNG")).toBe("Die Kosten werden nach dem Miteigentumsanteil der Wohnung verteilt, wie in der Gemeinschaft der Wohnungseigentümer.");
    expect(schluesselErlaeuterung("HAUSVERWALTUNG", "WOHNUNG")).toBe(
      "Der Betrag ist der Anteil der Wohnung laut Jahresabrechnung der Hausverwaltung; diese verteilt nach den Maßstäben der Wohnungseigentümergemeinschaft.",
    );
    expect(schluesselErlaeuterung("WOHNFLAECHE", "HAUS")).toContain("der Wohnfläche Ihres Hauses zur Wohnfläche");
    expect(schluesselErlaeuterung("MITEIGENTUM", "HAUS")).toContain("Miteigentumsanteil des Hauses verteilt");
    expect(schluesselErlaeuterung("HAUSVERWALTUNG", "HAUS")).toContain("der Anteil des Hauses laut");
    expect(schluesselErlaeuterung("WOHNFLAECHE", "STELLPLATZ")).toContain("der Wohnfläche der Mietsache zur Wohnfläche");
    expect(schluesselErlaeuterung("MITEIGENTUM", "STELLPLATZ")).toContain("Miteigentumsanteil des Stellplatzes");
    for (const art of EINHEIT_ARTEN) {
      for (const s of UMLAGESCHLUESSEL) {
        const t = schluesselErlaeuterung(s, art);
        expect(PDF_ZEICHEN.test(t), `${s}/${art}`).toBe(true);
        if (art !== "WOHNUNG") expect(t, `${s}/${art}`).not.toMatch(/Ihrer Wohnung|der Wohnung\b/);
      }
    }
  });

  it("Schreiben zur Nebenkostenabrechnung und Briefe (Mahnwesen, Kaution) je Art", () => {
    expect(baueSchreiben(eingabe("WOHNUNG", "OG")).absaetze[0]).toContain("Betriebskosten für die Wohnung „OG“ in Ulmenstraße 8");
    expect(baueSchreiben(eingabe("HAUS", "Haus")).absaetze[0]).toContain("Betriebskosten für das Haus „Haus“ in");
    const s = baueSchreiben(eingabe("STELLPLATZ", "Garage 1"));
    expect(s.absaetze[0]).toContain("Betriebskosten für den Stellplatz „Garage 1“ in");
    expect(s.fusszeile).toBe(`Mustertext ${SCHREIBEN_VORLAGE.version}, Stand ${SCHREIBEN_VORLAGE.stand}`);
    expect(SCHREIBEN_VORLAGE.version).toBe("1.2");
    expect(EINHEIT_ARTEN.map((art) => mietsacheText({ art, bezeichnung: "X", ...ort }))).toEqual(["die Wohnung „X“", "das Haus „X“", "den Stellplatz „X“"]);
  });
});
