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

/** Farbe je Bildpunkt im Bereich 0–255; `x`, `y` von 0 bis 1 über das aufrecht gezeigte Bild. */
export type Motiv = (x: number, y: number) => readonly [number, number, number];

/** Verläufe wie in einem Zimmer mit Fenster; aufrecht gesehen ist die Ecke oben links rot und unten rechts blau. */
export const ZIMMER: Motiv = (x, y) => (x < 0.25 && y < 0.25 ? [205, 45, 45] : x > 0.75 && y > 0.75 ? [40, 60, 200] : [90 + 120 * x, 100 + 90 * y, 120 + 60 * (1 - x)]);

/** Heller Zettel im Lampenlicht, darauf in der oberen Hälfte ein dunkler, geschwungener Strich (Unterschrift). */
export const ZETTEL: Motiv = (x, y) => {
  const strich = x > 0.2 && x < 0.8 && Math.abs(y - (0.3 + 0.05 * Math.sin(x * 30))) < 0.006;
  return strich ? [30, 35, 70] : [225 - 40 * y, 222 - 40 * y, 212 - 40 * y];
};

/**
 * Foto wie aus einer Kamera (Paket „luecken“): 6000 × 4000 Bildpunkte, Verläufe mit Rauschen des Sensors, dadurch über 10 MB; hochkant
 * gehalten, also quer gespeichert mit EXIF-Ausrichtung 6, dazu Kamera, Ort und Farbprofil. Dauert ein bis zwei Sekunden: je Datei einmal erzeugen.
 */
export async function kamerabild(motiv: Motiv = ZIMMER): Promise<Uint8Array> {
  const { default: sharp } = await import("sharp");
  const [breite, hoehe] = [6000, 4000];
  const roh = Buffer.allocUnsafe(breite * hoehe * 3);
  const rauschen = randomBytes(1 << 20);
  for (let sy = 0, i = 0; sy < hoehe; sy++) {
    for (let sx = 0; sx < breite; sx++) {
      // Ausrichtung 6: Zum Ansehen wird um 90 Grad im Uhrzeigersinn gedreht; oben links gespeichert steht dann oben rechts.
      const farbe = motiv(1 - (sy + 0.5) / hoehe, (sx + 0.5) / breite);
      for (let k = 0; k < 3; k++, i++) roh[i] = Math.max(0, Math.min(255, farbe[k] + (rauschen[(i * 7919) & 0xfffff] - 128) / 8));
    }
  }
  const jpeg = await sharp(roh, { raw: { width: breite, height: hoehe, channels: 3 } })
    .withExif({ IFD0: { Make: "GeheimeKamera", Model: "Test 1" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 20/1 0/1" } })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
    .toBuffer();
  return new Uint8Array(jpeg);
}
