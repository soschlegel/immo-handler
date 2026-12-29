// Unit-Tests der Auswertungen: Wahl in der Adresse, Kennzahlen, Restschuld, Zählen mit Selbstnutzung und Eigentümer, Vermögen.

import { describe, expect, it } from "vitest";
import { centFuer } from "@/lib/eigentum";
import { groessteGruppen, rechneAusgaben } from "./ausgaben";
import { zaehleBewegungen } from "./bewegungen";
import { rechneDarlehenVermoegen } from "./darlehen";
import { fehltText, zinsText } from "./darstellung";
import { kaltmieteJeQm, leerstand, rendite, renditeBasis } from "./kennzahlen";
import { restschuldAm } from "./restschuld";
import type { Bewegung, DarlehenStamm, EinheitStamm, Rahmen } from "./typen";
import { rechneUeberschuss } from "./ueberschuss";
import { auswertungHref, jahreListe, leseWahl, pdfHref, wahlAusPfad, wahlZuPfad } from "./wahl";

const tag = (t: string) => new Date(`${t}T00:00:00Z`);
const HEUTE = tag("2026-06-30");

const einheit = (id: string, a: Partial<EinheitStamm> = {}): EinheitStamm => ({
  id,
  titel: `Haus · ${id}`,
  art: "WOHNUNG",
  wohnobjektId: "o",
  flaecheHundertstelQm: 5000,
  kaufdatum: tag("2020-01-01"),
  kaufpreisCent: 20_000_000,
  selbstnutzungen: [],
  mietverhaeltnisse: [{ beginn: tag("2020-01-01"), ende: null, stufen: [{ gueltigAb: tag("2020-01-01"), kaltmieteCent: 60_000, nebenkostenVorauszahlungCent: null }] }],
  ...a,
});

const rahmen = (einheiten: EinheitStamm[], a: Partial<Rahmen> = {}): Rahmen => ({
  einheiten,
  objekte: [{ id: "o", name: "Haus" }],
  gewaehlteEinheiten: new Set(einheiten.map((e) => e.id)),
  gewaehlteObjekte: new Set(["o"]),
  teil: (cent) => cent,
  heute: HEUTE,
  ...a,
});

const bewegung = (a: Partial<Bewegung>): Bewegung => ({ jahr: 2025, monat: null, art: "EINNAHME", kategorie: "MIETE", betragCent: 60_000, anzahl: 12, wohnungId: "a", wohnobjektId: null, ...a });

describe("Wahl in der Adresse", () => {
  it("ohne Angabe das laufende Jahr und bis zu vier davor, soweit es Daten gibt", () => {
    expect(leseWahl({}, 2025, 2026).wahl).toMatchObject({ thema: "ueberschuss", von: 2025, bis: 2026, ort: null, eigentuemerId: null });
    expect(leseWahl({}, 2010, 2026).wahl).toMatchObject({ von: 2022, bis: 2026 });
  });
  it("vertauschte Jahre, zu langer Zeitraum mit Hinweis, Künftiges und Unsinn", () => {
    expect(leseWahl({ von: "2025", bis: "2023" }, 2020, 2026).wahl).toMatchObject({ von: 2023, bis: 2025 });
    const lang = leseWahl({ von: "2000", bis: "2025" }, 2000, 2026);
    expect(lang.wahl).toMatchObject({ von: 2016, bis: 2025 });
    expect(lang.hinweise.join()).toContain("höchstens 10 Jahre");
    expect(leseWahl({ von: "2030", bis: "2031" }, 2020, 2026).wahl).toMatchObject({ von: 2026, bis: 2026 });
    const unsinn = leseWahl({ reiter: "x", von: "abc", ort: "wohnung:../x" }, 2024, 2026);
    expect(unsinn.wahl).toMatchObject({ thema: "ueberschuss", von: 2024, bis: 2026, ort: null });
    expect(unsinn.hinweise).toHaveLength(2);
  });
  it("Adresse und PDF-Pfad führen zur selben Wahl zurück", () => {
    const wahl = { thema: "darlehen", von: 2022, bis: 2026, ort: { art: "wohnung", id: "c-1_x" }, eigentuemerId: "e1" } as const;
    const suche = Object.fromEntries(new URL(auswertungHref(wahl), "http://x").searchParams);
    expect(leseWahl(suche, 2020, 2026).wahl).toEqual(wahl);
    expect(wahlAusPfad(wahlZuPfad(wahl), 2026)).toEqual(wahl);
    expect(pdfHref({ ...wahl, ort: null, eigentuemerId: null })).toBe("/api/auswertungen/darlehen/2022-2026/alle/alle");
    for (const falsch of [["x", "2022-2026", "alle", "alle"], ["steuer", "2026-2022", "alle", "alle"], ["steuer", "2022-2027", "alle", "alle"], ["steuer", "2010-2026", "alle", "alle"], ["steuer", "2022-2026", "haus-1", "alle"], ["steuer", "2022-2026", "alle"]]) {
      expect(wahlAusPfad(falsch, 2026), falsch.join("/")).toBeNull();
    }
    expect(jahreListe({ von: 2024, bis: 2026 })).toEqual([2024, 2025, 2026]);
  });
});

describe("Kennzahlen", () => {
  const mit = new Set(["a", "b"]);
  it("Rendite auf den Kaufpreis; negativ bei Verlust", () => {
    const basis = renditeBasis([einheit("a")], 2025, HEUTE, mit);
    expect(basis).toEqual({ wert: 20_000_000, fehlt: [] });
    expect(rendite(720_000, basis, true).wert).toBe(360);
    expect(rendite(-100_000, basis, true).wert).toBe(-50);
    expect(rendite(0, basis, false)).toEqual({ wert: null, fehlt: ["Buchungen in diesem Jahr"] });
  });
  it("kein volles Jahr, fehlender Kaufpreis, fehlende Mietbuchungen → null mit Grund", () => {
    expect(renditeBasis([einheit("a")], 2026, HEUTE, mit).fehlt).toEqual(["Das Jahr ist noch nicht zu Ende."]);
    expect(renditeBasis([einheit("a"), einheit("b", { kaufpreisCent: null })], 2025, HEUTE, mit)).toEqual({ wert: null, fehlt: ["Kaufpreis: Haus · b"] });
    expect(renditeBasis([einheit("a", { kaufdatum: tag("2025-03-01") })], 2025, HEUTE, mit).fehlt[0]).toContain("Kaufjahr");
    expect(renditeBasis([einheit("a", { selbstnutzungen: [{ beginn: tag("2025-07-01"), ende: null }] })], 2025, HEUTE, mit).fehlt[0]).toContain("selbst genutzt");
    expect(renditeBasis([einheit("a")], 2025, HEUTE, new Set()).fehlt).toEqual(["Mietbuchungen 2025: Haus · a"]);
    // Noch nicht gekauft und ganzjährig selbst genutzt zählen nicht mit
    expect(renditeBasis([einheit("a"), einheit("b", { kaufdatum: tag("2026-01-01"), kaufpreisCent: null })], 2025, HEUTE, mit).wert).toBe(20_000_000);
    expect(renditeBasis([einheit("b", { selbstnutzungen: [{ beginn: tag("2020-01-01"), ende: null }] })], 2025, HEUTE, mit).wert).toBeNull();
  });
  it("Leerstand: taggenau, über den Jahreswechsel, ab Kaufdatum, im laufenden Jahr bis heute", () => {
    const mv = (beginn: string, ende: string | null) => ({ beginn: tag(beginn), ende: ende ? tag(ende) : null, stufen: [] });
    const e = einheit("a", { mietverhaeltnisse: [mv("2020-01-01", "2024-12-15"), mv("2025-01-11", null)] });
    expect(leerstand([e], 2024, HEUTE)).toEqual({ bp: { wert: 437, fehlt: [] }, tage: 16 });
    expect(leerstand([e], 2025, HEUTE).tage).toBe(10);
    expect(leerstand([einheit("a", { mietverhaeltnisse: [], kaufdatum: tag("2025-12-31") })], 2025, HEUTE)).toEqual({ bp: { wert: 10_000, fehlt: [] }, tage: 1 });
    // laufendes Jahr: 181 Tage bis 30.06.
    expect(leerstand([einheit("a", { mietverhaeltnisse: [mv("2026-04-01", null)] })], 2026, HEUTE).tage).toBe(90);
    // Selbstnutzung ist kein Leerstand
    expect(leerstand([einheit("a", { mietverhaeltnisse: [mv("2025-01-01", "2025-06-30")], selbstnutzungen: [{ beginn: tag("2025-07-01"), ende: null }] })], 2025, HEUTE).bp.wert).toBe(0);
    expect(leerstand([einheit("a", { mietverhaeltnisse: [], kaufdatum: null })], 2025, HEUTE)).toEqual({ bp: { wert: null, fehlt: ["Kaufdatum oder Mietverhältnis: Haus · a"] }, tage: null });
  });
  it("Kaltmiete je m² nach der Stufe am Stichtag, ohne Stellplätze; ohne Fläche null", () => {
    const stufen = [{ gueltigAb: tag("2020-01-01"), kaltmieteCent: 60_000, nebenkostenVorauszahlungCent: null }, { gueltigAb: tag("2025-07-01"), kaltmieteCent: 65_000, nebenkostenVorauszahlungCent: null }];
    const e = einheit("a", { mietverhaeltnisse: [{ beginn: tag("2020-01-01"), ende: null, stufen }] });
    expect(kaltmieteJeQm([e, einheit("s", { art: "STELLPLATZ", flaecheHundertstelQm: null })], 2024, HEUTE).wert).toBe(1200);
    expect(kaltmieteJeQm([e], 2025, HEUTE).wert).toBe(1300);
    expect(kaltmieteJeQm([e, einheit("b", { flaecheHundertstelQm: null })], 2025, HEUTE)).toEqual({ wert: null, fehlt: ["Wohnfläche: Haus · b"] });
    expect(kaltmieteJeQm([einheit("a", { mietverhaeltnisse: [] })], 2025, HEUTE).wert).toBeNull();
  });
});

describe("Zählen", () => {
  it("Selbstnutzung kürzt nur Ausgaben; gezählt + entfallen = Buchungsliste; Verlust negativ", () => {
    // 2025: 181 Tage selbst genutzt bis 30.06.
    const a = einheit("a", { selbstnutzungen: [{ beginn: tag("2025-01-01"), ende: tag("2025-06-30") }], mietverhaeltnisse: [] });
    const g = zaehleBewegungen([bewegung({ anzahl: 1, betragCent: 10_000 }), bewegung({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 30_001, anzahl: 12 })], rahmen([a, einheit("b")]), { selbstnutzung: "abziehen" });
    expect(g[1].jeBuchungCent).toBe(Math.round((30_001 * 184) / 365));
    expect(g[1].cent + g[1].entfallenCent).toBe(12 * 30_001);
    const u = rechneUeberschuss([2025], g, rahmen([a, einheit("b")]));
    expect(u.gesamt.ueberschussCent).toBe(10_000 - g[1].cent);
    expect(u.gesamt.ueberschussCent).toBeLessThan(0);
    expect(zaehleBewegungen([bewegung({ art: "AUSGABE", kategorie: "TILGUNG" })], rahmen([a, einheit("b")]), { selbstnutzung: "mitzaehlen" })[0].entfallenCent).toBe(0);
  });
  it("Buchungen am Objekt: bei einer Einheit zu ihr, bei mehreren eigener Ort; bei einzelner Einheit weggelassen", () => {
    const amObjekt = bewegung({ wohnungId: null, wohnobjektId: "o", art: "AUSGABE", kategorie: "VERSICHERUNG", anzahl: 1 });
    expect(zaehleBewegungen([amObjekt], rahmen([einheit("a")]), { selbstnutzung: "abziehen" })[0]).toMatchObject({ ortArt: "wohnung", ortId: "a" });
    expect(zaehleBewegungen([amObjekt], rahmen([einheit("a"), einheit("b")]), { selbstnutzung: "abziehen" })[0]).toMatchObject({ ortArt: "wohnobjekt", ortId: "o" });
    expect(zaehleBewegungen([amObjekt], rahmen([einheit("a"), einheit("b")], { gewaehlteEinheiten: new Set(["a"]), gewaehlteObjekte: new Set() }), { selbstnutzung: "abziehen" })).toEqual([]);
  });
  it("Anteile zweier Eigentümer ergeben je Buchung das Ganze", () => {
    const anteile = [{ eigentuemerId: "x", basispunkte: 3333 }, { eigentuemerId: "y", basispunkte: 6667 }];
    const teil = (id: string) => zaehleBewegungen([bewegung({ betragCent: 77_777 })], rahmen([einheit("a")], { teil: (c) => centFuer(c, anteile, id) }), { selbstnutzung: "abziehen" })[0].cent;
    expect(teil("x") + teil("y")).toBe(12 * 77_777);
  });
  it("Orte ergeben die Summe; Kategorien und größte Posten", () => {
    const r = rahmen([einheit("a"), einheit("b")]);
    const g = zaehleBewegungen(
      [bewegung({}), bewegung({ jahr: 2024, wohnungId: "b" }), bewegung({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 30_000 }), bewegung({ art: "AUSGABE", kategorie: "INSTANDHALTUNG", betragCent: 90_000, anzahl: 1, jahr: 2024, wohnungId: null, wohnobjektId: "o" })],
      r,
      { selbstnutzung: "abziehen" },
    );
    const u = rechneUeberschuss([2024, 2025], g, r);
    expect(u.orte.map((o) => [o.titel, o.gesamt.ueberschussCent])).toEqual([["Haus · a", 360_000], ["Haus · b", 720_000], ["Haus (am Objekt)", -90_000]]);
    expect(u.orte.reduce((s, o) => s + o.gesamt.ueberschussCent, 0)).toBe(u.gesamt.ueberschussCent);
    expect(u.jahre.map((j) => j.ueberschussCent)).toEqual([630_000, 360_000]);
    const a = rechneAusgaben([2024, 2025], g);
    expect(a.kategorien.map((k) => [k.kategorie, k.cent, k.anteilBp])).toEqual([["HAUSGELD", 360_000, 8000], ["INSTANDHALTUNG", 90_000, 2000]]);
    expect(groessteGruppen(g).map((x) => x.betragCent)).toEqual([90_000, 30_000]);
  });
});

const darlehen = (a: Partial<DarlehenStamm> = {}): DarlehenStamm => ({
  id: "d",
  bank: "Bank",
  ortTitel: "Haus · a",
  wohnungId: "a",
  wohnobjektId: null,
  betragCent: 12_000_000,
  zinssatzTausendstel: 3000,
  rateCent: 100_000,
  beginn: tag("2020-01-01"),
  ende: null,
  zinsbindungBis: tag("2030-01-31"),
  restschuldCent: 10_000_000,
  restschuldStand: tag("2025-12-31"),
  ...a,
});

describe("Restschuld", () => {
  it("eingetragener Stand, ein Monat vor und zurück", () => {
    expect(restschuldAm(darlehen(), tag("2025-12-31"))).toEqual({ cent: 10_000_000, art: "eingetragen", fehlt: null });
    expect(restschuldAm(darlehen(), tag("2026-01-31"))).toMatchObject({ cent: 9_925_000, art: "gerechnet" });
    expect(restschuldAm(darlehen(), tag("2025-11-30"))).toMatchObject({ cent: 10_074_813, art: "gerechnet" });
  });
  it("rückwärts nie über den Darlehensbetrag; ohne Beginn dann unbekannt", () => {
    expect(restschuldAm(darlehen({ beginn: tag("2010-01-01") }), tag("2012-12-31")).cent).toBe(12_000_000);
    expect(restschuldAm(darlehen({ beginn: null }), tag("2012-12-31"))).toEqual({ cent: null, art: null, fehlt: "Beginn des Darlehens" });
  });
  it("vor Beginn und nach Ende 0; ohne Stand ab Beginn; getilgt bleibt 0", () => {
    expect(restschuldAm(darlehen(), tag("2019-12-31"))).toMatchObject({ cent: 0, art: "vorBeginn" });
    expect(restschuldAm(darlehen({ ende: tag("2026-01-31") }), tag("2026-02-01"))).toMatchObject({ cent: 0, art: "beendet" });
    expect(restschuldAm(darlehen({ restschuldCent: null, restschuldStand: null }), tag("2020-02-29")).cent).toBe(11_930_000);
    expect(restschuldAm(darlehen({ restschuldCent: 50_000 }), tag("2026-12-31")).cent).toBe(0);
  });
  it("nennt das Fehlende statt zu schätzen", () => {
    expect(restschuldAm(darlehen({ rateCent: null, zinssatzTausendstel: null }), tag("2026-12-31")).fehlt).toBe("Rate und Zinssatz");
    expect(restschuldAm(darlehen({ restschuldStand: null, beginn: null }), tag("2026-12-31")).fehlt).toContain("Stichtag");
    expect(restschuldAm(darlehen(), tag("2030-12-31")).fehlt).toContain("Zinsbindung am 31.01.2030");
    expect(restschuldAm(darlehen({ rateCent: 20_000 }), tag("2026-12-31")).fehlt).toContain("höher ist als die Zinsen");
  });
});

describe("Darlehen und Vermögen", () => {
  it("Kaufpreis gegen Restschuld am Stichtag; Zinsen und Tilgung laut Buchungen", () => {
    const r = rahmen([einheit("a"), einheit("b", { kaufdatum: tag("2026-02-01") })]);
    const g = zaehleBewegungen([bewegung({ art: "AUSGABE", kategorie: "TILGUNG", betragCent: 75_000 }), bewegung({ art: "AUSGABE", kategorie: "DARLEHENSZINSEN", betragCent: 25_000 })], r, { selbstnutzung: "mitzaehlen" });
    const d = rechneDarlehenVermoegen([2025, 2026], g, [darlehen()], r);
    expect(d.jahre[0]).toMatchObject({ zinsenCent: 300_000, tilgungCent: 900_000, restschuldCent: { wert: 10_000_000 }, kaufpreisCent: { wert: 20_000_000 }, eigenkapitalCent: { wert: 10_000_000, fehlt: [] } });
    expect(d.jahre[1].kaufpreisCent.wert).toBe(40_000_000);
    expect(d.jahre[1].stichtag).toEqual(HEUTE);
  });
  it("fehlt Kaufpreis, Kaufdatum oder Restschuld, gibt es kein Eigenkapital, aber Gründe", () => {
    const r = rahmen([einheit("a", { kaufpreisCent: null }), einheit("b", { kaufdatum: null })]);
    const d = rechneDarlehenVermoegen([2025], [], [darlehen({ rateCent: null, restschuldStand: tag("2024-12-31") })], r);
    expect(d.jahre[0].eigenkapitalCent).toEqual({ wert: null, fehlt: ["Kaufpreis: Haus · a", "Kaufdatum: Haus · b", "Rate: Bank (Haus · a)"] });
  });
});

describe("Texte", () => {
  it("bündelt Fehlendes je Grund und zeigt Zinssätze mit zwei oder drei Stellen", () => {
    expect(fehltText(["Kaufpreis: A", "Kaufpreis: B", "Kaufpreis: C", "Das Jahr ist noch nicht zu Ende."], 2)).toBe("Kaufpreis: A, B und 1 weitere; Das Jahr ist noch nicht zu Ende.");
    expect([zinsText(1850), zinsText(3125), zinsText(3000)]).toEqual(["1,85\u00a0%", "3,125\u00a0%", "3,00\u00a0%"]);
  });
});
