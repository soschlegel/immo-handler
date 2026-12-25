// Blatt aus einem Foto schneiden und entzerren (Paket „scan“), im Browser vor dem Hochladen. Die Rechnung selbst steht
// als reine Funktionen in src/lib/scan/; hier nur Lesen, Zeichnen und Kodieren.
//
// Warum im Browser: Der Anwender sieht das Ergebnis, bevor etwas gespeichert ist, das Original verlässt das Gerät nicht
// zusätzlich, und der Server bekommt ein gewöhnliches Foto, das er wie jedes andere prüft. sharp kann auf dem Server nur
// `affine`, keine Perspektive.
//
// Speicher und Zeit: Vom Foto wird nur der Ausschnitt um das Blatt gelesen und so weit verkleinert, wie das Ergebnis
// (längste Kante FOTO_KANTE) es braucht, höchstens MAX_PUNKTE. Gerechnet wird in Häppchen von HAEPPCHEN_MS auf dem
// Haupt-Thread mit Pausen dazwischen; ein Web Worker brächte bei dieser Größe wenig und hinge an der Seiten-Richtlinie
// (`worker-src 'self'` erlaubt keine blob:-Worker).

import { FOTO_KANTE } from "@/lib/fotos-dokument";
import { entzerreZeilen, leeresBild, quadratZuViereck, zielGroesse, type Bildpunkte } from "@/lib/scan/entzerren";
import { ERKENNUNG_KANTE, erkenneBlatt } from "@/lib/scan/erkennung";
import { abbilden, inPixel, type Viereck } from "@/lib/scan/geometrie";
import { helligkeit } from "@/lib/scan/helligkeit";
import { helleZeilenAuf, papierRaster } from "@/lib/scan/papier";
import type { Zuschnitt } from "@/lib/scan/wahl";
import { alsJpeg, jpegName, KACHEL_KANTE, QUALITAET } from "./foto-verkleinern";

/** Quellausschnitt etwas feiner als das Ergebnis, damit die Abtastung nicht zusätzlich weichzeichnet. */
const FEINER = 1.25;
/** 12 Megapixel sind 48 MB im Speicher; darunter bleiben auch die Canvas-Grenzen älterer iPhones (16 MP). */
const MAX_PUNKTE = 12_000_000;
const HAEPPCHEN_MS = 12;

/** Zeichnet einen Ausschnitt auf ein neues Canvas (weißer Grund für durchsichtige Stellen). */
function zeichne(bild: CanvasImageSource, x: number, y: number, b: number, h: number, massstab: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(b * massstab));
  c.height = Math.max(1, Math.round(h * massstab));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bild, x, y, b, h, 0, 0, c.width, c.height);
  return { c, ctx };
}

/** Gibt den Speicher sofort frei (Safari wartet sonst auf die Aufräumung). */
function gibFrei(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}

/** Ecken des Blatts auf einem geöffneten Foto; null, wenn nichts Sicheres gefunden ist. */
export function erkenneImBild(bild: ImageBitmap): Viereck | null {
  const g = zeichne(bild, 0, 0, bild.width, bild.height, Math.min(1, ERKENNUNG_KANTE / Math.max(bild.width, bild.height)));
  if (!g) return null;
  const { data, width, height } = g.ctx.getImageData(0, 0, g.c.width, g.c.height);
  gibFrei(g.c);
  return erkenneBlatt(helligkeit(data, width, height)).ecken;
}

/** Zeilen in Häppchen: nach HAEPPCHEN_MS bekommt der Browser Luft für Eingaben und Anzeige. */
async function inHaeppchen(hoehe: number, f: (von: number, bis: number) => void): Promise<void> {
  const JE = 16;
  let start = performance.now();
  for (let y = 0; y < hoehe; y += JE) {
    f(y, Math.min(hoehe, y + JE));
    if (performance.now() - start < HAEPPCHEN_MS) continue;
    await new Promise((weiter) => setTimeout(weiter, 0));
    start = performance.now();
  }
}

/** Kleine Vorschau des Ergebnisses aus einem schon gelesenen Bild, am Stück gerechnet. */
export function vorschau(quelle: Bildpunkte, w: Zuschnitt, kante: number): Bildpunkte | null {
  const px = inPixel(w.ecken, quelle.breite, quelle.hoehe);
  const m = quadratZuViereck(px);
  if (!m) return null;
  const ziel = leeresBild(zielGroesse(px, kante));
  entzerreZeilen(quelle, m, ziel);
  if (w.papier) helleZeilenAuf(ziel, papierRaster(ziel));
  return ziel;
}

export interface Zugeschnitten {
  datei: File;
  kachel: Blob | null;
}

/** Schneidet das Blatt aus dem Original; null, wenn der Browser es nicht kann (dann bleibt das Original). */
export async function schneideZu(original: File, w: Zuschnitt): Promise<Zugeschnitten | null> {
  let bild: ImageBitmap | null = null;
  try {
    bild = await createImageBitmap(original, { imageOrientation: "from-image" });
    const px = inPixel(w.ecken, bild.width, bild.height);
    const ziel = zielGroesse(px, FOTO_KANTE);
    const voll = zielGroesse(px, Infinity);
    const x0 = Math.max(0, Math.floor(Math.min(...px.map((p) => p.x))) - 2);
    const y0 = Math.max(0, Math.floor(Math.min(...px.map((p) => p.y))) - 2);
    const b = Math.min(bild.width, Math.ceil(Math.max(...px.map((p) => p.x))) + 2) - x0;
    const h = Math.min(bild.height, Math.ceil(Math.max(...px.map((p) => p.y))) + 2) - y0;
    const massstab = Math.min(1, (FEINER * ziel.breite) / voll.breite, Math.sqrt(MAX_PUNKTE / (b * h)));
    const aus = zeichne(bild, x0, y0, b, h, massstab);
    bild.close();
    bild = null;
    if (!aus) return null;
    const sx = aus.c.width / b;
    const sy = aus.c.height / h;
    const m = quadratZuViereck(abbilden(px, (p) => ({ x: (p.x - x0) * sx, y: (p.y - y0) * sy })));
    if (!m) return null;
    const gelesen = aus.ctx.getImageData(0, 0, aus.c.width, aus.c.height);
    gibFrei(aus.c);
    const quelle: Bildpunkte = { daten: gelesen.data, breite: gelesen.width, hoehe: gelesen.height };

    const c = document.createElement("canvas");
    c.width = ziel.breite;
    c.height = ziel.hoehe;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const fertig = ctx.createImageData(ziel.breite, ziel.hoehe);
    const punkte: Bildpunkte = { daten: fertig.data, ...ziel };
    await inHaeppchen(ziel.hoehe, (von, bis) => entzerreZeilen(quelle, m, punkte, von, bis));
    if (w.papier) {
      const raster = papierRaster(punkte);
      await inHaeppchen(ziel.hoehe, (von, bis) => helleZeilenAuf(punkte, raster, von, bis));
    }
    ctx.putImageData(fertig, 0, 0);
    const jpeg = await alsJpeg(c, FOTO_KANTE, QUALITAET);
    const kachel = await alsJpeg(c, KACHEL_KANTE, 0.8);
    gibFrei(c);
    if (!jpeg || jpeg.type !== "image/jpeg") return null;
    return { datei: new File([jpeg], jpegName(original.name), { type: "image/jpeg", lastModified: original.lastModified }), kachel };
  } catch {
    return null;
  } finally {
    bild?.close();
  }
}

/** Foto für den Zuschneide-Dialog: aufrecht, längste Kante `kante`; null, wenn es sich nicht lesen lässt. */
export async function ladeAnsicht(original: File, kante: number): Promise<{ canvas: HTMLCanvasElement; punkte: Bildpunkte } | null> {
  let bild: ImageBitmap | null = null;
  try {
    bild = await createImageBitmap(original, { imageOrientation: "from-image" });
    const g = zeichne(bild, 0, 0, bild.width, bild.height, Math.min(1, kante / Math.max(bild.width, bild.height)));
    if (!g) return null;
    const d = g.ctx.getImageData(0, 0, g.c.width, g.c.height);
    return { canvas: g.c, punkte: { daten: d.data, breite: d.width, hoehe: d.height } };
  } catch {
    return null;
  } finally {
    bild?.close();
  }
}
