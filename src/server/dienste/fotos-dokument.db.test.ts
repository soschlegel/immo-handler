// Datenbank-Tests (Paket „fotos“): mehrere Fotos → ein Dokument über die vorhandenen Ablage-Wege (Dokument am
// Mietverhältnis, unterschriebenes Exemplar, Beleg, Eingang, REST), Doppelte, Texterkennung, Rechte.

import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as listenRoute from "@/app/api/v1/[art]/route";
import { entzerreZeilen, leeresBild, quadratZuViereck, zielGroesse } from "@/lib/scan/entzerren";
import { inPixel, type Viereck } from "@/lib/scan/geometrie";
import { erzeugeFoto } from "@/lib/scan/test-hilfe";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { plaetze } from "@/server/last/plaetze";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { setzeAufrufer } from "@/server/texterkennung/aufrufer";
import { testAufrufer } from "@/server/texterkennung/test-aufrufer";
import { vergissVerfuegbarkeit } from "@/server/texterkennung/verfuegbar";
import { legeBuchungMitBelegAn } from "./beleg-buchung";
import { legeDokumentAn } from "./dokumente";
import { legeInEingangAb, listeEingang } from "./eingang";
import { alsEineDatei, fuegeEingangZusammen, MELDUNG_KATEGORIE_FOTO } from "./fotos-dokument";
import { mitFrischenBegrenzungen, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { testPdf } from "./test-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { haengeVertragsdokumentAn } from "./vertragsdokumente";

const quer = new Uint8Array(testPng(900, 600, [200, 40, 40]));
const hoch = new Uint8Array(testPng(600, 900, [40, 160, 40]));
const quadrat = new Uint8Array(testPng(700, 700, [40, 40, 200]));
const quelle = (name: string, inhalt: Uint8Array): DateiQuelle => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const drei = [quelle("s1.png", quer), quelle("s2.png", hoch), quelle("s3.png", quadrat)];

/** Ausrichtung je Seite des abgelegten PDFs, z. B. „quer hoch hoch“ */
async function seiten(hash: string): Promise<string> {
  const d = await PDFDocument.load(await leseAbgelegteDatei(hash));
  return d.getPages().map((p) => (p.getWidth() > p.getHeight() ? "quer" : "hoch")).join(" ");
}

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

describe.skipIf(!hatTestDatenbank)("Mehrere Fotos als ein Dokument (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-fotos-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => {
    setzeAufrufer();
    vergissVerfuegbarkeit();
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("am Mietverhältnis: ein Dokument (PDF) mit drei Seiten in Reihenfolge; eine Datei bleibt, wie sie ist", async () => {
    const ed = n.editor.sitzung;
    const { mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
    const dok = await legeDokumentAn(ed, { titel: "Brief", kategorie: "KORRESPONDENZ", mietverhaeltnisId: mvA.id }, await alsEineDatei(ed, drei, { titel: "Brief" }));
    expect(dok).toMatchObject({ mimeTyp: "application/pdf", dateiname: "Brief.pdf", titel: "Brief", mietverhaeltnisId: mvA.id });
    expect(await seiten(dok.sha256)).toBe("quer hoch hoch");
    expect(await db.dokument.count({ where: { mietverhaeltnisId: mvA.id } })).toBe(1);

    // Gleiche Fotos, gleiche Reihenfolge → gleiche Datei (Doppelte unter „Bereinigen“); andere Reihenfolge → andere
    expect(sha256((await alsEineDatei(ed, drei))!.inhalt)).toBe(dok.sha256);
    expect(sha256((await alsEineDatei(ed, [...drei].reverse()))!.inhalt)).not.toBe(dok.sha256);

    expect(await alsEineDatei(ed, [drei[0]])).toEqual({ name: "s1.png", inhalt: quer });
    expect(await alsEineDatei(ed, [quelle("", new Uint8Array(0))])).toBeNull();
    expect(await alsEineDatei(ed, [])).toBeNull();
    expect((await alsEineDatei(ed, drei))!.name).toMatch(/^Fotos vom \d\d\.\d\d\.\d{4}\.pdf$/);
  });

  it("zugeschnittene Blätter (Paket „scan“) werden wie jedes Foto geprüft und neu kodiert: Seitenverhältnis des Blatts, keine Metadaten", async () => {
    const ed = n.editor.sitzung;
    const { mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
    const ecken: Viereck = [{ x: 0.2, y: 0.06 }, { x: 0.94, y: 0.17 }, { x: 0.8, y: 0.94 }, { x: 0.06, y: 0.83 }];
    const foto = erzeugeFoto({ breite: 450, hoehe: 600, untergrund: "dunkel", blaetter: [{ ecken }] });
    const px = inPixel(ecken, 450, 600);
    const ziel = leeresBild(zielGroesse(px, 2200));
    entzerreZeilen(foto, quadratZuViereck(px)!, ziel);
    const jpeg = await sharp(Buffer.from(ziel.daten.buffer), { raw: { width: ziel.breite, height: ziel.hoehe, channels: 4 } })
      .withExif({ IFD0: { Make: "GeheimKamera" } })
      .jpeg()
      .toBuffer();
    const blatt = quelle("blatt.jpg", new Uint8Array(jpeg));
    const dok = await legeDokumentAn(ed, { titel: "Blätter", kategorie: "KORRESPONDENZ", mietverhaeltnisId: mvA.id }, await alsEineDatei(ed, [blatt, drei[0]]));
    const seite = (await PDFDocument.load(await leseAbgelegteDatei(dok.sha256))).getPage(0);
    const bilder = seite.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
    const bild = (bilder.lookup(bilder.keys()[0]) as PDFRawStream).contents;
    const m = await sharp(bild).metadata();
    expect([m.format, m.width, m.height, m.exif]).toEqual(["jpeg", ziel.breite, ziel.hoehe, undefined]);
    expect(Buffer.from(bild).equals(jpeg)).toBe(false);

    // Der Name schützt nicht: Der Inhalt entscheidet, im PDF wie als einzelne Datei.
    const falsch = quelle("blatt.jpg", new TextEncoder().encode("<script>alert(1)</script>"));
    expect(((await fehlerVon(alsEineDatei(ed, [blatt, falsch]))) as EingabeFehler).feldFehler.datei).toMatch(/Seite 2/);
    expect(await fehlerVon(alsEineDatei(ed, [falsch]).then((d) => legeDokumentAn(ed, { titel: "x", kategorie: "RECHNUNG", mietverhaeltnisId: mvA.id }, d)))).toBeInstanceOf(EingabeFehler);
  });

  it("gemischt, leere Datei und Kategorie Foto werden abgelehnt, die Meldung steht am Feld; besetzt → 429", async () => {
    const ed = n.editor.sitzung;
    const gemischt = await fehlerVon(alsEineDatei(ed, [drei[0], quelle("a.pdf", new Uint8Array(testPdf("x")))], { feld: "belegDatei" }));
    expect(gemischt).toBeInstanceOf(EingabeFehler);
    expect((gemischt as EingabeFehler).feldFehler.belegDatei).toMatch(/entweder eine einzelne Datei/);
    expect(((await fehlerVon(alsEineDatei(ed, [drei[0], quelle("b.png", new Uint8Array(0))]))) as EingabeFehler).feldFehler.datei).toMatch(/leer/);
    expect(((await fehlerVon(alsEineDatei(ed, drei, { kategorie: "FOTO" }))) as EingabeFehler).feldFehler.datei).toBe(MELDUNG_KATEGORIE_FOTO);
    const frei = [plaetze.fotos.belege(), plaetze.fotos.belege()];
    expect(await fehlerVon(alsEineDatei(ed, drei))).toBeInstanceOf(ZuVieleAnfragenFehler);
    frei.forEach((f) => f());
    expect(plaetze.fotos.frei).toBe(2);
    expect(await fehlerVon(alsEineDatei(n.viewer.sitzung, drei))).toBeInstanceOf(VerbotenFehler);
  });

  it("unterschriebenes Exemplar aus zwei Fotos; Beleg aus Fotos: gleiche Fotos am selben Ort verknüpfen das vorhandene Dokument", async () => {
    const ed = n.editor.sitzung;
    const { mvA, wohnungA } = await zweiMietverhaeltnisse(n.admin.sitzung);
    const ex = await haengeVertragsdokumentAn(
      ed,
      { mietverhaeltnisId: mvA.id, art: "VERTRAG", unterschriebenAm: "2025-01-10", vermieterUnterschrieben: "ja", mieterUnterschrieben: "ja" },
      await alsEineDatei(ed, drei.slice(0, 2), { titel: "Mietvertrag unterschrieben" }),
    );
    const vertrag = await db.dokument.findUniqueOrThrow({ where: { id: ex.dokumentId! } });
    expect(vertrag).toMatchObject({ mimeTyp: "application/pdf", kategorie: "MIETVERTRAG", dateiname: "Mietvertrag unterschrieben.pdf", fuerMieter: false });
    expect(await seiten(vertrag.sha256)).toBe("quer hoch");

    const bu = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "10", datum: "2025-03-14", wohnungId: wohnungA.id };
    const eins = await legeBuchungMitBelegAn(ed, bu, await alsEineDatei(ed, drei, { feld: "belegDatei" }));
    const zwei = await legeBuchungMitBelegAn(ed, bu, await alsEineDatei(ed, drei, { feld: "belegDatei" }));
    expect([eins.vorhanden, zwei.vorhanden]).toEqual([false, true]);
    expect(zwei.buchung.dokumentId).toBe(eins.buchung.dokumentId);
  });

  it("Texterkennung: Das PDF hat keine Textebene, der Job folgt wie bei einem Scan und macht es durchsuchbar", async () => {
    const t = testAufrufer({ seiten: 3, text: (nr) => `Mietvertrag Blatt ${nr} über eine Wohnung in der Lindenallee` });
    setzeAufrufer(t.aufrufer);
    vergissVerfuegbarkeit();
    const ed = n.editor.sitzung;
    const { mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { id } = await legeDokumentAn(ed, { titel: "Scan", kategorie: "KORRESPONDENZ", mietverhaeltnisId: mvA.id }, await alsEineDatei(ed, drei));
    for (let i = 0; i < 10; i++) if ((await bearbeiteNaechstenJob()) === "leer") break;
    const dok = await db.dokument.findUniqueOrThrow({ where: { id } });
    expect(dok).toMatchObject({ ocrStatus: "FERTIG", textQuelle: "TEXTERKENNUNG" });
    expect(dok.text).toContain("Mietvertrag Blatt 3");
  });

  it("Eingang: einzelne Fotos zusammenfügen – ein PDF-Eintrag, Einzelne samt Dateien weg, AuditLog; nur eigene, nur Web", async () => {
    const ed = n.editor.sitzung;
    const { angelegt } = await legeInEingangAb(ed, [
      { name: "s1.png", inhalt: quer },
      { name: "s2.png", inhalt: hoch },
      { name: "s3.png", inhalt: quadrat },
      { name: "notiz.txt", inhalt: new TextEncoder().encode("bleibt") },
    ], { titel: "Brief der Verwaltung" });
    // Ids in der Reihenfolge der Dateien, unabhängig von der Sperr-Reihenfolge
    const namen = await Promise.all(angelegt.map(async (id) => (await db.eingangsDatei.findUniqueOrThrow({ where: { id } })).dateiname));
    expect(namen).toEqual(["s1.png", "s2.png", "s3.png", "notiz.txt"]);

    expect(await fehlerVon(fuegeEingangZusammen(ed, [angelegt[0], angelegt[0]]))).toBeInstanceOf(EingabeFehler);
    expect(((await fehlerVon(fuegeEingangZusammen(ed, [angelegt[0], angelegt[3]]))) as EingabeFehler).feldFehler.ids).toMatch(/Seite 2 \(„notiz\.txt“\)/);
    expect(await fehlerVon(fuegeEingangZusammen(ed, [angelegt[0], "gibtsnicht"]))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(fuegeEingangZusammen(n.admin.sitzung, angelegt.slice(0, 2)))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(fuegeEingangZusammen({ ...ed, art: "key" } as typeof ed, angelegt.slice(0, 2)))).toBeInstanceOf(VerbotenFehler);
    expect(await db.eingangsDatei.count()).toBe(4);

    const r = await fuegeEingangZusammen(ed, [angelegt[1], angelegt[0]]);
    expect(r.seiten).toBe(2);
    const liste = await listeEingang(ed);
    expect(liste.map((e) => e.dateiname).sort()).toEqual(["Brief der Verwaltung.pdf", "notiz.txt", "s3.png"]);
    const neu = await db.eingangsDatei.findUniqueOrThrow({ where: { id: r.id } });
    expect(neu).toMatchObject({ mimeTyp: "application/pdf", titel: "Brief der Verwaltung" });
    expect(await seiten(neu.sha256)).toBe("hoch quer");
    expect([await dateiVorhanden(sha256(quer)), await dateiVorhanden(sha256(hoch)), await dateiVorhanden(sha256(quadrat))]).toEqual([false, false, true]);
    expect((await db.auditLog.findFirstOrThrow({ where: { aktion: "eingang-zusammenfuegen" } })).details).toMatchObject({ seiten: 2, aus: [angelegt[1], angelegt[0]] });
  });

  it("REST: mehrere Fotos im Feld „datei“ → ein Dokument bzw. ein Eintrag; gemischt 400, READ-Key 403", async () => {
    const { mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
    const schreib = (await neuerKey(n.editor, "WRITE")).key;
    const lese = (await neuerKey(n.editor, "READ")).key;
    const sende = (key: string, art: string, felder: Record<string, string>, dateien: [string, Uint8Array][]) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(felder)) f.append(k, v);
      for (const [name, inhalt] of dateien) f.append("datei", new Blob([new Uint8Array(inhalt)]), name);
      return listenRoute.POST(new Request(`http://localhost/api/v1/${art}`, { method: "POST", body: f, headers: { authorization: `Bearer ${key}` } }), { params: Promise.resolve({ art }) });
    };
    const ort = { kategorie: "KORRESPONDENZ", mietverhaeltnisId: mvA.id };
    const r = await sende(schreib, "dokumente", ort, [["a.png", hoch], ["b.png", quer]]);
    expect(r.status).toBe(201);
    const { daten } = await r.json();
    expect(daten).toMatchObject({ mimeTyp: "application/pdf" });
    expect(await seiten((await db.dokument.findUniqueOrThrow({ where: { id: daten.id } })).sha256)).toBe("hoch quer");

    const gemischt = await sende(schreib, "dokumente", ort, [["a.png", hoch], ["b.pdf", new Uint8Array(testPdf("x"))]]);
    expect(gemischt.status).toBe(400);
    expect((await gemischt.json()).felder.datei).toMatch(/Seite 2/);
    expect((await sende(lese, "dokumente", ort, [["a.png", hoch], ["b.png", quer]])).status).toBe(403);
    expect(await db.dokument.count()).toBe(1);

    const eingang = await sende(schreib, "eingang", { titel: "Post" }, [["a.png", hoch], ["b.png", quer]]);
    expect(eingang.status).toBe(201);
    expect((await eingang.json()).daten).toMatchObject({ dateiname: "Post.pdf", mimeTyp: "application/pdf" });
    expect((await readdir(ablage)).length).toBe(1);
  });
});
