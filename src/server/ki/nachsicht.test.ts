import { describe, expect, it } from "vitest";
import { KI_GRENZEN, kiErgebnisSchema } from "./ergebnis";
import { leseKiAntwortNachsichtig } from "./nachsicht";

const gut = {
  art: "HAUSGELD",
  dokumentArt: "HAUSGELDABRECHNUNG",
  titel: "Hausgeldabrechnung 2025",
  jahr: 2025,
  zeitraumVon: "2025-01-01",
  zeitraumBis: "2025-12-31",
  absender: "HV Nord",
  gesamtbetrag: 3012.5,
  umlagefaehig: 1800.1,
  nichtUmlagefaehig: 1212.4,
  vorauszahlungen: 2880,
  ergebnis: 132.5,
  messdienst: null,
  co2KostenGesamt: null,
  co2AnteilVermieterProzent: null,
  co2AnteilVermieterBetrag: null,
  ruecklageZufuehrung: 780,
  ruecklageEntnahme: null,
  posten: [{ bezeichnung: "Grundsteuer", betrag: 300.12, umlagefaehig: true, schluessel: "MEA", steuerermaessigung: null, lohnanteil: null }],
  hinweise: "Frist beachten",
  zusammenfassung: "Nachzahlung.",
};

describe("KI-Antwort nachsichtig lesen", () => {
  it("eine gültige Antwort bleibt unverändert", () => {
    expect(leseKiAntwortNachsichtig(gut)).toEqual(gut);
  });

  it("überlange Texte und zu viele Posten werden gekürzt und vermerkt; das Ergebnis besteht das strenge Schema", () => {
    const r = leseKiAntwortNachsichtig({
      ...gut,
      titel: "T".repeat(400),
      posten: Array.from({ length: 250 }, (_, i) => ({ ...gut.posten[0], bezeichnung: `P${i}`.padEnd(i === 0 ? 500 : 3, "x") })),
    })!;
    expect(r.titel).toHaveLength(KI_GRENZEN.titel);
    expect(r.titel!.endsWith("…")).toBe(true);
    expect(r.posten).toHaveLength(KI_GRENZEN.posten);
    expect(r.posten[0].bezeichnung).toHaveLength(KI_GRENZEN.bezeichnung);
    expect(r.hinweise).toBe("Frist beachten\n\n[Hinweis der App: gekürzt: posten (250 → 200), posten.bezeichnung, titel.]");
    expect(kiErgebnisSchema.safeParse(r).success).toBe(true);
  });

  it("einzelne ungültige Werte fallen weg (vermerkt); Posten ohne Bezeichnung entfallen", () => {
    const r = leseKiAntwortNachsichtig({ ...gut, gesamtbetrag: "3000", jahr: 2025.5, dokumentArt: "VERTRAG", posten: [gut.posten[0], { betrag: 5 }] })!;
    expect(r).toMatchObject({ gesamtbetrag: null, jahr: null, dokumentArt: null });
    expect(r.posten).toHaveLength(1);
    expect(r.hinweise).toContain("ungültig, weggelassen: jahr, 1 Posten ohne Bezeichnung, dokumentArt, gesamtbetrag");
  });

  it("überlange Hinweise der KI machen Platz für den Vermerk", () => {
    const r = leseKiAntwortNachsichtig({ ...gut, hinweise: "h".repeat(6000) })!;
    expect(r.hinweise!.length).toBeLessThanOrEqual(KI_GRENZEN.hinweise);
    expect(r.hinweise).toMatch(/\[Hinweis der App: gekürzt: hinweise\.\]$/);
  });

  it("Pflicht bleibt Pflicht: kein Objekt oder keine gültige Art → null", () => {
    expect(leseKiAntwortNachsichtig(null)).toBeNull();
    expect(leseKiAntwortNachsichtig([gut])).toBeNull();
    expect(leseKiAntwortNachsichtig({ ...gut, art: "KAUFVERTRAG" })).toBeNull();
  });
});
