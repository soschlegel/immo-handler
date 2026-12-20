// Bilder für PDFs vorbereiten (Exposé und Übergabeprotokoll): verkleinern, nach EXIF drehen, WebP umwandeln.
//
// Dafür dient `sharp`, das Next.js schon mitbringt (optionale Abhängigkeit von `next`, in der Lock-Datei; Next nimmt
// es in den Standalone-Build für die Bildoptimierung auf). Es ist bewusst keine eigene Abhängigkeit in package.json:
// Fehlt es auf einer Plattform (Installation ohne optionale Pakete), laufen die PDFs weiter – dann werden JPEG und
// PNG unverändert eingebettet (wie vor 0.2.30) und WebP erscheint als Platzhalter. Geladen wird es erst beim ersten
// Gebrauch, damit Worker und Tests ohne sharp starten.

const BILDER = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface PdfBild {
  /** PNG oder JPEG, für pdfkit lesbar; null, wenn das Bild nicht eingebettet werden kann (z. B. WebP ohne sharp). */
  daten: Uint8Array | null;
  /** true, wenn sharp verkleinert bzw. umgewandelt hat. */
  bearbeitet: boolean;
}

export interface VerkleinernOptionen {
  /** Längste Kante in Pixeln (Standard 1600; bei 150 dpi reicht das für eine halbe A4-Breite mehrfach). */
  kante?: number;
  /** JPEG-Qualität (Standard 80). */
  qualitaet?: number;
  /** PNG behalten (z. B. Grundrisse mit feinen Linien); sonst wird alles JPEG. */
  pngBehalten?: boolean;
}

type SharpFabrik = (eingabe: Uint8Array, o?: { failOn?: string; limitInputPixels?: number }) => {
  rotate(): ReturnType<SharpFabrik>;
  resize(o: { width: number; height: number; fit: "inside"; withoutEnlargement: boolean }): ReturnType<SharpFabrik>;
  flatten(o: { background: string }): ReturnType<SharpFabrik>;
  jpeg(o: { quality: number; mozjpeg?: boolean }): ReturnType<SharpFabrik>;
  png(o: { compressionLevel: number; palette?: boolean }): ReturnType<SharpFabrik>;
  toBuffer(): Promise<Buffer>;
};

let geladen: Promise<SharpFabrik | null> | null = null;

/** sharp einmal laden; null, wenn es nicht vorhanden oder nicht ladbar ist. */
export function ladeSharp(): Promise<SharpFabrik | null> {
  geladen ??= import("sharp").then(
    (m) => (m.default ?? m) as unknown as SharpFabrik,
    () => null,
  );
  return geladen;
}

/**
 * Bereitet ein Bild für das PDF vor: mit sharp gedreht (EXIF), auf `kante` verkleinert und als JPEG (bzw. PNG)
 * neu kodiert; ohne sharp JPEG/PNG unverändert, WebP nicht einbettbar. Scheitert sharp am Bild, gilt dasselbe wie ohne.
 */
export async function bildFuerPdf(daten: Uint8Array, mimeTyp: string, o: VerkleinernOptionen = {}): Promise<PdfBild> {
  if (!BILDER.has(mimeTyp)) return { daten: null, bearbeitet: false };
  const unveraendert: PdfBild = { daten: mimeTyp === "image/webp" ? null : daten, bearbeitet: false };
  const sharp = await ladeSharp();
  if (!sharp) return unveraendert;
  const kante = o.kante ?? 1600;
  try {
    const bild = sharp(daten, { failOn: "error", limitInputPixels: 120_000_000 })
      .rotate()
      .resize({ width: kante, height: kante, fit: "inside", withoutEnlargement: true });
    const aus =
      o.pngBehalten && mimeTyp === "image/png"
        ? await bild.png({ compressionLevel: 9, palette: true }).toBuffer()
        : await bild.flatten({ background: "#ffffff" }).jpeg({ quality: o.qualitaet ?? 80, mozjpeg: true }).toBuffer();
    // Nur verwenden, wenn es kleiner ist oder umgewandelt werden musste (WebP, EXIF-Drehung bleibt sonst bei pdfkit).
    if (mimeTyp !== "image/webp" && aus.length >= daten.length) return unveraendert;
    return { daten: new Uint8Array(aus), bearbeitet: true };
  } catch {
    return unveraendert;
  }
}
