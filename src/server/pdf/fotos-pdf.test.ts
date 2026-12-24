// Zusammenfügen mit selbst erzeugten Testbildern: Seitenzahl, Format, Drehung, Größe, keine Metadaten, Grenzen.

import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { A4, FOTO_KANTE, MAX_FOTOS, MAX_FOTOS_EINGANG } from "@/lib/fotos-dokument";
import { brauchtTexterkennung } from "@/lib/texterkennung";
import { EingabeFehler } from "@/server/access/fehler";
import { leseTextMitSeiten } from "@/server/jobs/arten/dokumente";
import { fotosZuPdf, MELDUNG_DAUER, type DateiQuelle } from "./fotos-pdf";
import { riesenPng, testPng } from "./test-hilfe";

const quelle = (name: string, inhalt: Uint8Array): DateiQuelle => ({ name, groesse: inhalt.length, lese: async () => inhalt });

/** Rauschen in grober Körnung (wie ein Foto), linke Hälfte rot, rechte blau – damit ist die Drehung erkennbar. */
async function foto(breite: number, hoehe: number, o: { orientierung?: number; format?: "jpeg" | "webp" | "png"; rot?: [number, number, number] } = {}) {
  const b = Math.max(2, Math.round(breite / 4));
  const h = Math.max(2, Math.round(hoehe / 4));
  const roh = Buffer.alloc(b * h * 3);
  let z = 1;
  for (let i = 0; i < b * h; i++) {
    z = (z * 1103515245 + 12345) & 0x7fffffff;
    const links = i % b < b / 2;
    const f = links ? (o.rot ?? [200, 40, 40]) : [40, 40, 200];
    for (let k = 0; k < 3; k++) roh[i * 3 + k] = Math.min(255, f[k] + ((z >> 16) % 40));
  }
  const bild = sharp(roh, { raw: { width: b, height: h, channels: 3 } }).resize(breite, hoehe, { fit: "fill" });
  const mitExif = bild.withExif({ IFD0: { Make: "GeheimKamera", Model: "Geraet-4711" }, IFD3: { GPSLatitude: "52/1 31/1 0/1", GPSLatitudeRef: "N" } });
  const aus = o.orientierung ? mitExif.withMetadata({ orientation: o.orientierung }) : mitExif;
  return new Uint8Array(await aus[o.format ?? "jpeg"]({ quality: 92 }).toBuffer());
}

/** Eingebettete Bilder je Seite als JPEG-Bytes */
async function bilder(pdf: Uint8Array): Promise<Uint8Array[]> {
  const d = await PDFDocument.load(pdf);
  return d.getPages().map((p) => {
    const x = p.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
    const [name] = x.keys();
    return (x.lookup(name) as PDFRawStream).contents;
  });
}

async function meldung(p: Promise<unknown>): Promise<string> {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(EingabeFehler);
  return Object.values((e as EingabeFehler).feldFehler)[0];
}

describe("Fotos zu einem PDF", () => {
  it("je Foto eine A4-Seite in der gewählten Reihenfolge, hoch oder quer; JPEG, PNG und WebP; verkleinert", async () => {
    const pdf = await fotosZuPdf([
      quelle("quer.jpg", await foto(4000, 3000)),
      quelle("hoch.webp", await foto(600, 800, { format: "webp" })),
      quelle("klein.png", testPng(300, 200)),
    ]);
    const d = await PDFDocument.load(pdf, { updateMetadata: false });
    const groessen = d.getPages().map((p) => [p.getWidth(), p.getHeight()].map((n) => Number(n.toFixed(2))));
    expect(groessen).toEqual([[A4.lang, A4.kurz], [A4.kurz, A4.lang], [A4.lang, A4.kurz]]);
    const m = await Promise.all((await bilder(pdf)).map((b) => sharp(b).metadata()));
    expect(m.map((x) => [x.format, x.width, x.height])).toEqual([["jpeg", FOTO_KANTE, 1650], ["jpeg", 600, 800], ["jpeg", 300, 200]]);
    expect(d.getCreationDate()).toBeUndefined();
  });

  it("dreht nach EXIF: quer gespeichertes Hochformat wird eine hohe Seite, richtig herum", async () => {
    // Orientierung 6: zum Betrachten 90° im Uhrzeigersinn drehen → die linke (rote) Hälfte liegt danach oben
    const pdf = await fotosZuPdf([quelle("handy.jpg", await foto(800, 600, { orientierung: 6 }))]);
    const seite = (await PDFDocument.load(pdf)).getPage(0);
    expect(seite.getHeight()).toBeGreaterThan(seite.getWidth());
    const [b] = await bilder(pdf);
    const { data, info } = await sharp(b).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([600, 800]);
    const punkt = (x: number, y: number) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
    expect(punkt(300, 50)[0]).toBeGreaterThan(punkt(300, 50)[2]);
    expect(punkt(300, 750)[2]).toBeGreaterThan(punkt(300, 750)[0]);
  });

  it("keine Metadaten der Fotos im PDF (Gerät, GPS), auch bei kleinen Bildern; gleiche Fotos → gleiches PDF", async () => {
    const klein = await foto(400, 300);
    expect(Buffer.from(klein).includes("GeheimKamera")).toBe(true);
    const quellen = [quelle("a.jpg", klein), quelle("b.jpg", await foto(2000, 1500))];
    const pdf = await fotosZuPdf(quellen);
    for (const b of await bilder(pdf)) {
      const m = await sharp(b).metadata();
      expect([m.exif, m.xmp, m.iptc]).toEqual([undefined, undefined, undefined]);
      expect(Buffer.from(b).includes("GeheimKamera")).toBe(false);
    }
    expect(Buffer.from(await fotosZuPdf(quellen)).equals(Buffer.from(pdf))).toBe(true);
    expect(Buffer.from(await fotosZuPdf([...quellen].reverse())).equals(Buffer.from(pdf))).toBe(false);
  });

  it("lädt die Fotos nacheinander und bleibt bei fünf 12-MP-Fotos klein", async () => {
    const einzel = await foto(4000, 3000);
    let offen = 0;
    let hoechstens = 0;
    const quellen = Array.from({ length: 5 }, (_, i) => ({
      name: `f${i}.jpg`,
      groesse: einzel.length,
      lese: async () => {
        hoechstens = Math.max(hoechstens, ++offen);
        await new Promise((r) => setTimeout(r, 5));
        offen--;
        return einzel;
      },
    }));
    const pdf = await fotosZuPdf(quellen);
    expect(hoechstens).toBe(1);
    expect(pdf.length).toBeLessThan(5 * 1024 * 1024);
    expect(pdf.length).toBeLessThan(einzel.length * 5);
  });

  it("nichts fällt still weg: PDF, TIFF, falsche Endung, kaputtes Bild, Pixelbombe, zu viele, zu groß, Zeitgrenze", async () => {
    const gut = quelle("a.png", testPng(300, 200));
    const mit = (q: DateiQuelle) => meldung(fotosZuPdf([gut, q]));
    expect(await mit(quelle("b.pdf", new TextEncoder().encode("%PDF-1.4 x")))).toMatch(/^Seite 2 \(„b\.pdf“\): Ein Dokument ist entweder/);
    expect(await mit(quelle("b.tif", new Uint8Array(await sharp(testPng(20, 20)).tiff().toBuffer())))).toMatch(/Ein Dokument ist entweder/);
    expect(await mit(quelle("b.jpg", testPng(20, 20)))).toMatch(/passt nicht zu ihrer Endung/);
    expect(await mit(quelle("b.jpg", (await foto(400, 300)).slice(0, 3000)))).toMatch(/beschädigt oder nicht lesbar/);
    expect(await mit(quelle("b.png", riesenPng(4000, 3000)))).toMatch(/beschädigt oder nicht lesbar/);
    expect(await mit(quelle("b.png", riesenPng(10_000, 6_000)))).toMatch(/10000 × 6000 Pixeln zu groß \(höchstens 50 Megapixel\)/);
    expect(await mit(quelle("b.png", new Uint8Array(0)))).toMatch(/leer/);
    expect(await meldung(fotosZuPdf(Array.from({ length: MAX_FOTOS + 1 }, () => gut)))).toMatch(/Höchstens 30 Fotos/);
    expect(await meldung(fotosZuPdf([gut, { ...gut, groesse: 26 * 1024 * 1024 }]))).toMatch(/höchstens 25 MB/);
    const schwer = { ...gut, groesse: 30 * 1024 * 1024 };
    expect((await fotosZuPdf([gut, schwer], { maxEingabe: MAX_FOTOS_EINGANG })).length).toBeGreaterThan(0);
    expect(await meldung(fotosZuPdf([schwer, schwer, schwer, schwer], { maxEingabe: MAX_FOTOS_EINGANG }))).toMatch(/höchstens 100 MB/);
    let t = 0;
    expect(await meldung(fotosZuPdf([gut, gut], { maxMs: 10, jetzt: () => (t += 8) }))).toBe(MELDUNG_DAUER);
  });

  it("ohne Textebene: Der Auszug ist leer, die Texterkennung springt an wie bei einem gescannten PDF", async () => {
    const pdf = await fotosZuPdf([quelle("a.png", testPng(300, 200)), quelle("b.png", testPng(300, 200))]);
    const { text, seiten } = await leseTextMitSeiten(Buffer.from(pdf), "application/pdf");
    expect([text, seiten]).toEqual(["", 2]);
    expect(brauchtTexterkennung({ mimeTyp: "application/pdf", kategorie: "MIETVERTRAG", text, seiten })).toBe(true);
  });
});
