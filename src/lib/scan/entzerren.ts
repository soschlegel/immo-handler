// Perspektivische Entzerrung (Paket „scan“): vier Ecken eines Blatts → Rechteck. Reine Funktionen auf Bildpunkten
// (RGBA), gerechnet wird im Browser (src/components/dokumente/foto-zuschneiden.ts).
//
// - Homographie (3 × 3) in geschlossener Form: Einheitsquadrat → Viereck (Heckbert 1989). Für jeden Zielpunkt wird so
//   die Stelle im Foto berechnet und dort bilinear abgetastet; Löcher können nicht entstehen.
// - Zielgröße: Mittel der gegenüberliegenden Kanten, nie größer als im Foto, längste Kante höchstens `maxKante`. Bei
//   einem stark gekippten Foto ist die Kante in Kipprichtung verkürzt; das Seitenverhältnis weicht dann etwas ab.
// - Zeilenweise (`von` bis `bis`), damit der Aufrufer in Häppchen rechnen kann und die Oberfläche bedienbar bleibt.

import { abstand, flaeche, istKonvex, type Punkt, type Viereck } from "./geometrie";

/** Zeilenweise: [a b c; d e f; g h 1] */
export type Matrix = readonly [number, number, number, number, number, number, number, number, number];

/** Einheitsquadrat (0,0)(1,0)(1,1)(0,1) → Viereck; null, wenn das Viereck entartet ist. */
export function quadratZuViereck(v: Viereck): Matrix | null {
  if (!v.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) || !istKonvex(v) || flaeche(v) <= 0) return null;
  const [p0, p1, p2, p3] = v;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const n = dx1 * dy2 - dx2 * dy1;
  if (n === 0) return null;
  const g = (sx * dy2 - dx2 * sy) / n;
  const h = (dx1 * sy - sx * dy1) / n;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h, 1];
}

/** Umkehrung (Adjunkte; der gemeinsame Faktor ist bei Homographien gleichgültig); null, wenn nicht umkehrbar. */
export function umkehren(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!Number.isFinite(det) || det === 0) return null;
  return [
    (e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det,
    (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det,
    (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det,
  ];
}

export function wende(m: Matrix, p: Punkt): Punkt {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
}

export interface Groesse {
  breite: number;
  hoehe: number;
}

/** Größe des entzerrten Bilds aus den Kantenlängen (Ecken in Pixeln des Fotos). */
export function zielGroesse(px: Viereck, maxKante: number): Groesse {
  const b = (abstand(px[0], px[1]) + abstand(px[3], px[2])) / 2;
  const h = (abstand(px[0], px[3]) + abstand(px[1], px[2])) / 2;
  const f = Math.min(1, maxKante / Math.max(b, h));
  return { breite: Math.max(1, Math.round(b * f)), hoehe: Math.max(1, Math.round(h * f)) };
}

export interface Bildpunkte {
  daten: Uint8ClampedArray;
  breite: number;
  hoehe: number;
}

export const leeresBild = (g: Groesse): Bildpunkte => ({ daten: new Uint8ClampedArray(g.breite * g.hoehe * 4), breite: g.breite, hoehe: g.hoehe });

/** Rechnet die Zeilen `von` (einschließlich) bis `bis` (ausschließlich) von `ziel`; `m` aus `quadratZuViereck`. */
export function entzerreZeilen(quelle: Bildpunkte, m: Matrix, ziel: Bildpunkte, von = 0, bis = ziel.hoehe): void {
  const { daten: q, breite: qb, hoehe: qh } = quelle;
  const { daten: z, breite: zb, hoehe: zh } = ziel;
  const maxX = qb - 1;
  const maxY = qh - 1;
  for (let y = von; y < bis; y++) {
    const v = (y + 0.5) / zh;
    let i = y * zb * 4;
    for (let x = 0; x < zb; x++, i += 4) {
      const u = (x + 0.5) / zb;
      const w = m[6] * u + m[7] * v + m[8];
      // Bildpunkte haben ihre Mitte bei + 0,5; außerhalb gilt der Rand.
      const sx = Math.min(maxX, Math.max(0, (m[0] * u + m[1] * v + m[2]) / w - 0.5));
      const sy = Math.min(maxY, Math.max(0, (m[3] * u + m[4] * v + m[5]) / w - 0.5));
      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const o = (y0 * qb + x0) * 4;
      const rechts = x0 < maxX ? 4 : 0;
      const unten = y0 < maxY ? qb * 4 : 0;
      const g00 = (1 - fx) * (1 - fy);
      const g10 = fx * (1 - fy);
      const g01 = (1 - fx) * fy;
      const g11 = fx * fy;
      for (let k = 0; k < 3; k++) {
        z[i + k] = q[o + k] * g00 + q[o + rechts + k] * g10 + q[o + unten + k] * g01 + q[o + rechts + unten + k] * g11;
      }
      z[i + 3] = 255;
    }
  }
}
