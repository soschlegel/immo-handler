// Hilfen für Tests rund um PDFs (nur in *.test.ts verwenden): Text je Seite auslesen, kleines PNG und großes JPEG erzeugen.

import { randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { extractText, getDocumentProxy } from "unpdf";

/** Text je Seite und Metadaten eines PDFs (über unpdf, wie die Textauslese der Dokumente). */
export async function lesePdf(daten: Uint8Array): Promise<{ seiten: string[]; text: string; titel: string | null; sprache: string | null }> {
  const pdf = await getDocumentProxy(new Uint8Array(daten));
  const { text } = await extractText(pdf, { mergePages: false });
  const meta = await pdf.getMetadata();
  const info = meta.info as { Title?: string; Language?: string };
  return { seiten: text, text: text.join("\n"), titel: info.Title ?? null, sprache: info.Language ?? null };
}

/** PNG mit einer Farbe (RGB), `breite` × `hoehe` Pixel. */
export function testPng(breite: number, hoehe: number, rgb: [number, number, number] = [40, 90, 160]): Buffer {
  const abschnitt = (typ: string, daten: Buffer) => {
    const laenge = Buffer.alloc(4);
    laenge.writeUInt32BE(daten.length);
    const typUndDaten = Buffer.concat([Buffer.from(typ, "ascii"), daten]);
    const pruef = Buffer.alloc(4);
    pruef.writeUInt32BE(crc32(typUndDaten) >>> 0);
    return Buffer.concat([laenge, typUndDaten, pruef]);
  };
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(breite, 0);
  kopf.writeUInt32BE(hoehe, 4);
  kopf[8] = 8; // Bittiefe
  kopf[9] = 2; // RGB
  const zeile = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: breite }, () => rgb).flat())]);
  const roh = Buffer.concat(Array.from({ length: hoehe }, () => zeile));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    abschnitt("IHDR", kopf),
    abschnitt("IDAT", deflateSync(roh)),
    abschnitt("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * „Pixelbombe“: PNG, dessen Kopf riesige Maße angibt (Standard 20 000 × 20 000 = 400 MP), auf der Platte aber nur
 * wenige Byte groß ist (die Bilddaten passen nicht dazu – gelesen wird nur der Kopf). Mit korrekter Prüfsumme.
 */
export function riesenPng(breite = 20_000, hoehe = 20_000): Buffer {
  const b = Buffer.from(testPng(1, 1));
  b.writeUInt32BE(breite, 16);
  b.writeUInt32BE(hoehe, 20);
  b.writeUInt32BE(crc32(b.subarray(12, 29)) >>> 0, 29);
  return b;
}

/** JPEG mit Rauschen, 3600 × 2400 Pixel und damit über 10 MB groß; `ausrichtung` ist die Angabe der Kamera (EXIF, 6 = hochkant). */
export async function grossesFoto(ausrichtung = 1): Promise<Uint8Array> {
  const { default: sharp } = await import("sharp");
  const roh = randomBytes(3600 * 2400 * 3);
  return new Uint8Array(await sharp(roh, { raw: { width: 3600, height: 2400, channels: 3 } }).jpeg({ quality: 100 }).withMetadata({ orientation: ausrichtung }).toBuffer());
}
