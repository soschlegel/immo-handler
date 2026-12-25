// Bilder mit erfundenen Ortsdaten der Kamera für Tests (Paket „nacharbeit8“). Nur in *.test.ts verwenden.

import sharp from "sharp";

const GERAET = "Testkamera-4711";

export async function gpsBild(o: { format: "jpeg" | "png" | "webp"; breite?: number; hoehe?: number; drehung?: number; transparent?: boolean; farbe?: number }): Promise<Uint8Array> {
  const [breite, hoehe] = [o.breite ?? 120, o.hoehe ?? 80];
  const kanaele = o.transparent ? 4 : 3;
  const roh = Buffer.alloc(breite * hoehe * kanaele);
  for (let i = 0; i < roh.length; i++) roh[i] = ((Math.floor(i / kanaele / 8) * 7) % 200) + (o.farbe ?? 0);
  const bild = sharp(roh, { raw: { width: breite, height: hoehe, channels: kanaele } })
    .withExif({ IFD0: { Model: GERAET }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "7/1 0/1 0/1" } })
    .withMetadata({ orientation: o.drehung ?? 1 });
  const aus = o.format === "jpeg" ? bild.jpeg({ quality: 90 }) : o.format === "png" ? bild.png() : bild.webp({ quality: 90 });
  return new Uint8Array(await aus.toBuffer());
}

/** Steckt in der Datei noch etwas von der Kamera (Gerät oder GPS-Verzeichnis)? */
export function hatOrtsdaten(inhalt: Uint8Array): boolean {
  const b = Buffer.from(inhalt);
  // Zeiger auf das GPS-Verzeichnis (Tag 0x8825, Typ LONG) in beiden Byte-Folgen
  return b.includes(GERAET) || b.includes(Buffer.from([0x25, 0x88, 4, 0, 1, 0, 0, 0])) || b.includes(Buffer.from([0x88, 0x25, 0, 4, 0, 0, 0, 1]));
}
