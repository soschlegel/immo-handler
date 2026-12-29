// Datenbank-Tests (Paket „luecken“): Ein großes Kamerafoto (24 Megapixel, über 10 MB, hochkant mit EXIF-Ausrichtung) über jeden Upload-Weg
// der Vermieterseite – angenommen, verkleinert, aufrecht, ohne Kameradaten, in vertretbarer Rechenzeit.
//
// Bescheid, Unterschrift, Schaden und „Fotos als Dokument“ speichern nie das Original. Einheit (Exposé) und Übergabeprotokoll behalten es
// als Beleg; verkleinert sind dort die Kacheln und das PDF.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_UNTERLAGE_BYTES } from "@/lib/interessenten/arten";
import { verkleinere } from "@/server/bildvorschau";
import { db } from "@/server/db";
import { kamerabild, testPng, ZETTEL } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei, MAX_GROESSE } from "@/server/speicher";
import { ladeDokumentDatei } from "./dokumente";
import { erzeugeExposePdf, fuegeExposeDateiHinzu } from "./expose";
import { alsEineDatei } from "./fotos-dokument";
import { ladeNachweis } from "./interessenten-loeschen";
import { ladeKostenuebernahmeHoch } from "./interessenten-nachweise";
import { interessentenBestand, neuerInteressent } from "./interessenten-test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { legeSchadenAn } from "./schaeden";
import { fuegeSchadenFotosHinzu, ladeSchadenFoto } from "./schaeden-fotos";
import { hatTestDatenbank } from "./test-hilfe";
import { fuegeUebergabeFotoHinzu } from "./uebergabe-dateien";
import { legeUebergabeprotokollAn, schliesseUebergabeAb } from "./uebergabeprotokolle";
import { speichereUnterschriftsbild, zeigeUnterschriftVorschau } from "./unterschriftsbild";

const quelle = (inhalt: Uint8Array, name = "IMG_0001.JPG") => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const KB = 1024;

describe.skipIf(!hatTestDatenbank)("Große Kamerafotos (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  let foto: Uint8Array;
  let zettel: Uint8Array;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-grosse-fotos-"));
    process.env.DATA_DIR = ablage;
    foto = await kamerabild();
    zettel = await kamerabild(ZETTEL);
  }, 60_000);
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Rechenzeit statt Uhr: Unter parallelen Arbeitern schwankt die Uhrzeit (AGENTS.md). */
  async function gemessen<T>(name: string, arbeit: () => Promise<T>): Promise<T> {
    const [cpu, uhr] = [process.cpuUsage(), performance.now()];
    const r = await arbeit();
    const { user, system } = process.cpuUsage(cpu);
    if (process.env.ZEITEN) console.info(`${name}: ${Math.round(performance.now() - uhr)} ms (Rechenzeit ${Math.round((user + system) / 1000)} ms)`);
    expect((user + system) / 1000, `${name}: Rechenzeit in ms`).toBeLessThan(15_000);
    return r;
  }

  /** Hochkant 2 : 3, oben links rot, unten rechts blau, ohne Kameradaten. */
  async function pruefeAufrecht(bild: Uint8Array, kante: number) {
    const m = await sharp(bild).metadata();
    expect(m).toMatchObject({ format: "jpeg", width: Math.round((kante * 2) / 3), height: kante });
    expect(m.exif).toBeUndefined();
    expect(m.orientation ?? 1).toBe(1);
    const ecke = async (left: number, top: number) => {
      const { channels } = await sharp(await sharp(bild).extract({ left, top, width: 20, height: 20 }).toBuffer()).stats();
      return channels.map((c) => c.mean);
    };
    const [r1, , b1] = await ecke(20, 20);
    const [r2, , b2] = await ecke(m.width! - 40, m.height! - 40);
    expect(r1 - b1, "oben links rot").toBeGreaterThan(100);
    expect(b2 - r2, "unten rechts blau").toBeGreaterThan(100);
  }

  async function jpegsIm(pdf: Uint8Array): Promise<Uint8Array[]> {
    const bilder: Uint8Array[] = [];
    for (const s of (await PDFDocument.load(pdf)).getPages()) {
      const x = s.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
      for (const k of x?.keys() ?? []) {
        const o = x!.lookup(k);
        if (o instanceof PDFRawStream && o.dict.get(PDFName.of("Filter"))?.toString().includes("DCTDecode")) bilder.push(o.contents);
      }
    }
    return bilder;
  }

  it("Das Testbild ist, was eine Kamera liefert: 24 Megapixel, 10 bis 25 MB, quer gespeichert, Ausrichtung 6", async () => {
    for (const b of [foto, zettel]) {
      expect(b.length).toBeGreaterThan(10 * KB * KB);
      expect(b.length).toBeLessThan(MAX_GROESSE);
      const m = await sharp(b).metadata();
      expect(m).toMatchObject({ width: 6000, height: 4000, orientation: 6 });
      expect(Buffer.from(m.exif!).includes("GeheimeKamera")).toBe(true);
    }
  });

  it("Interessent: Bescheid der Kostenübernahme", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    await db.interessent.update({ where: { id }, data: { amtZahlt: true } });
    expect(foto.length).toBeGreaterThan(MAX_UNTERLAGE_BYTES);
    await gemessen("Bescheid", () => ladeKostenuebernahmeHoch(ed, id, [quelle(foto)]));
    const u = await db.interessentUnterlage.findFirstOrThrow({ where: { interessentId: id } });
    const { inhalt } = await ladeNachweis(ed, id, u.id);
    await pruefeAufrecht(inhalt, 2400);
    expect(inhalt.length).toBeGreaterThan(50 * KB);
    expect(inhalt.length).toBeLessThan(2 * KB * KB);
  });

  it("Eigentümer: Unterschrift vom Zettel, freigestellt und beschnitten", async () => {
    const ad = n.admin.sitzung;
    const e = await db.eigentuemer.create({ data: { name: "Vera Vermieter", anschrift: "Musterweg 1" } });
    const eingabe = { datei: zettel, ohneHintergrund: true };
    const v = await gemessen("Unterschrift", () => zeigeUnterschriftVorschau(ad, e.id, eingabe));
    await speichereUnterschriftsbild(ad, e.id, 0, { ...eingabe, gezeigt: v.gezeigt });
    const u = await db.unterschriftsbild.findUniqueOrThrow({ where: { eigentuemerId: e.id } });
    const png = await leseAbgelegteDatei(u.sha256);
    const m = await sharp(png).metadata();
    expect(m).toMatchObject({ format: "png", hasAlpha: true, width: u.breite, height: u.hoehe });
    expect(m.exif).toBeUndefined();
    // Der Strich ist aufrecht gesehen breit und flach; ohne Drehung stünde er hochkant.
    expect(u.breite).toBeGreaterThan(3 * u.hoehe);
    expect(png.length).toBeLessThan(500 * KB);
  });

  it("Schaden: gespeichert wird das verkleinerte Foto", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const s = await legeSchadenAn(ed, { wohnungId: w1.id, titel: "Fenster klemmt", kategorie: "ELEKTRO" });
    await gemessen("Schaden", () => fuegeSchadenFotosHinzu(ed, s.id, [quelle(foto)]));
    const f = await db.schadenFoto.findFirstOrThrow({ where: { schadenId: s.id } });
    const { inhalt } = await ladeSchadenFoto(ed, s.id, f.id);
    await pruefeAufrecht(inhalt, Math.max(...(await sharp(inhalt).metadata().then((m) => [m.width!, m.height!]))));
    expect(inhalt.length).toBeLessThan(2 * KB * KB);
  });

  it("Dokument aus Fotos: eine aufrechte Seite", async () => {
    const pdf = await gemessen("Fotos als Dokument", () => alsEineDatei(n.editor.sitzung, [quelle(foto), quelle(new Uint8Array(testPng(60, 40)), "klein.png")]));
    const bilder = await jpegsIm(pdf!.inhalt);
    expect(bilder).toHaveLength(2);
    await pruefeAufrecht(bilder[0], (await sharp(bilder[0]).metadata()).height!);
    expect(pdf!.inhalt.length).toBeLessThan(4 * KB * KB);
  });

  it("Einheit: Original bleibt, Kachel und Exposé-PDF sind verkleinert und aufrecht", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const d = await fuegeExposeDateiHinzu(ed, w1.id, "FOTO", { name: "wohnzimmer.jpg", inhalt: foto }, "Wohnzimmer");
    const datei = await ladeDokumentDatei(ed, d.id);
    expect(datei.inhalt.length).toBe(foto.length);
    const kachel = await gemessen("Kachel", () => verkleinere(datei));
    if (kachel.art !== "klein") throw new Error(`Kachel: ${kachel.art}`);
    await pruefeAufrecht(kachel.inhalt, 480);
    expect(kachel.inhalt.length).toBeLessThan(100 * KB);
    const { dokumentId: id } = await gemessen("Exposé", () => erzeugeExposePdf(ed, w1.id));
    const { inhalt } = await ladeDokumentDatei(ed, id);
    const bilder = await jpegsIm(inhalt);
    expect(bilder.length).toBeGreaterThan(0);
    for (const b of bilder) await pruefeAufrecht(b, (await sharp(b).metadata()).height!);
    expect(inhalt.length).toBeLessThan(4 * KB * KB);
  });

  it("Übergabeprotokoll: Original bleibt, das PDF trägt das verkleinerte, aufrechte Foto", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2024-01-01", kaltmiete: "650", kontoAb: "2026-12-01", mieter: [{ name: "Mara Muster" }] });
    const p = await legeUebergabeprotokollAn(ed, mv.id, { art: "EINZUG", datum: "2024-01-01", keineZaehler: true, raeume: [{ name: "Bad", zustand: "MANGEL", beschreibung: "Fliese gesprungen" }] });
    const f = await fuegeUebergabeFotoHinzu(ed, p.id, { name: "bad.jpg", inhalt: foto }, { raumIndex: 0 });
    expect(f.foto.groesse).toBe(foto.length);
    const fertig = await gemessen("Übergabe-PDF", () => schliesseUebergabeAb(ed, p.id, f.version, { hinweis: "Original im Ordner." }));
    const { inhalt } = await ladeDokumentDatei(ed, fertig.dokumentId!);
    const bilder = await jpegsIm(inhalt);
    expect(bilder).toHaveLength(1);
    await pruefeAufrecht(bilder[0], 1600);
    expect(inhalt.length).toBeLessThan(2 * KB * KB);
  });
});
