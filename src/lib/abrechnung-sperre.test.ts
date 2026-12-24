// Regeln fester Abrechnungen (Paket „sperre2“): Feld × Status × Art, Vergleich, Meldungen mit Grund und Weg.

import { describe, expect, it } from "vitest";
import {
  ausgenommeneFeste,
  begruendungFehler,
  beteiligungMeldung,
  type BeteiligungsEinheit,
  ABRECHNUNG_FELDER,
  festMeldung,
  geaenderteFesteFelder,
  geaenderteFestePosten,
  geaenderteGrundsteuerFelder,
  grundlageMeldung,
  grundsteuerMeldung,
  hauskostenMeldung,
  hauspostenMeldung,
  istFeldFest,
  istFesteAbrechnung,
  nachtragHinweis,
  type AbrechnungFeld,
} from "./abrechnung-sperre";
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
      "Auf den Hauskosten 2025 beruht die versendete Nebenkostenabrechnung 2025 für Erika Muster: Jahr, Zeitraum und die schon abgerechneten Posten sind fest, und die Hauskosten lassen sich nicht löschen; neue Posten lassen sich ergänzen. Zum Ändern dort zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist.",
    );
    expect(hauskostenMeldung(2025, [eine, { ...eine, status: "ERLEDIGT", fuer: null }])).toMatch(/^Auf den Hauskosten 2025 beruhen 2 versendete bzw\. erledigte Nebenkostenabrechnungen \(für Erika Muster\): /);
    expect(grundlageMeldung([{ ...eine, fuer: null }])).toBe("Diese Hausgeld-Abrechnung ist die Grundlage für die versendete Nebenkostenabrechnung 2025. Zum Löschen dort zuerst „Status ändern“ auf Entwurf.");
  });
});

describe("Quellen einer festen Abrechnung (Paket „sperre3“)", () => {
  const eva = { jahr: 2025, status: "VERSENDET", fuer: "Eva Erd" };
  const feste = new Set(["a"]);
  const werte = { betragCent: 100, umlageschluessel: "WOHNFLAECHE", einheitIds: ["x", "y"], einzelbetraege: null, buchungId: null };
  const alt = [
    { id: "a", bezeichnung: "Versicherung", werte },
    { id: "b", bezeichnung: "Winterdienst", werte },
  ];
  const namen = (neu: Parameters<typeof geaenderteFestePosten>[2]) => geaenderteFestePosten(feste, alt, neu).map((p) => p.bezeichnung);

  it("frei: neue Posten, andere Reihenfolge, Ändern und Entfernen nicht abgerechneter Posten, gleiche Einheiten anders sortiert", () => {
    expect(namen(alt)).toEqual([]);
    expect(namen([{ id: null, bezeichnung: "Neu", werte }, ...[...alt].reverse()])).toEqual([]);
    expect(namen([alt[0], { ...alt[1], werte: { ...werte, betragCent: 1 } }])).toEqual([]);
    expect(namen([alt[0]])).toEqual([]);
    expect(namen([{ ...alt[0], werte: { ...werte, einheitIds: ["y", "x"], einzelbetraege: undefined } }])).toEqual([]);
    expect(geaenderteFestePosten(new Set(), alt, [])).toEqual([]);
  });

  it("fest: Entfernen und jede Änderung eines abgerechneten Postens", () => {
    expect(namen([alt[1]])).toEqual(["Versicherung"]);
    expect(namen([{ ...alt[0], id: null }, alt[1]])).toEqual(["Versicherung"]);
    for (const teil of [{ betragCent: 101 }, { umlageschluessel: "PERSONEN" }, { einheitIds: ["x"] }, { einzelbetraege: { x: 100 } }, { buchungId: "bu" }]) {
      expect(namen([{ ...alt[0], werte: { ...werte, ...teil } }]), JSON.stringify(teil)).toEqual(["Versicherung"]);
    }
  });

  it("Grundsteuer: nur Jahr und Betrag sind fest", () => {
    expect(geaenderteGrundsteuerFelder({ jahr: 2025, betragCent: 1 }, { jahr: 2025, betragCent: 1 })).toEqual([]);
    expect(geaenderteGrundsteuerFelder({ jahr: 2025, betragCent: 1 }, { jahr: 2024, betragCent: 2 })).toEqual(["Jahr", "Jahresbetrag"]);
  });

  it("Meldungen nennen Grund und Weg; der Nachtrag sagt, wer den Anteil trägt", () => {
    const weg = "zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist.";
    expect(hauspostenMeldung("Versicherung", [eva])).toBe(`Der Posten „Versicherung“ steht fest: Auf ihm beruht die versendete Nebenkostenabrechnung 2025 für Eva Erd. Zum Ändern oder Entfernen dort ${weg}`);
    expect(grundsteuerMeldung(2025, [{ ...eva, status: "ERLEDIGT", fuer: null }])).toBe(`Die Grundsteuer 2025 steht fest: Auf ihr beruht die erledigte Nebenkostenabrechnung 2025. Zum Ändern oder Löschen dort ${weg}`);
    expect(nachtragHinweis([])).toBeNull();
    expect(nachtragHinweis([eva])).toBe(
      "Die Abrechnung für Eva Erd ist schon versendet. Ein neuer oder geänderter Posten wird ihr nicht mehr zugerechnet; die übrigen Mieter tragen nur ihren eigenen Anteil, der Anteil von Eva Erd bleibt beim Vermieter.",
    );
    expect(nachtragHinweis([{ ...eva, fuer: null }])).toMatch(/^Die Abrechnung für einen Mieter ist schon versendet\..* der Anteil dieses Mieters bleibt beim Vermieter\.$/);
    expect(nachtragHinweis([eva, { ...eva, fuer: "Otto Ober" }])).toMatch(/^Die Abrechnungen für Eva Erd; Otto Ober sind schon versendet\..* ihnen nicht mehr .*Anteil von Eva Erd; Otto Ober bleibt/);
    expect(nachtragHinweis([eva, { ...eva, fuer: null }])).toMatch(/^Die Abrechnungen für 2 Mieter .*der Anteil dieser Mieter bleibt/);
  });
});

describe("Regel 3, Beteiligung (Paket „kaution2“): schon abgerechnete Einheit nicht ausnehmen", () => {
  const eva = { jahr: 2025, status: "VERSENDET", fuer: "Eva Erd" };
  const e = (id: string, art = "WOHNUNG", feste: BeteiligungsEinheit["feste"] = []): BeteiligungsEinheit => ({ id, bezeichnung: id.toUpperCase(), art, feste });
  const haus = [e("eg", "WOHNUNG", [eva]), e("og"), e("dg"), e("garage", "STELLPLATZ")];
  const wahl = (einheitIds: string[], einzelbetraege: Record<string, number> | null = null) => ({ einheitIds, einzelbetraege });
  const aus = (vorher: string[] | null, nachher: string[], einheiten = haus) => ausgenommeneFeste(einheiten, vorher && wahl(vorher), wahl(nachher)).map((x) => x.id);

  it("neuer Posten: ohne EG abgelehnt; alle, mit EG und nur Stellplatz erlaubt", () => {
    expect(aus(null, ["og", "dg"])).toEqual(["eg"]);
    expect(aus(null, ["og", "garage"])).toEqual(["eg"]);
    expect(aus(null, [])).toEqual([]);
    expect(aus(null, ["eg", "og"])).toEqual([]);
    expect(aus(null, ["garage"])).toEqual([]);
  });

  it("geänderter Posten: neu ausnehmen abgelehnt, bisher nicht beteiligt bleibt möglich", () => {
    expect(aus([], ["og", "dg"])).toEqual(["eg"]);
    expect(aus(["eg", "og"], ["og"])).toEqual(["eg"]);
    expect(aus(["og", "dg"], ["og"])).toEqual([]);
    // Paket „nacharbeit3“: Ein Posten nur für Stellplätze hat die Wohnung nicht ausgenommen; der Wechsel auf „nur OG“ tut es.
    expect(aus(["garage"], ["og"])).toEqual(["eg"]);
  });

  it("Paket „nacharbeit3“: bei „direkt“ sind 0 € und ein fehlender Betrag wie Ausnehmen, jeder andere Betrag nicht", () => {
    const direkt = (einzel: Record<string, number>, ids: string[] = [], vorher: Parameters<typeof ausgenommeneFeste>[1] = null) => ausgenommeneFeste(haus, vorher, wahl(ids, einzel)).map((x) => x.id);
    expect(direkt({ eg: 0, og: 5_000, dg: 5_000 })).toEqual(["eg"]);
    expect(direkt({ og: 5_000, dg: 5_000 })).toEqual(["eg"]);
    expect(direkt({ eg: 100, og: 5_000, dg: 0 })).toEqual([]);
    expect(direkt({ eg: -100, og: 5_000 })).toEqual([]);
    // Paket „kuendigung“: Kleinstbeträge unter 1,00 € (auch als Gutschrift) umgehen die Begründung nicht
    expect(direkt({ eg: 1, og: 5_000 })).toEqual(["eg"]);
    expect(direkt({ eg: 99, og: 5_000 })).toEqual(["eg"]);
    expect(direkt({ eg: -99, og: 5_000 })).toEqual(["eg"]);
    expect(direkt({ eg: 50, og: 50, dg: 50 })).toEqual([]);
    // niemand trägt etwas bzw. nur der Stellplatz: niemand ist ausgenommen
    expect(direkt({ eg: 0, og: 0, dg: 0 })).toEqual([]);
    expect(direkt({ garage: 5_000 }, ["garage"])).toEqual([]);
    // schon bisher 0 €: bleibt möglich; bisher nach Fläche beteiligt: abgelehnt
    expect(direkt({ eg: 0, og: 6_000 }, [], wahl([], { eg: 0, og: 5_000 }))).toEqual([]);
    expect(direkt({ eg: 0, og: 6_000 }, [], wahl([]))).toEqual(["eg"]);
  });

  it("Paket „nacharbeit3“: Begründung 10 bis 300 Zeichen; leer ist kein Formfehler", () => {
    expect(begruendungFehler(null)).toBeNull();
    expect(begruendungFehler("Aufzug")).toMatch(/mindestens 10 Zeichen/);
    expect(begruendungFehler("Aufzug nur für OG und DG")).toBeNull();
    expect(begruendungFehler("x".repeat(300))).toBeNull();
    expect(begruendungFehler("x".repeat(301))).toBe("Höchstens 300 Zeichen.");
  });

  it("Stellplatz mit fester Abrechnung zählt nur unter Stellplätzen; ohne feste Abrechnung nie", () => {
    const mit = [e("eg"), e("og"), e("g1", "STELLPLATZ", [eva]), e("g2", "STELLPLATZ")];
    expect(aus(null, [], mit)).toEqual([]);
    expect(aus(null, ["g2"], mit)).toEqual(["g1"]);
    expect(aus(null, ["og"], [e("eg"), e("og")])).toEqual([]);
  });

  it("Meldung nennt Einheit, Posten, Abrechnung, Folge und Weg", () => {
    expect(beteiligungMeldung("Winterdienst", haus[0])).toBe(
      "„EG“ lässt sich beim Posten „Winterdienst“ nicht ausnehmen, denn die versendete Nebenkostenabrechnung 2025 für Eva Erd besteht schon: Sonst trügen die übrigen Mieter den Anteil mit. " +
        "Bleibt die Einheit beteiligt, trägt der Vermieter ihn. Zum Ausnehmen dort zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist. " +
        "Betrifft der Posten die Einheit nicht (z. B. „Aufzug nur für OG und DG“), lässt sie sich mit einer Begründung ausnehmen; bei „direkt“ gilt das auch für Beträge unter 1,00 €.",
    );
  });
});
