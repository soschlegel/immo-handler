// Fotos im Browser verkleinern (Paket „fotos“), bevor sie als Seiten eines PDFs hochgeladen werden: Zehn Handyfotos
// (40 MB) passen sonst nicht in eine Anfrage (25 MB) und brauchen am Handy lange. Maßgeblich bleibt der Server – er
// prüft und kodiert jedes Bild neu; gelingt das Verkleinern hier nicht, geht das Original hoch.

import { FOTO_KANTE } from "@/lib/fotos-dokument";
import type { Viereck } from "@/lib/scan/geometrie";

/** Etwas höher als am Server, weil dort ein zweites Mal kodiert wird. */
export const QUALITAET = 0.85;
/** JPEGs bis zu dieser Größe und Kante bleiben, wie sie sind (kein unnötiges zweites Kodieren). */
const KLEIN_GENUG = 900 * 1024;
export const KACHEL_KANTE = 320;

export interface Verkleinert {
  datei: File;
  /** kleine Fassung für die Seitenliste; null, wenn der Browser das Bild nicht lesen kann */
  kachel: Blob | null;
  /** nur mit `erkenne` (Paket „scan“): Ecken des Blatts, wenn sie sicher erkannt sind */
  blatt: Viereck | null;
  /** Lässt sich dieses Foto in diesem Browser zuschneiden? */
  zuschneidbar: boolean;
}

let verlaesslich: boolean | null = null;

/** Manche Browser verfälschen gelesene Canvas-Bilder absichtlich (Schutz vor Wiedererkennung) – dann nicht verkleinern. */
export function canvasVerlaesslich(): boolean {
  if (verlaesslich !== null) return verlaesslich;
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext("2d");
  if (!ctx) return (verlaesslich = false);
  ctx.fillStyle = "rgb(200, 40, 90)";
  ctx.fillRect(0, 0, 16, 32);
  ctx.fillStyle = "rgb(20, 160, 230)";
  ctx.fillRect(16, 0, 16, 32);
  const d = ctx.getImageData(0, 0, 32, 32).data;
  verlaesslich = true;
  for (let i = 0; i < d.length; i += 4) {
    const soll = (i / 4) % 32 < 16 ? [200, 40, 90] : [20, 160, 230];
    if (soll.some((w, k) => Math.abs(d[i + k] - w) > 3)) verlaesslich = false;
  }
  return verlaesslich;
}

export function alsJpeg(bild: ImageBitmap | HTMLCanvasElement, kante: number, qualitaet: number): Promise<Blob | null> {
  const massstab = Math.min(1, kante / Math.max(bild.width, bild.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bild.width * massstab));
  c.height = Math.max(1, Math.round(bild.height * massstab));
  const ctx = c.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = "#ffffff"; // durchsichtige Stellen (PNG, WebP) weiß wie auf Papier
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bild, 0, 0, c.width, c.height);
  return new Promise((fertig) => c.toBlob(fertig, "image/jpeg", qualitaet));
}

/** Kurze Pause zwischen zwei Rechenschritten, damit der Browser Eingaben und Anzeige bedienen kann. */
export const luft = (): Promise<void> => new Promise((weiter) => setTimeout(weiter, 0));

/** Name der Datei mit der Endung .jpg */
export const jpegName = (name: string): string => `${name.replace(/\.[^.]*$/, "") || "foto"}.jpg`;

export async function verkleinereFoto(original: File, erkenne?: (bild: ImageBitmap) => Viereck | null): Promise<Verkleinert> {
  let bild: ImageBitmap | null = null;
  try {
    // Dreht nach der Angabe der Kamera (EXIF), das Ergebnis steht also aufrecht.
    bild = await createImageBitmap(original, { imageOrientation: "from-image" });
    const kachel = await alsJpeg(bild, KACHEL_KANTE, 0.8);
    const zuschneidbar = canvasVerlaesslich();
    let blatt: Viereck | null = null;
    if (erkenne && zuschneidbar) {
      await luft();
      blatt = erkenne(bild);
      await luft();
    }
    const rest = { kachel, blatt, zuschneidbar };
    const klein = original.type === "image/jpeg" && original.size <= KLEIN_GENUG && Math.max(bild.width, bild.height) <= FOTO_KANTE;
    if (klein || !zuschneidbar) return { datei: original, ...rest };
    const jpeg = await alsJpeg(bild, FOTO_KANTE, QUALITAET);
    if (!jpeg || jpeg.type !== "image/jpeg" || jpeg.size >= original.size) return { datei: original, ...rest };
    return { datei: new File([jpeg], jpegName(original.name), { type: "image/jpeg", lastModified: original.lastModified }), ...rest };
  } catch {
    return { datei: original, kachel: null, blatt: null, zuschneidbar: false };
  } finally {
    bild?.close();
  }
}
