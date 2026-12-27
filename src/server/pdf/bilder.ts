// Bilder für PDFs vorbereiten (Exposé und Übergabeprotokoll): verkleinern, nach EXIF drehen, WebP umwandeln; dazu
// die Vorschau der ersten Seite eines TIFF für die Oberfläche (Browser zeigen TIFF nicht an).
//
// Dafür dient `sharp`, eine optionale Abhängigkeit (package.json `optionalDependencies`, dieselbe Version, die auch
// Next.js mitbringt und in den Standalone-Build aufnimmt). Fehlt es auf einer Plattform (Installation ohne optionale
// Pakete), laufen die PDFs weiter – dann werden JPEG und PNG unverändert eingebettet (wie vor 0.2.30), WebP erscheint
// als Platzhalter und TIFF hat keine Vorschau (nur Herunterladen). Geladen wird es erst beim ersten Gebrauch, damit
// Worker und Tests ohne sharp starten. Nicht direkt importieren (AGENTS.md), sondern über diese Datei.
//
// Paket „sicher“: Vor jedem Einbetten werden die Maße aus dem Dateikopf geprüft (`src/server/bildmasse.ts`). Über
// FOTO_MAX_PIXEL oder mit unlesbaren Maßen wird nichts eingebettet (`zuGross`, die Aufrufer zeigen dann sichtbar
// „Bild zu groß, nicht im PDF“); unbearbeitet (ohne sharp oder nach einem Fehler von sharp) nur bis ORIGINAL_MAX_PIXEL.

import { flaecheErlaubt, FOTO_MAX_PIXEL, masseAmInhalt, ORIGINAL_MAX_PIXEL } from "@/server/bildmasse";

/** Bilder, die sharp hier verarbeitet. WebP und TIFF kann pdfkit nicht selbst einbetten (nur nach Umwandlung). */
const BILDER = new Set(["image/jpeg", "image/png", "image/webp", "image/tiff"]);
const NUR_GEWANDELT = new Set(["image/webp", "image/tiff"]);

export interface PdfBild {
  /** PNG oder JPEG, für pdfkit lesbar; null, wenn das Bild nicht eingebettet werden kann (z. B. WebP oder TIFF ohne sharp). */
  daten: Uint8Array | null;
  /** true, wenn sharp verkleinert bzw. umgewandelt hat. */
  bearbeitet: boolean;
  /** true, wenn das Bild wegen seiner Maße (zu groß oder nicht lesbar) nicht eingebettet wird. */
  zuGross?: boolean;
}

/** Sichtbarer Vermerk statt des Bildes (nie still weglassen). */
export const MELDUNG_BILD_ZU_GROSS = "Bild zu groß, nicht im PDF";

export interface VerkleinernOptionen {
  /** Längste Kante in Pixeln (Standard 1600; bei 150 dpi reicht das für eine halbe A4-Breite mehrfach). */
  kante?: number;
  /** JPEG-Qualität (Standard 80). */
  qualitaet?: number;
  /**
   * Nie das Original zurückgeben, immer neu kodieren (Paket „fotos“): So kommen weder Metadaten (GPS, Gerät) noch
   * eingebettete Inhalte des Bildes ins PDF. Ohne sharp oder nach einem Fehler von sharp ist `daten` dann null.
   */
  immerNeu?: boolean;
  /** PNG behalten (z. B. Grundrisse mit feinen Linien); sonst wird alles JPEG. */
  pngBehalten?: boolean;
}

type SharpFabrik = (eingabe: Uint8Array, o?: { failOn?: string; limitInputPixels?: number; raw?: { width: number; height: number; channels: 4 } }) => {
  rotate(): ReturnType<SharpFabrik>;
  resize(o: { width: number; height: number; fit: "inside"; withoutEnlargement: boolean }): ReturnType<SharpFabrik>;
  flatten(o: { background: string }): ReturnType<SharpFabrik>;
  jpeg(o: { quality: number; mozjpeg?: boolean }): ReturnType<SharpFabrik>;
  png(o: { compressionLevel: number; palette?: boolean }): ReturnType<SharpFabrik>;
  toColourspace(raum: "srgb"): ReturnType<SharpFabrik>;
  ensureAlpha(): ReturnType<SharpFabrik>;
  raw(): ReturnType<SharpFabrik>;
  toBuffer(): Promise<Buffer>;
  toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number } }>;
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
 * neu kodiert; ohne sharp JPEG/PNG unverändert, WebP und TIFF (erste Seite) nicht einbettbar. Scheitert sharp am
 * Bild, gilt dasselbe wie ohne. Maße aus dem Dateikopf: über FOTO_MAX_PIXEL oder unlesbar → `zuGross`; das Original
 * unverändert nur bis ORIGINAL_MAX_PIXEL.
 */
export async function bildFuerPdf(daten: Uint8Array, mimeTyp: string, o: VerkleinernOptionen = {}): Promise<PdfBild> {
  if (!BILDER.has(mimeTyp)) return { daten: null, bearbeitet: false };
  const zuGross: PdfBild = { daten: null, bearbeitet: false, zuGross: true };
  const masse = masseAmInhalt(daten);
  if (!flaecheErlaubt(masse, FOTO_MAX_PIXEL)) return zuGross;
  const originalErlaubt = flaecheErlaubt(masse, ORIGINAL_MAX_PIXEL);
  const unveraendert: PdfBild = NUR_GEWANDELT.has(mimeTyp) || o.immerNeu
    ? { daten: null, bearbeitet: false }
    : originalErlaubt
      ? { daten, bearbeitet: false }
      : zuGross;
  const sharp = await ladeSharp();
  if (!sharp) return unveraendert;
  const kante = o.kante ?? 1600;
  try {
    const bild = sharp(daten, { failOn: "error", limitInputPixels: FOTO_MAX_PIXEL })
      .rotate()
      .resize({ width: kante, height: kante, fit: "inside", withoutEnlargement: true });
    const aus =
      o.pngBehalten && mimeTyp === "image/png"
        ? await bild.png({ compressionLevel: 9, palette: true }).toBuffer()
        : await bild.flatten({ background: "#ffffff" }).jpeg({ quality: o.qualitaet ?? 80, mozjpeg: true }).toBuffer();
    // Nur verwenden, wenn es kleiner ist oder umgewandelt werden musste (WebP, TIFF; EXIF-Drehung bleibt sonst bei pdfkit).
    if (!o.immerNeu && !NUR_GEWANDELT.has(mimeTyp) && originalErlaubt && aus.length >= daten.length) return unveraendert;
    return { daten: new Uint8Array(aus), bearbeitet: true };
  } catch {
    return unveraendert;
  }
}

/**
 * Vorschau eines TIFF für die Oberfläche: erste Seite als JPEG (längste Kante 1600 px). null ohne sharp oder wenn
 * sharp das Bild nicht lesen kann – dann bleibt nur das Herunterladen.
 */
export async function tiffVorschau(daten: Uint8Array): Promise<Uint8Array | null> {
  const b = await bildFuerPdf(daten, "image/tiff", { kante: 1600, qualitaet: 82 });
  return b.daten;
}

/** Punkte eines Bilds (RGBA, 8 Bit). */
export interface Bildpunkte {
  daten: Uint8Array;
  breite: number;
  hoehe: number;
}

/**
 * Paket „unterschrift“: liest ein PNG oder JPEG in seine Punkte, nach EXIF gedreht und auf `kante` verkleinert. null ohne sharp, bei
 * unlesbaren Daten oder über ORIGINAL_MAX_PIXEL. Metadaten gehen dabei verloren.
 */
export async function bildpunkte(daten: Uint8Array, kante: number): Promise<Bildpunkte | null> {
  if (!flaecheErlaubt(masseAmInhalt(daten), ORIGINAL_MAX_PIXEL)) return null;
  const sharp = await ladeSharp();
  if (!sharp) return null;
  try {
    const { data, info } = await sharp(daten, { failOn: "error", limitInputPixels: ORIGINAL_MAX_PIXEL })
      .rotate()
      .resize({ width: kante, height: kante, fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { daten: new Uint8Array(data), breite: info.width, hoehe: info.height };
  } catch {
    return null;
  }
}

/** Punkte als PNG mit Durchsichtigkeit und ohne Metadaten, auf `kante` verkleinert; null ohne sharp. */
export async function punkteAlsPng(b: Bildpunkte, kante: number): Promise<Bildpunkte | null> {
  const sharp = await ladeSharp();
  if (!sharp) return null;
  const { data, info } = await sharp(b.daten, { raw: { width: b.breite, height: b.hoehe, channels: 4 } })
    .resize({ width: kante, height: kante, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
  return { daten: new Uint8Array(data), breite: info.width, hoehe: info.height };
}
