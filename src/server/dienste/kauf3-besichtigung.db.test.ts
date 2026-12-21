// Datenbank-Test (Paket „kauf3“): Besichtigung (nur Mensch, Fotos als Dokumente, Abschließen überträgt nur Gewähltes
// und setzt „Besichtigt“), Summen des Bestands mit Anteilen und ohne Kandidaten, Finanzierungsübersicht als PDF
// (Seiten, Texte, kein Grenzsteuersatz ohne Ankreuzen).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { entferneBesichtigungsFoto, fuegeBesichtigungsFotoHinzu, schliesseBesichtigungAb } from "./besichtigung-abschluss";
import { aendereBesichtigung, holeBesichtigung, legeBesichtigungAn, listeBesichtigungen } from "./besichtigungen";
import { holeBestandSummen } from "./bestand-wirkung";
import { legeDarlehenAn } from "./darlehen";
import { setzeEigentumsanteile } from "./eigentum";
import { legeEigentuemerAn } from "./eigentuemer";
import { erzeugeFinanzierungsuebersicht } from "./finanzierungsuebersicht";
import { legeKandidatAn } from "./kaufkandidaten";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { setzeBauteilZustand } from "./sanierung";
import { aendereSzenario } from "./szenarien";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const alsKey = (a: { nutzer: Akteur["nutzer"] }): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

describe.skipIf(!hatTestDatenbank)("Paket kauf3: Besichtigung, Bestand, Bank-PDF (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-kauf3b-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Besichtigung: nur Mensch und nur Kandidaten; Fotos als Dokumente; Abschließen überträgt das Gewählte", async () => {
    const k = await legeKandidatAn(editor, { name: "Kandidat", strasse: "Weg 1", plz: "12345", ort: "Berlin", kaufpreis: "200000", status: "KAUFINTERESSE" });
    const id = k.wohnobjekt.id;
    await setzeBauteilZustand(editor, id, "kueche", 0, { zustand: "GUT" });
    expect(await fehlerVon(legeBesichtigungAn(alsKey(editor), id, { datum: "2026-12-20" }))).toBeInstanceOf(VerbotenFehler);
    const b = await legeBesichtigungAn(editor, id, { datum: "2026-12-20", teilnehmer: "Makler, ich" });
    let ansicht = await holeBesichtigung(viewer, b.id);
    expect(ansicht.positionen.find((p) => p.bauteil === "kueche")?.zustand).toBe("GUT");
    expect(ansicht.fragen.some((f) => f.schluessel === "ruecklage")).toBe(true);

    await aendereBesichtigung(editor, b.id, 1, { positionen: [{ bauteil: "bad", zustand: "FAELLIG", notiz: "Fliesen gesprungen" }, { bauteil: "dach", zustand: "MITTELFRISTIG" }] });
    const foto = await fuegeBesichtigungsFotoHinzu(editor, b.id, "bad", { name: "bad.png", inhalt: testPng(20, 10) });
    ansicht = await holeBesichtigung(viewer, b.id);
    const bad = ansicht.positionen.find((p) => p.bauteil === "bad")!;
    expect(bad).toMatchObject({ zustand: "FAELLIG", notiz: "Fliesen gesprungen" });
    expect(bad.fotos.map((f) => f.id)).toEqual([foto.dokumentId]);
    expect(await db.dokument.findUniqueOrThrow({ where: { id: foto.dokumentId } })).toMatchObject({ kategorie: "FOTO", wohnobjektId: id, titel: "Besichtigung 20.12.2026 – Bad" });
    expect(await fehlerVon(fuegeBesichtigungsFotoHinzu(editor, b.id, "bad", { name: "x.txt", inhalt: new TextEncoder().encode("kein Bild") }))).toBeTruthy();
    const zweites = await fuegeBesichtigungsFotoHinzu(editor, b.id, "dach", { name: "dach.png", inhalt: testPng(10, 10) });
    await entferneBesichtigungsFoto(editor, b.id, zweites.dokumentId);
    expect(await db.dokument.count({ where: { id: zweites.dokumentId } })).toBe(0);

    ansicht = await holeBesichtigung(viewer, b.id);
    // Dach abgewählt: nur das Bad wird übertragen
    expect(await fehlerVon(schliesseBesichtigungAb(alsKey(editor), b.id, ansicht.version, { bauteile: ["bad"] }))).toBeInstanceOf(VerbotenFehler);
    const r = await schliesseBesichtigungAb(editor, b.id, ansicht.version, { bauteile: ["bad", "kueche"] });
    expect(r).toMatchObject({ uebertragen: 1, statusGesetzt: true });
    expect((await db.bauteilZustand.findMany({ where: { wohnobjektId: id }, orderBy: { bauteil: "asc" } })).map((z) => [z.bauteil, z.zustand])).toEqual([
      ["bad", "FAELLIG"],
      ["kueche", "GUT"],
    ]);
    expect((await db.wohnobjekt.findUniqueOrThrow({ where: { id } })).status).toBe("BESICHTIGT");
    expect(await fehlerVon(aendereBesichtigung(editor, b.id, ansicht.version + 1, { eindruck: "x" }))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(schliesseBesichtigungAb(editor, b.id, ansicht.version + 1, { bauteile: [] }))).toBeInstanceOf(RegelFehler);
    expect((await listeBesichtigungen(viewer, { wohnobjektId: id })).gesamt).toBe(1);

    // Zweite Besichtigung bei Status „Angebot“: Status bleibt
    await db.wohnobjekt.update({ where: { id }, data: { status: "ANGEBOT" } });
    const b2 = await legeBesichtigungAn(editor, id, { datum: "2026-12-21" });
    const r2 = await schliesseBesichtigungAb(editor, b2.id, 1, { bauteile: ["bad"] });
    expect(r2).toMatchObject({ uebertragen: 0, statusGesetzt: false });
  });

  it("Bestand: Miete, Raten, Restschuld im Bestand, ohne Kandidaten, mit Eigentümer nur sein Anteil", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1" });
    await legeMietverhaeltnisAn(editor, w.id, { beginn: "2024-01-01", kaltmiete: "1001", mieter: [{ name: "M" }] });
    await legeDarlehenAn(editor, { ort: `wohnobjekt:${o.id}`, bank: "Bank", betrag: "100000", rate: "500", restschuld: "80000" });
    await legeDarlehenAn(editor, { ort: `wohnung:${w.id}`, bank: "Bank 2", betrag: "20000" });
    const k = await legeKandidatAn(editor, { name: "Kandidat", strasse: "W", plz: "12345", ort: "O", kaufpreis: "1" });
    await legeDarlehenAn(editor, { ort: `wohnobjekt:${k.wohnobjekt.id}`, bank: "Kandidatbank", betrag: "99999", rate: "999" });
    const summen = await holeBestandSummen(viewer);
    expect(summen).toMatchObject({ kaltmieteMonatCent: 100_100, rateMonatCent: 50_000, restschuldCent: 10_000_000, einheiten: 1, darlehen: 2, ohneRate: 1, ohneRestschuld: 1, eigentuemer: null });

    const a = await legeEigentuemerAn(admin, { name: "Anna", anschrift: "A" });
    const bb = await legeEigentuemerAn(admin, { name: "Bert", anschrift: "B" });
    await setzeEigentumsanteile(admin, { wohnobjektId: o.id }, "", [{ eigentuemerId: a.id, anteil: "50" }, { eigentuemerId: bb.id, anteil: "50" }]);
    const anna = await holeBestandSummen(viewer, a.id);
    // 1 001 € je zur Hälfte: 500,50 €; Raten 250 €, Restschuld (80 000 + 20 000) / 2
    expect(anna).toMatchObject({ kaltmieteMonatCent: 50_050, rateMonatCent: 25_000, restschuldCent: 5_000_000, eigentuemer: "Anna" });
  });

  it("Finanzierungsübersicht: PDF am Objekt, ohne Grenzsteuersatz ohne Ankreuzen, nur Mensch", async () => {
    const k = await legeKandidatAn(editor, { name: "Parkblick", strasse: "Parkweg 3", plz: "04109", ort: "Leipzig", baujahr: "1990", wohnflaecheQm: "72", kaufpreis: "250000", kaltmiete: "900" });
    await aendereSzenario(editor, k.szenario.id, 1, {
      eingaben: { kauf: { investitionCent: 1_000_000 }, sanierung: { aufstellung: [{ quelle: "sanierung", ziel: "investition", schluessel: "bad", bezeichnung: "Bad", betragCent: 1_000_000 }] }, vermietung: { grenzsteuersatzBp: 4_200 } },
    });
    expect(await fehlerVon(erzeugeFinanzierungsuebersicht(alsKey(editor), k.szenario.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(erzeugeFinanzierungsuebersicht(viewer, k.szenario.id))).toBeInstanceOf(VerbotenFehler);
    const r = await erzeugeFinanzierungsuebersicht(editor, k.szenario.id, {});
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r.dokumentId } });
    expect(dok).toMatchObject({ kategorie: "SONSTIGES", wohnobjektId: k.wohnobjekt.id, mimeTyp: "application/pdf" });
    const pdf = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    expect(pdf.seiten.length).toBeGreaterThanOrEqual(1);
    expect(pdf.seiten.length).toBeLessThanOrEqual(4);
    for (const t of ["Finanzierungsübersicht", "Eigene Überschlagsrechnung", "Parkweg 3", "250.000,00 €", "Bad", "Tilgungsverlauf", "Kaufpreisfaktor"]) expect(pdf.text).toContain(t);
    expect(pdf.text).not.toMatch(/Grenzsteuersatz|42,00 %|Steuerwirkung/);
    expect(pdf.text).not.toContain("Mit diesem Kauf");
    expect(await db.auditLog.count({ where: { aktion: "erzeugen", objektArt: "Szenario", objektId: k.szenario.id } })).toBe(1);

    const mit = await erzeugeFinanzierungsuebersicht(editor, k.szenario.id, { bestand: true, steuer: true });
    const pdf2 = await lesePdf(await leseAbgelegteDatei((await db.dokument.findUniqueOrThrow({ where: { id: mit.dokumentId } })).sha256));
    expect(pdf2.text).toContain("Mit diesem Kauf");
    expect(pdf2.text).toContain("Grenzsteuersatz");
    expect(pdf2.text).toContain("42,00 %");
  });
});
