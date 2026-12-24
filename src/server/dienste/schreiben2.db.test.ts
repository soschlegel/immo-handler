// Paket „schreiben2“ (Datenbank): Verteilung mit nachträglich erfassten Zählerständen, Schreiben mit Anlage und Seitenbereich,
// Zahlungsziel → Fälligkeit im Mietkonto, Anrede und Anschrift der Einheit in allen Schreiben, abweichende Bankverbindung mit
// Rechten, REST und MCP. Legt die PDFs zum Ansehen unter .agent-bilder/schreiben2 ab.

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { PdfSatz } from "@/server/pdf/satz";
import { ARTEN } from "@/server/schnittstellen/arten";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { uebernimmGrundsteuer } from "./abrechnung-grundsteuer";
import { setzeAbrechnungsVersand } from "./abrechnung-versand";
import { holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { holeBankverbindungAmOrt, setzeBankverbindungAmOrt } from "./bankverbindung";
import { legeBuchungAn } from "./buchungen";
import { legeDokumentAn } from "./dokumente";
import { holeEinrichtung } from "./einrichtung";
import { legeGrundsteuerAn } from "./grundsteuer";
import { erzeugeAbrechnungenAusHauskosten, legeHauskostenAn } from "./hauskosten";
import { rechneKautionAb } from "./kaution-abrechnung";
import { legeKautionsbewegungAn } from "./kaution";
import { erstelleMahnschreiben } from "./mahnwesen";
import { aendereMietverhaeltnis, beendeMietverhaeltnis, holeMietverhaeltnis, legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { aktualisiereNebenkosten, erstelleNebenkostenabrechnung, holeNebenkostenStand, setzeNebenkostenPosten, uebernimmKosten } from "./nebenkosten";
import { erzeugeNebenkostenPdf } from "./nebenkosten-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { aendereWohnung, legeWohnungAn } from "./wohnungen";
import { legeZaehlerAn } from "./zaehler";
import { legeZaehlerstandAn } from "./zaehlerstaende";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const eur = (s: string) => `${s} €`;

async function messdienstPdf(seiten: number): Promise<Buffer> {
  const satz = new PdfSatz({ titel: "Einzelabrechnung", kopfzeile: "Musterdienst", erstelltAm: new Date(0) });
  for (let i = 1; i <= seiten; i++) {
    if (i > 1) satz.neueSeite();
    satz.titel(`Messdienst Blatt ${i}`);
    satz.absatz("Erfundene Einzelabrechnung für Tests.");
  }
  return satz.alsBuffer();
}

/** Kleinstes verschlüsseltes PDF: Trailer mit /Encrypt (pdf-lib lehnt das Laden ab). */
async function verschluesseltesPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage();
  const text = Buffer.from(await doc.save({ useObjectStreams: false })).toString("latin1");
  return Buffer.from(text.replace(/trailer\s*<</, "trailer\n<<\n/Encrypt << /Filter /Standard /V 1 /R 2 /O (12345678901234567890123456789012) /U (12345678901234567890123456789012) /P -4 >>"), "latin1");
}

describe.skipIf(!hatTestDatenbank)("Schreiben 2 (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-schreiben2-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function pdf(dokumentId: string, name: string) {
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    const datei = await leseAbgelegteDatei(dok.sha256);
    const ordner = join(process.cwd(), ".agent-bilder", "schreiben2");
    await mkdir(ordner, { recursive: true });
    await writeFile(join(ordner, name), datei);
    const p = await lesePdf(datei);
    return { titel: dok.titel, angaben: (await PDFDocument.load(datei, { updateMetadata: false })).getKeywords() ?? "", seiten: p.seiten.map((x) => x.replace(/\s+/g, " ")), text: p.text.replace(/\s+/g, " ") };
  }

  async function haus() {
    const ad = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(ad, { name: "WEG Lindenallee", strasse: "Lindenallee 12 + 14", plz: "22041", ort: "Hamburg", weg: "ja" });
    const wohnung = await legeWohnungAn(ad, objekt.id, { bezeichnung: "WE 12", wohnflaecheQm: "50", miteigentumsanteil: "40/1000", anschriftStrasse: "Lindenallee 12", anschriftZusatz: "App. 3" });
    const vera = await db.eigentuemer.create({
      data: { name: "Vera Vermieter", anschrift: "Beispielweg 7\n20095 Hamburg", email: "vera@example.com", telefon: "040 123456", iban: "DE02120300000000202051", kontoinhaber: "Vera Vermieter", bank: "Beispielbank" },
    });
    await db.eigentumsanteil.create({ data: { eigentuemerId: vera.id, wohnobjektId: objekt.id, anteilProzent: 100 } });
    return { ad, objekt, wohnung, vera };
  }

  const HAUSGELD = [
    { bezeichnung: "Gebäudeversicherung", betrag: "500", kostenart: "13", umlageschluessel: "WOHNFLAECHE", gesamtbetrag: "12000", anteilZaehler: "50", anteilNenner: "1200" },
    { bezeichnung: "Rauchwarnmelder", betrag: "24", kostenart: "17", umlageschluessel: "MITEIGENTUM", gesamtbetrag: "600", anteilZaehler: "40", anteilNenner: "1000" },
    { bezeichnung: "Heizung Verbrauchskosten", betrag: "500", kostenart: "4", umlageschluessel: "VERBRAUCH", gesamtbetrag: "20000", anteilZaehler: "1000", anteilNenner: "40000", mengenEinheit: "Einheiten" },
    { bezeichnung: "Warmwasser Verbrauchskosten", betrag: "120", kostenart: "5", umlageschluessel: "VERBRAUCH", gesamtbetrag: "6000", anteilZaehler: "12", anteilNenner: "600", mengenEinheit: "m³" },
    { bezeichnung: "Strom Wohnungszähler", betrag: "300", kostenart: "17", umlageschluessel: "VERBRAUCH", gesamtbetrag: "9000", anteilZaehler: "1500", anteilNenner: "45000", mengenEinheit: "kWh" },
    { bezeichnung: "Gerätekosten Kaltwasserzähler", betrag: "20", kostenart: "2", umlageschluessel: "EINHEITEN", gesamtbetrag: "480", anteilZaehler: "1", anteilNenner: "24" },
  ].map((p) => ({ ...p, umlagefaehig: "ja" }));

  it("Teil-Mietzeit: Zählerstände nachgetragen → „Verteilung aktualisieren“ teilt nach Zählern; Schreiben mit Anlage; Fälligkeit im Mietkonto", async () => {
    const { ad, wohnung } = await haus();
    await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2022-01-01", ende: "2025-02-28", kaltmiete: "600", nebenkostenVorauszahlung: "110", mieter: [{ name: "Karla Vormieterin" }] });
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2025-03-01", kaltmiete: "650", nebenkostenVorauszahlung: "120", mieter: [{ name: "Max Muster", anrede: "HERR" }] });
    const hg = await legeAbrechnungAn(ad, wohnung.id, { art: "HAUSGELD", jahr: 2025, posten: HAUSGELD });
    const r = await erstelleNebenkostenabrechnung(ad, mv.id, { jahr: "2025" });
    const betrag = async (b: string) => (await holeAbrechnung(ad, r.id)).posten.find((p) => p.bezeichnung === b)!;
    // Ohne Zählerstände: Ersatz nach Tagen mit Vermerk (306/365); Heizung nach Gradtagen (680/1000); Geräte ohne Vermerk nach Tagen
    expect(await betrag("Warmwasser Verbrauchskosten")).toMatchObject({ betragCent: 10_060, aufteilung: "TAGE", einheitBetragCent: 12_000 });
    expect((await betrag("Strom Wohnungszähler")).aufteilungVermerk).toContain("ohne brauchbare Zwischenablesung nach Tagen");
    expect(await betrag("Heizung Verbrauchskosten")).toMatchObject({ betragCent: 34_000, aufteilung: "GRADTAGE" });
    expect(await betrag("Gerätekosten Kaltwasserzähler")).toMatchObject({ betragCent: 1_677, aufteilung: "TAGE", aufteilungVermerk: null });

    // Stände kommen später dazu (Übergabe am 28.02.)
    for (const [art, nummer, staende] of [
      ["WASSER_WARM", "WW-1", ["0", "2", "12"]],
      ["STROM", "S-1", ["1000", "1250", "2500"]],
    ] as const) {
      const z = await legeZaehlerAn(ad, { wohnungId: wohnung.id, art, nummer });
      for (const [i, datum] of ["2025-01-01", "2025-02-28", "2025-12-31"].entries()) await legeZaehlerstandAn(ad, z.id, { datum, stand: staende[i], quelle: "ABLESUNG" });
    }
    let stand = await holeNebenkostenStand(ad, r.id);
    expect(stand.abweichungen.map((a) => [a.bezeichnung, a.bisherCent, a.neuCent])).toEqual([
      ["Warmwasser Verbrauchskosten", 10_060, 10_000],
      ["Strom Wohnungszähler", 25_151, 25_000],
    ]);
    // Das Formular „Posten ändern“ zeigt die Vorgabe, nicht den Ersatz (sonst schriebe Speichern ihn fest)
    expect(stand.posten.find((p) => p.bezeichnung === "Strom Wohnungszähler")!.aufteilungGewaehlt).toBeNull();
    await aktualisiereNebenkosten(ad, r.id, (await holeAbrechnung(ad, r.id)).version);
    expect(await betrag("Strom Wohnungszähler")).toMatchObject({ betragCent: 25_000, aufteilung: "ZAEHLER", zeitEinheit: "kWh" });
    expect((await holeNebenkostenStand(ad, r.id)).abweichungen).toEqual([]);

    // Grundsteuer laut Bescheid, CO2-Angaben des Messdienstes
    await legeGrundsteuerAn(ad, { wohnungId: wohnung.id, jahr: "2025", betrag: "100" });
    await db.abrechnung.update({ where: { id: r.id }, data: { co2KostenCent: 6_667, co2AnteilVermieterProzent: 30, co2AnteilVermieterCent: 2_000, messdienst: "Musterdienst" } });
    await uebernimmGrundsteuer(ad, r.id, (await holeAbrechnung(ad, r.id)).version);
    stand = await holeNebenkostenStand(ad, r.id);
    // 83,84 + 419,18 + 20,12 + 340,00 + 100,00 + 250,00 + 16,77 = 1.229,91; − 20,00 − 1.200,00 = 9,91
    expect(stand.abrechnung).toMatchObject({ umlagefaehigCent: 122_991, vorauszahlungenCent: 120_000, ergebnisCent: 991, co2Stufe: 4, faelligImKonto: null });
    expect(stand.abrechnung.vorauszahlungenText).toMatch(/^10 × 120,00/);

    const mess = await legeDokumentAn(ad, { titel: "Messdienst 2025", kategorie: "ABRECHNUNG", abrechnungId: hg.id, abrechnungsRolle: "HEIZKOSTENABRECHNUNG" }, { name: "messdienst.pdf", inhalt: await messdienstPdf(4) });
    const geheim = await legeDokumentAn(ad, { titel: "Geschützt", kategorie: "ABRECHNUNG", abrechnungId: r.id }, { name: "geheim.pdf", inhalt: await verschluesseltesPdf() });
    const defekt = await legeDokumentAn(ad, { titel: "Defekt", kategorie: "ABRECHNUNG", abrechnungId: r.id }, { name: "defekt.pdf", inhalt: Buffer.from("%PDF-1.4\nkaputt") });
    stand = await holeNebenkostenStand(ad, r.id);
    expect(stand.anlagen.map((x) => x.titel)).toEqual(["Messdienst 2025", "Geschützt", "Defekt"]);

    // Fehler vor dem Ablegen: nichts gespeichert
    const feld = async (eingabe: Record<string, string>) => ((await fehlerVon(erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-23", ...eingabe }))) as EingabeFehler).feldFehler;
    expect((await feld({ anlageId: mess.id, anlageSeiten: "1–9" })).anlageSeiten).toBe("Das Dokument hat nur 4 Seiten.");
    expect((await feld({ anlageId: geheim.id })).anlageId).toContain("verschlüsselt");
    expect((await feld({ anlageId: defekt.id })).anlageId).toContain("beschädigt");
    expect((await feld({ anlageId: "gibt-es-nicht" })).anlageId).toContain("gehört nicht zu dieser Abrechnung");
    expect((await feld({ anlageSeiten: "1" })).anlageId).toContain("Bitte das Dokument wählen");
    expect((await feld({ faelligAm: "2026-12-01" })).faelligAm).toContain("nicht vor dem Datum");
    expect(await db.dokument.count({ where: { abrechnungId: r.id, abrechnungsRolle: "ANSCHREIBEN" } })).toBe(0);

    const e = await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-23", faelligAm: "2027-01-15", anlageId: mess.id, anlageSeiten: "1–2", messdienstFlaeche: "49,5", co2Stufe: "4" });
    const p = await pdf(e.dokumentId, "nebenkosten-teil-mietzeit.pdf");
    expect(p.titel).toBe("Betriebskostenabrechnung 01.03. bis 31.12.2025 – Max Muster");
    expect(p.seiten.length).toBe(p.seiten.findIndex((x) => x.includes("Messdienst Blatt 1")) + 2);
    expect(p.seiten.at(-1)).toContain("Messdienst Blatt 2");
    expect(p.text).not.toContain("Blatt 3");
    const eigene = p.seiten.length - 2;
    expect(p.seiten[0]).toContain(`Seite 1 von ${eigene}`);
    expect(p.seiten.at(-1)).not.toContain(`von ${eigene}`);
    for (const t of [
      "Vera Vermieter · Beispielweg 7 · 20095 Hamburg",
      "Herrn Max Muster Lindenallee 12, App. 3 22041 Hamburg",
      "Hamburg, 23.12.2026",
      "Wohnung: Lindenallee 12, App. 3 (WE 12), 22041 Hamburg",
      "Sehr geehrter Herr Muster,",
      "hiermit rechne ich die Betriebskosten für Ihre Mietzeit vom 01.03.2025 bis 31.12.2025 ab",
      `Ihre Betriebskosten ${eur("1.229,91")}`,
      `Nachzahlung ${eur("9,91")}`,
      "bis zum 15.01.2027 auf das Konto von Vera Vermieter, IBAN DE02 1203 0000 0000 2020 51",
      "„Betriebskosten 01.03. bis 31.12.2025, WE 12“",
      "Sie erreichen mich telefonisch unter 040 123456 oder per E-Mail unter vera@example.com.",
      "Anlagen: Aufstellung der Betriebskosten, Einzelabrechnung des Messdienstes 2025",
      "Haus gesamt 2025 Verteilung Wohnung im Jahr Ihre Mietzeit Ihr Anteil",
      `Wohnfläche 50,00 von 1.200,00 m² ${eur("500,00")} 306 von 365 Tagen ${eur("419,18")}`,
      `Verbrauch 1.500 von 45.000 kWh ${eur("300,00")} 1.250 von 1.500 kWh ${eur("250,00")}`,
      "Gradtage 680 von 1.000",
      "mit 49,50 m²",
      "Stufe 4 von 10",
    ]) expect(p.text, t).toContain(t);
    expect(p.text).not.toContain("Mustertext");
    expect(p.angaben).toContain("Mustertext Betriebskostenabrechnung 2.0");
    expect(p.text).not.toMatch(/\b(wir|uns)\b/i);
    // Name nach dem Gruß genau einmal
    expect(p.seiten.slice(0, eigene).join(" ").split("Mit freundlichen Grüßen")[1].split("Anlagen:")[0].match(/Vera Vermieter/g)).toHaveLength(1);

    // Zahlungsziel steht an der Abrechnung und nach dem Versand im Mietkonto
    let a = await holeAbrechnung(ad, r.id);
    expect(datumZuEingabe(a.ergebnisFaelligAm)).toBe("2027-01-15");
    a = await setzeAbrechnungsStatus(ad, r.id, a.version, { status: "ERHALTEN" }).then(() => holeAbrechnung(ad, r.id));
    expect(datumZuEingabe(a.ergebnisFaelligAm)).toBe("2027-01-15");
    await setzeAbrechnungsStatus(ad, r.id, a.version, { status: "VERSENDET" });
    const posten = (await ladeMietkonten([mv.id])).get(mv.id)!.posten.find((x) => x.abrechnungId === r.id)!;
    expect(datumZuEingabe(posten.faelligAm)).toBe("2027-01-15");

    // Zusammen mit Paket „kaution2“: Der Versand merkt sich zugleich die Mietzeit; endet das Mietverhältnis danach rückwirkend,
    // nennt ein neu erzeugtes Schreiben weiter die Mietzeit beim Versand.
    a = await holeAbrechnung(ad, r.id);
    expect([a.versandMietzeitVon, a.versandMietzeitBis, a.ergebnisFaelligAm].map((x) => datumZuEingabe(x))).toEqual(["2025-03-01", "2025-12-31", "2027-01-15"]);
    await beendeMietverhaeltnis(ad, mv.id, (await holeMietverhaeltnis(ad, mv.id)).version, { ende: "2025-08-31", mietzeitBestaetigt: "ja" });
    const nach = await pdf((await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-23" })).dokumentId, "nebenkosten-nach-mietende.pdf");
    expect(nach.text).toContain("für Ihre Mietzeit vom 01.03.2025 bis 31.12.2025");
    expect(nach.text).toContain("bis zum 15.01.2027");

    // versendet: gleiche Fälligkeit geht, eine andere wird erklärt abgelehnt; die Abrechnung bleibt unverändert
    const vorher = await holeAbrechnung(ad, r.id);
    expect((await feld({ faelligAm: "2027-02-01" })).faelligAm).toContain("im Mietkonto ist das Ergebnis am 15.01.2027 fällig");
    await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-24" });
    expect((await holeAbrechnung(ad, r.id)).version).toBe(vorher.version);
    // der genannte Weg geht wirklich
    await setzeAbrechnungsVersand(ad, r.id, vorher.version, { versendetAm: "2026-12-24", ergebnisFaelligAm: "2027-02-01" });
    await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-24", faelligAm: "2027-02-01" });
    // zurück auf Entwurf: Fälligkeit entfällt wie bisher
    await setzeAbrechnungsStatus(ad, r.id, (await holeAbrechnung(ad, r.id)).version, { status: "ENTWURF" });
    expect(await holeAbrechnung(ad, r.id)).toMatchObject({ ergebnisFaelligAm: null, versandMietzeitVon: null, versandMietzeitBis: null });
    // ohne Angabe: 30 Tage nach dem Datum
    await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-01" });
    expect(datumZuEingabe((await holeAbrechnung(ad, r.id)).ergebnisFaelligAm)).toBe("2026-12-31");
  });

  it("ganze Mietzeit: vier Spalten, Jahr im Verwendungszweck; Wir-Form bei zwei Eigentümern; Bankverbindung der Einheit", async () => {
    const { ad, objekt, wohnung, vera } = await haus();
    const karl = await db.eigentuemer.create({ data: { name: "Karl Vermieter", anschrift: "Beispielweg 7\n20095 Hamburg" } });
    await db.eigentumsanteil.updateMany({ where: { eigentuemerId: vera.id }, data: { anteilProzent: 50 } });
    await db.eigentumsanteil.create({ data: { eigentuemerId: karl.id, wohnobjektId: objekt.id, anteilProzent: 50 } });
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2024-01-01", kaltmiete: "650", nebenkostenVorauszahlung: "110", mieter: [{ name: "Erika Muster", anrede: "FRAU" }, { name: "Max Muster", anrede: "HERR" }] });
    await legeAbrechnungAn(ad, wohnung.id, { art: "HAUSGELD", jahr: 2025, posten: HAUSGELD });
    const r = await erstelleNebenkostenabrechnung(ad, mv.id, { jahr: "2025" });
    await setzeBankverbindungAmOrt(ad, { wohnobjektId: objekt.id }, "0", { iban: "DE89370400440532013000", kontoinhaber: "Mietkonto Haus", bank: "Hausbank" });
    let p = await pdf((await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-23" })).dokumentId, "nebenkosten-ganze-mietzeit.pdf");
    expect(p.titel).toBe("Betriebskostenabrechnung 2025 – Erika Muster, Max Muster");
    expect(p.text).toContain("Sehr geehrte Frau Muster, sehr geehrter Herr Muster,");
    expect(p.text).toContain("Frau Erika Muster Herrn Max Muster Lindenallee 12, App. 3");
    expect(p.text).toContain("hiermit rechnen wir die Betriebskosten für die Zeit vom 01.01.2025 bis 31.12.2025 ab");
    expect(p.text).toContain("Kostenart Haus gesamt 2025 Verteilung Ihr Anteil");
    expect(p.text).not.toContain("Ihre Mietzeit");
    // 500 + 24 + 500 + 120 + 300 + 20 = 1.464; − 12 × 110 = 144
    expect(p.text).toContain(`Nachzahlung ${eur("144,00")}`);
    expect(p.text).toContain("„Betriebskosten 2025, WE 12“");
    expect(p.text).toContain("IBAN DE89 3704 0044 0532 0130 00 (Hausbank)");
    // Einheit geht vor Objekt
    await setzeBankverbindungAmOrt(ad, { wohnungId: wohnung.id }, "0", { iban: "DE02120300000000202051", kontoinhaber: "Mietkonto WE 12" });
    p = await pdf((await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-23" })).dokumentId, "nebenkosten-ganze-mietzeit-konto-der-einheit.pdf");
    expect(p.text).toContain("Mietkonto WE 12, IBAN DE02 1203 0000 0000 2020 51");
  });

  it("Haus (einzeln vermietet, Buchungen) und Stellplatz (Hauskosten)", async () => {
    const ad = n.admin.sitzung;
    const vera = await db.eigentuemer.create({ data: { name: "Vera Vermieter", anschrift: "Beispielweg 7, 20095 Hamburg", email: "vera@example.com" } });
    const objekt = await legeWohnobjektAn(ad, { name: "Haus am Feld", strasse: "Feldweg 3", plz: "21073", ort: "Hamburg", weg: "nein" });
    const h = await legeWohnungAn(ad, objekt.id, { bezeichnung: "Haus", art: "HAUS", wohnflaecheQm: "120" });
    await db.eigentumsanteil.create({ data: { eigentuemerId: vera.id, wohnobjektId: objekt.id, anteilProzent: 100 } });
    const mv = await legeMietverhaeltnisAn(ad, h.id, { beginn: "2025-04-01", kaltmiete: "1200", nebenkostenVorauszahlung: "200", mieter: [{ name: "Familie Beispiel", anrede: "FREI", anredeFrei: "Sehr geehrte Familie Beispiel," }] });
    await legeBuchungAn(ad, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "480", datum: "2025-01-10", beschreibung: "Wohngebäudeversicherung" });
    await legeBuchungAn(ad, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "220", datum: "2025-06-01", beschreibung: "Müllgebühren 2025" });
    const r = await erstelleNebenkostenabrechnung(ad, mv.id, { jahr: "2025" });
    const stand = await holeNebenkostenStand(ad, r.id);
    await uebernimmKosten(ad, r.id, stand.abrechnung.version, { buchungen: stand.vorschlaege.buchungen.map((b) => ({ id: b.id, an: "on", kostenart: String(b.kostenart) })) });
    const p = await pdf((await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-12-23" })).dokumentId, "nebenkosten-haus.pdf");
    expect(p.text).toContain("Haus: Feldweg 3, 21073 Hamburg");
    expect(p.text).toContain("Sehr geehrte Familie Beispiel, hiermit");
    // 361,64 + 165,75 = 527,39; − 9 × 200 = −1.272,61 → Guthaben
    expect(p.text).toContain(`Guthaben ${eur("1.272,61")}`);
    expect(p.text).toContain("Kosten 2025 Verteilung Ihre Mietzeit Ihr Anteil");
    expect(p.text).toContain("erstatte ich Ihnen");

    const mehr = await legeWohnobjektAn(ad, { name: "Garagenhof", strasse: "Hofweg 1", plz: "21073", ort: "Hamburg", weg: "nein" });
    await db.eigentumsanteil.create({ data: { eigentuemerId: vera.id, wohnobjektId: mehr.id, anteilProzent: 100 } });
    const garagen = [];
    for (const [i, qm] of ["12,5", "15"].entries()) garagen.push(await legeWohnungAn(ad, mehr.id, { bezeichnung: `Garage ${i + 1}`, art: "STELLPLATZ", wohnflaecheQm: qm }));
    const mg = await legeMietverhaeltnisAn(ad, garagen[0].id, { beginn: "2025-07-01", kaltmiete: "60", nebenkostenVorauszahlung: "5", mieter: [{ name: "Garagenmieter Nord GmbH" }] });
    const hk = await legeHauskostenAn(ad, mehr.id, { jahr: "2025", posten: [{ kostenart: "13", bezeichnung: "Gebäudeversicherung", betrag: "220", umlageschluessel: "WOHNFLAECHE", einheitIds: garagen.map((g) => g.id) }, { kostenart: "11", bezeichnung: "Allgemeinstrom", betrag: "73", umlageschluessel: "EINHEITEN", einheitIds: garagen.map((g) => g.id) }] });
    await erzeugeAbrechnungenAusHauskosten(ad, hk.id);
    const g = await db.abrechnung.findFirstOrThrow({ where: { mietverhaeltnisId: mg.id }, include: { posten: { orderBy: { reihenfolge: "asc" } } } });
    // 220 × 12,5/27,5 = 100,00 × 184/365 = 50,41; 73/2 = 36,50 × 184/365 = 18,40
    expect(g.posten.map((x) => [x.einheitBetragCent, x.betragCent, Number(x.anteilZaehler), Number(x.anteilNenner)])).toEqual([[10_000, 5_041, 12.5, 27.5], [3_650, 1_840, 1, 2]]);
    const s = await pdf((await erzeugeNebenkostenPdf(ad, g.id, { datum: "2026-12-23" })).dokumentId, "nebenkosten-stellplatz.pdf");
    expect(s.text).toContain("Stellplatz: Hofweg 1 (Garage 1), 21073 Hamburg");
    expect(s.text).toContain("Fläche 12,50 von 27,50 m²");
    expect(s.text).toContain("1 von 2 Einheiten im Haus");
    expect(s.text).toContain("Guten Tag Garagenmieter Nord GmbH,");

    // Posten von Hand mit natürlicher Menge und Einheit
    const v = (await holeAbrechnung(ad, r.id)).version;
    await setzeNebenkostenPosten(ad, r.id, v, { bezeichnung: "Frischwasser", kostenart: "2", umlageschluessel: "VERBRAUCH", gesamtbetrag: "300", anteilZaehler: "12,5", anteilNenner: "60", mengenEinheit: "m³", aufteilung: "TAGE" });
    expect((await holeNebenkostenStand(ad, r.id)).posten.find((x) => x.bezeichnung === "Frischwasser")!.zeile!.verteilung).toBe("Verbrauch 12,5 von 60,0 m³");
  });

  it("Zahlungserinnerung, Mahnung und Kautionsabrechnung mit Anrede, Anschrift der Einheit und Bankverbindung des Orts", async () => {
    const { ad, wohnung } = await haus();
    await setzeBankverbindungAmOrt(ad, { wohnungId: wohnung.id }, "0", { iban: "DE89370400440532013000", kontoinhaber: "Mietkonto WE 12" });
    const h = heute();
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: datumZuEingabe(plusTage(h, -120)), ende: datumZuEingabe(plusTage(h, -1)), kaltmiete: "650", kaution: "900", mieter: [{ name: "Dr. Max Muster", anrede: "HERR" }], anschriftNachAuszugStrasse: "Birkenstraße 4", anschriftNachAuszugPlz: "20099", anschriftNachAuszugOrt: "Hamburg" });
    const erinnerung = await pdf((await erstelleMahnschreiben(ad, mv.id, { art: "ERINNERUNG" })).dokumentId, "dienst-zahlungserinnerung.pdf");
    const mahnung = await pdf((await erstelleMahnschreiben(ad, mv.id, { art: "MAHNUNG", trotzFrist: "ja", fristTage: "14" })).dokumentId, "dienst-mahnung.pdf");
    await legeKautionsbewegungAn(ad, mv.id, { datum: datumZuEingabe(plusTage(h, -100)), art: "EINZAHLUNG", betrag: "900" });
    const kaution = await pdf((await rechneKautionAb(ad, mv.id, {})).dokumentId, "dienst-kautionsabrechnung.pdf");
    for (const p of [erinnerung, mahnung, kaution]) {
      expect(p.text).toContain("Sehr geehrter Herr Dr. Muster,");
      // nach Mietende an die neue Anschrift, ohne den Zusatz der alten Wohnung
      expect(p.text).toContain("Herrn Dr. Max Muster Birkenstraße 4 20099 Hamburg");
      expect(p.text).toContain("Lindenallee 12, App. 3");
      expect(p.text).toContain("IBAN DE89 3704 0044 0532 0130 00");
      expect(p.text).not.toMatch(/Mustertext|\b(wir|uns)\b/i);
      expect(p.seiten).toHaveLength(1);
      expect(p.text).toContain("Seite 1 von 1");
    }
  });

  it("Bankverbindung: nur ADMIN in der Web-Sitzung, Prüfziffer, Version, Entfernen, AuditLog ohne IBAN; eingeschränkte Sicht", async () => {
    const { ad, objekt, wohnung, vera } = await haus();
    const ort = { wohnungId: wohnung.id };
    const iban = { iban: "DE89 3704 0044 0532 0130 00", kontoinhaber: "Mietkonto" };
    const key: Akteur = { ...ad, art: "key", scope: "WRITE", keyPraefix: "immo_test" } as Akteur;
    for (const a of [n.editor.sitzung, n.viewer.sitzung, key]) expect(await fehlerVon(setzeBankverbindungAmOrt(a, ort, "0", iban))).toBeInstanceOf(VerbotenFehler);
    expect(((await fehlerVon(setzeBankverbindungAmOrt(ad, ort, "0", { iban: "DE88370400440532013000" }))) as EingabeFehler).feldFehler.iban).toContain("Prüfziffer");
    expect(((await fehlerVon(setzeBankverbindungAmOrt(ad, ort, "0", { iban: "", bank: "X" }))) as EingabeFehler).feldFehler.iban).toBeTruthy();
    expect(await holeBankverbindungAmOrt(n.viewer.sitzung, ort)).toMatchObject({ hinterlegt: false, version: "0", quelle: "vermieter" });
    expect(await setzeBankverbindungAmOrt(ad, ort, "0", iban)).toMatchObject({ hinterlegt: true, version: "1", quelle: "einheit", eigene: { iban: "DE89370400440532013000" } });
    expect(await fehlerVon(setzeBankverbindungAmOrt(ad, ort, "0", iban))).toBeInstanceOf(KonfliktFehler);
    const audit = JSON.stringify(await db.auditLog.findMany({ where: { aktion: "bankverbindung" } }));
    expect(audit).toContain("hinterlegt");
    expect(audit).not.toContain("DE89");

    // Freigabe ohne Eigentümer: sieht nur, dass eine hinterlegt ist; handelt sie für den Eigentümer, sieht sie sie
    await db.einladung.create({ data: { email: "fr@schnittstellen.test", rolle: "EDITOR", eingeschraenkt: true, freigaben: { create: { wohnobjektId: objekt.id, recht: "LESEN" } } } });
    const u = await db.user.create({ data: { email: "fr@schnittstellen.test", name: "FR", rolle: "EDITOR" } });
    const person = (): Akteur => ({ art: "sitzung", nutzer: { id: u.id, email: "fr@schnittstellen.test", name: "FR", rolle: "EDITOR", eingeschraenkt: true } });
    expect(await holeBankverbindungAmOrt(person(), ort)).toMatchObject({ hinterlegt: true, sichtbar: false, eigene: { iban: null, kontoinhaber: null } });
    const einl = await db.einladung.findUniqueOrThrow({ where: { email: "fr@schnittstellen.test" } });
    await db.einladungEigentuemer.create({ data: { einladungId: einl.id, eigentuemerId: vera.id } });
    expect(await holeBankverbindungAmOrt(person(), ort)).toMatchObject({ sichtbar: true, eigene: { iban: "DE89370400440532013000" } });

    // Entfernen: es gilt wieder das Konto des Eigentümers
    expect(await setzeBankverbindungAmOrt(ad, ort, "1", { iban: "" })).toMatchObject({ hinterlegt: false, version: "0", quelle: "vermieter" });
    expect(await db.bankverbindung.count()).toBe(0);
  });

  it("„Einrichten“: Vermieter ohne Bankverbindung ist erledigt, sobald Einheit oder Wohnobjekt ein eigenes Konto haben", async () => {
    const { ad, objekt, wohnung, vera } = await haus();
    await db.eigentuemer.update({ where: { id: vera.id }, data: { iban: null } });
    await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2025-03-01", kaltmiete: "650", mieter: [{ name: "Max Muster" }] });
    const offen = async () => (await holeEinrichtung({ ...ad })).offen.some((p) => p.pruefung === "bankverbindung");
    expect(await offen()).toBe(true);
    await setzeBankverbindungAmOrt(ad, { wohnobjektId: objekt.id }, "0", { iban: "DE89370400440532013000" });
    expect(await offen()).toBe(false);
    await setzeBankverbindungAmOrt(ad, { wohnobjektId: objekt.id }, "1", { iban: "" });
    expect(await offen()).toBe(true);
  });

  it("Anrede: fehlt = bleibt, Wechsel leert die eigene Zeile, „frei“ braucht Text; REST pflegt Anrede und Anschrift, zeigt die Bankverbindung nur an", async () => {
    const { ad, wohnung } = await haus();
    await setzeBankverbindungAmOrt(ad, { wohnungId: wohnung.id }, "0", { iban: "DE89370400440532013000" });
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2025-03-01", kaltmiete: "650", mieter: [{ name: "Max Muster", anrede: "FREI", anredeFrei: "Lieber Max" }] });
    const m = (await holeMietverhaeltnis(ad, mv.id)).mieter[0];
    const aendere = async (mieter: Record<string, unknown>) => aendereMietverhaeltnis(ad, mv.id, (await holeMietverhaeltnis(ad, mv.id)).version, { beginn: "2025-03-01", kaltmiete: "650", mieter: [{ id: m.id, name: "Max Muster", ...mieter }] });
    await aendere({});
    expect((await holeMietverhaeltnis(ad, mv.id)).mieter[0]).toMatchObject({ anrede: "FREI", anredeFrei: "Lieber Max" });
    await aendere({ anrede: "HERR" });
    expect((await holeMietverhaeltnis(ad, mv.id)).mieter[0]).toMatchObject({ anrede: "HERR", anredeFrei: null });
    expect(((await fehlerVon(aendere({ anrede: "FREI" }))) as EingabeFehler).feldFehler["mieter.0.anredeFrei"]).toContain("Anredezeile");

    const { key } = await neuerKey(n.editor, "WRITE");
    const anfrage = (pfad: string, method = "GET", body?: unknown) => new Request(`http://localhost/api/v1/${pfad}`, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const ruf = async (art: string, id: string, method: "GET" | "PATCH" = "GET", body?: unknown) => {
      const res = await einzel[method](anfrage(`${art}/${id}`, method, body), { params: Promise.resolve({ art, id }) } as never);
      return { status: res.status, daten: ((await res.json()) as { daten: Record<string, unknown> }).daten };
    };
    let v = (await holeMietverhaeltnis(ad, mv.id)).version;
    // ein Feld ändern lässt die Anrede stehen
    expect((await ruf("mietverhaeltnisse", mv.id, "PATCH", { base_version: v, notiz: "x" })).daten).toMatchObject({ mieter: [{ anrede: "HERR" }] });
    v = (await holeMietverhaeltnis(ad, mv.id)).version;
    expect((await ruf("mietverhaeltnisse", mv.id, "PATCH", { base_version: v, mieter: [{ id: m.id, name: "Max Muster", anrede: "HERR", anredeNachname: "Muster-Probe" }] })).daten).toMatchObject({ mieter: [{ anredeNachname: "Muster-Probe" }] });
    const w = (await db.wohnung.findUniqueOrThrow({ where: { id: wohnung.id } })).version;
    expect((await ruf("wohnungen", wohnung.id, "PATCH", { base_version: w, anschriftZusatz: "App. 4" })).daten).toMatchObject({ anschriftStrasse: "Lindenallee 12", anschriftZusatz: "App. 4" });
    expect((await ruf("wohnungen", wohnung.id)).daten).toMatchObject({ bankverbindung: { hinterlegt: true, iban: "DE89370400440532013000", gilt: "einheit" } });
    expect((await ruf("wohnungen", wohnung.id, "PATCH", { base_version: w + 1, bankverbindung: { iban: "DE02120300000000202051" } })).status).toBe(400);
    for (const art of ["wohnobjekte", "wohnungen"]) {
      const a = ARTEN.find((x) => x.name === art)!;
      const felder = Object.keys({ ...a.aendernFelder, ...a.anlegenFelder });
      expect(felder.filter((f) => /iban|bank|konto/i.test(f))).toEqual([]);
    }
    // Formular ohne die Felder löscht nichts
    await aendereWohnung(ad, wohnung.id, w + 1, { notiz: "y" });
    expect(await db.wohnung.findUniqueOrThrow({ where: { id: wohnung.id } })).toMatchObject({ anschriftZusatz: "App. 4" });
  });
});
