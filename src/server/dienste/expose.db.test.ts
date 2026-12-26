// Datenbank-Tests des Pakets „Exposé“: Fotos und Grundriss als Dokumente, Reihenfolge und Titelbild, Angaben mit
// Version, Energieausweis am Gebäude, PDF-Erzeugung als Dokument (nicht für Mieter), Rechte der Wege.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf, riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { aendereDokument, legeDokumentAn } from "./dokumente";
import { aendereEnergieausweis, legeEnergieausweisAn, loescheEnergieausweis, MELDUNG_NUR_HAUS } from "./energieausweise";
import { entferneExposeDatei, erzeugeExposePdf, holeExpose, fuegeExposeDateiHinzu, speichereExpose } from "./expose";
import { beginneNeuvermietung } from "./neuvermietungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { admin, adminKey, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeHausAn, legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { testPdf } from "./test-pdf";

const anschrift = { strasse: "Lindenweg 3", plz: "12345", ort: "Musterstadt" };
const png = (n: number) => ({ name: `foto${n}.png`, inhalt: new Uint8Array(testPng(40 + n, 30, [n * 20, 90, 160])) });
const normal = (s: string) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

describe.skipIf(!hatTestDatenbank)("Paket „Exposé“ (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-expose-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function wohnung() {
    const objekt = await legeWohnobjektAn(editor, { name: "Lindenhof", ...anschrift, baujahr: "1994" });
    const w = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 3", lage: "2. OG links", wohnflaecheQm: "65,5", zimmer: "2,5" });
    return { objekt, w };
  }

  it("Fotos: nur Bilder, Reihenfolge nach dem Hochladen, dann gespeichert; Titelbild; Entfernen nur Unterangabe", async () => {
    const { w } = await wohnung();
    const a = await fuegeExposeDateiHinzu(editor, w.id, "FOTO", png(1), "Wohnzimmer");
    const b = await fuegeExposeDateiHinzu(adminKey, w.id, "FOTO", png(2));
    await expect(fuegeExposeDateiHinzu(editor, w.id, "FOTO", { name: "x.pdf", inhalt: testPdf("x") })).rejects.toBeInstanceOf(EingabeFehler);
    // Paket „sicher“: Bild mit riesigen Maßen im Kopf wird mit klarer Meldung abgelehnt
    await expect(fuegeExposeDateiHinzu(editor, w.id, "FOTO", { name: "bombe.png", inhalt: riesenPng() })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(fuegeExposeDateiHinzu(viewer, w.id, "FOTO", png(3))).rejects.toBeInstanceOf(VerbotenFehler);
    // Kategorie FOTO auch über den allgemeinen Upload nur für Bilder, und Umstellen eines PDFs auf FOTO scheitert.
    const pdf = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: w.id }, { name: "p.pdf", inhalt: testPdf("p") });
    await expect(aendereDokument(editor, pdf.id, 1, { titel: "p", kategorie: "FOTO" })).rejects.toBeInstanceOf(EingabeFehler);

    let x = await holeExpose(viewer, w.id);
    expect(x.angaben.version).toBe(0);
    expect(x.fotos.map((f) => [f.titel, f.titelbild])).toEqual([
      ["Wohnzimmer", true],
      ["foto2", false],
    ]);
    const e = await speichereExpose(editor, w.id, 0, { fotoReihenfolge: [b.id, a.id], titelbildId: b.id });
    await expect(speichereExpose(editor, w.id, 0, {})).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(speichereExpose(editor, w.id, e.version, { titelbildId: pdf.id })).rejects.toBeInstanceOf(EingabeFehler);
    x = await holeExpose(viewer, w.id);
    expect(x.fotos.map((f) => [f.id, f.titelbild])).toEqual([
      [b.id, true],
      [a.id, false],
    ]);

    await expect(entferneExposeDatei(adminKey, w.id, b.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(entferneExposeDatei(editor, w.id, pdf.id)).rejects.toThrow(/gibt es an dieser Einheit nicht/);
    await entferneExposeDatei(editor, w.id, b.id);
    x = await holeExpose(viewer, w.id);
    expect(x.fotos.map((f) => [f.id, f.titelbild])).toEqual([[a.id, true]]);
  });

  it("Angaben: Vorschläge aus Daten, nur übergebene Felder ändern sich, Rundgang nur https, Version", async () => {
    const { objekt, w } = await wohnung();
    await legeMietverhaeltnisAn(editor, w.id, { beginn: "2020-01-01", ende: "2026-11-30", kaltmiete: "780", nebenkostenVorauszahlung: "190", kaution: "2340", mieter: mieterEingabe });
    await db.vermieterangaben.create({ data: { name: "Vera Vermieter", anschrift: "Am Markt 1, 12345 Musterstadt", email: "vera@example.com", telefon: "0123 456" } });
    const x = await holeExpose(viewer, w.id);
    expect(x.vorschlaege).toMatchObject({ kontaktName: "Vera Vermieter" });
    expect(x.angebot).toMatchObject({ quelle: "vorschlag", kaltmieteCent: 78000, nebenkostenCent: 19000, kautionCent: 234000 });
    expect(x.vorschlaege.ueberschrift).toBe("2,5-Zimmer-Wohnung zur Miete in Musterstadt");
    expect(JSON.stringify(x)).not.toContain("Erika");

    const e1 = await speichereExpose(editor, w.id, 0, { ueberschrift: "Helle Wohnung", merkmale: "BALKON,KELLER", freieMerkmale: "Dachboden\nKamin" });
    expect(e1).toMatchObject({ merkmale: ["BALKON", "KELLER"], freieMerkmale: ["Dachboden", "Kamin"], version: 1 });
    const e2 = await speichereExpose(adminKey, w.id, 1, { beschreibung: "Text" });
    expect(e2).toMatchObject({ ueberschrift: "Helle Wohnung", beschreibung: "Text", version: 2 });
    await expect(speichereExpose(editor, w.id, 1, { beschreibung: "alt" })).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(speichereExpose(editor, w.id, 2, { rundgangUrl: "http://example.com" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(speichereExpose(editor, w.id, 2, { merkmale: ["POOL"] })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(speichereExpose(viewer, w.id, 2, { beschreibung: "x" })).rejects.toBeInstanceOf(VerbotenFehler);
    const log = await db.auditLog.findMany({ where: { objektArt: "Expose" }, orderBy: { zeitpunkt: "asc" } });
    expect(log.map((l) => [l.aktion, l.kanal])).toEqual([
      ["anlegen", "WEB"],
      ["aendern", "KEY"],
    ]);
    expect(objekt.id).toBeTruthy();
  });

  it("Energieausweis: am Wohnobjekt, beim Haus an der Einheit; Pflichtangaben; liegt nicht vor; Löschen als Unterangabe", async () => {
    const { objekt, w } = await wohnung();
    expect((await holeExpose(viewer, w.id)).energieausweis).toMatchObject({ ort: "wohnobjekt", ortId: objekt.id, angaben: null, fehlend: [expect.any(String)] });
    await expect(legeEnergieausweisAn(editor, { wohnungId: w.id, liegtVor: "ja" })).rejects.toThrow(MELDUNG_NUR_HAUS);
    await expect(legeEnergieausweisAn(editor, { wohnobjektId: objekt.id, wohnungId: w.id })).rejects.toBeInstanceOf(EingabeFehler);
    const a = await legeEnergieausweisAn(editor, { wohnobjektId: objekt.id, art: "VERBRAUCH", kennwert: "112,5", energietraeger: "Gas", baujahr: "1994" });
    await expect(legeEnergieausweisAn(editor, { wohnobjektId: objekt.id })).rejects.toBeInstanceOf(RegelFehler);
    let x = await holeExpose(viewer, w.id);
    expect(x.energieausweis.fehlend).toEqual(["Energieeffizienzklasse"]);
    const b = await aendereEnergieausweis(adminKey, a.id, 1, { liegtVor: "nein", art: "BEDARF", kennwert: "50" });
    expect(b).toMatchObject({ liegtVor: false, art: null, kennwert: null });
    x = await holeExpose(viewer, w.id);
    expect(x.energieausweis.fehlend).toEqual([]);
    await expect(loescheEnergieausweis(adminKey, a.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheEnergieausweis(editor, a.id);

    const { wohnung: haus } = await legeHausAn(editor, { name: "Haus am Waldrand", ...anschrift, wohnflaecheQm: "140", grundstuecksflaecheQm: "600" });
    expect((await holeExpose(viewer, haus.id)).energieausweis).toMatchObject({ ort: "wohnung", ortId: haus.id });
    await legeEnergieausweisAn(editor, { wohnungId: haus.id, art: "BEDARF", kennwert: "45", energietraeger: "Wärmepumpe", baujahr: "2019", effizienzklasse: "A+" });
    expect((await holeExpose(viewer, haus.id)).energieausweis.fehlend).toEqual([]);
    // Stellplatz braucht keinen Ausweis.
    const s = await legeWohnungAn(editor, objekt.id, { art: "STELLPLATZ", bezeichnung: "TG 4" });
    expect((await holeExpose(viewer, s.id)).energieausweis).toMatchObject({ noetig: false, fehlend: [] });
  });

  it("Exposé als PDF: nur Web-Sitzung ab EDITOR, als Dokument EXPOSE an der Einheit, nicht für Mieter, ohne Mieterdaten", async () => {
    const { objekt, w } = await wohnung();
    await legeMietverhaeltnisAn(editor, w.id, { beginn: "2020-01-01", ende: "2026-11-30", kaltmiete: "780", nebenkostenVorauszahlung: "190", mieter: mieterEingabe });
    for (let i = 1; i <= 7; i++) await fuegeExposeDateiHinzu(editor, w.id, "FOTO", png(i), `Raum ${i}`);
    const gr = await fuegeExposeDateiHinzu(editor, w.id, "GRUNDRISS", { name: "grundriss.png", inhalt: new Uint8Array(testPng(300, 200, [250, 250, 250])) });
    await speichereExpose(editor, w.id, 0, {
      ueberschrift: "Helle 2,5-Zimmer-Wohnung mit Balkon",
      beschreibung: "Erster Absatz über die Wohnung mit Umlauten: Größe, Küche, Bäder.\n\nZweiter Absatz.",
      merkmale: ["BALKON", "EINBAUKUECHE"],
      rundgangUrl: "https://rundgang.example.com/whg-3",
      grundrissId: gr.id,
    });
    await beginneNeuvermietung(editor, w.id, { heizkosten: "60", freiAb: "2099-01-01" });
    await legeEnergieausweisAn(editor, { wohnobjektId: objekt.id, art: "VERBRAUCH", kennwert: "112,5", energietraeger: "Gas", baujahr: "1994", effizienzklasse: "D" });

    await expect(erzeugeExposePdf(adminKey, w.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(erzeugeExposePdf(viewer, w.id)).rejects.toBeInstanceOf(VerbotenFehler);
    const r = await erzeugeExposePdf(admin, w.id);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r.dokumentId } });
    expect(dok).toMatchObject({ kategorie: "EXPOSE", wohnungId: w.id, fuerMieter: false, mimeTyp: "application/pdf" });
    expect(dok.dateiname).toMatch(/^Exposé WE 3 \d{4}-\d{2}-\d{2}\.pdf$/);
    const { leseAbgelegteDatei } = await import("@/server/speicher");
    const pdf = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    const text = normal(pdf.text);
    expect(pdf.titel).toBe("Exposé – Helle 2,5-Zimmer-Wohnung mit Balkon");
    for (const t of ["Eckdaten", "65,5 m²", "780,00 € monatlich", "davon Heizkosten 60,00 €", "Einbauküche", "Fotos", "Raum 7", "Grundriss", "Energieverbrauchsausweis", "112,5 kWh/(m²·a)", "Virtueller Rundgang", "https://rundgang.example.com/whg-3", "01.01.2099"]) {
      expect(text).toContain(t);
    }
    expect(text).not.toContain("Erika");
    expect((await holeExpose(viewer, w.id)).erzeugte.map((e) => e.id)).toEqual([r.dokumentId]);
  });
});
