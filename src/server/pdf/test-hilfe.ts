// Hilfen für Tests rund um PDFs (nur in *.test.ts verwenden): Text je Seite auslesen, kleines PNG erzeugen.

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
