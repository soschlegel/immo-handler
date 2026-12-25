// Erzeugte Testfotos für das Zuschneiden (nur Tests, Browser-Durchlauf und Bilder): ein Blatt mit Schriftzeilen, Balken
// und Stempel, perspektivisch auf einen Untergrund gelegt, mit Beleuchtungsverlauf, Schatten und Rauschen. Alles
// gerechnet und wiederholbar (fester Zufall), keine echten Dokumente.

import { quadratZuViereck, umkehren, wende, type Bildpunkte, type Matrix } from "./entzerren";
import type { Viereck } from "./geometrie";

export type Untergrund = "dunkel" | "holz" | "hell" | "beige" | "bunt" | "fliesen";
type Farbe = readonly [number, number, number];

export interface TestBlatt {
  /** Ecken relativ zum Bild; dürfen außerhalb liegen (abgeschnitten) */
  ecken: Viereck;
  papier?: Farbe;
  /** ohne Schrift */
  leer?: boolean;
  /** dunkler Balken quer über das ganze Blatt (Briefkopf), Anteil der Höhe von/bis */
  balken?: readonly [number, number];
  /** gewölbtes Papier: Ober- und Unterkante biegen sich um diesen Anteil der Höhe nach unten */
  woelbung?: number;
}

export interface TestFoto {
  breite: number;
  hoehe: number;
  untergrund: Untergrund;
  blaetter: TestBlatt[];
  /** runde Gegenstände obenauf (Finger, Tasse): Mitte relativ, Radius relativ zur Breite */
  gegenstaende?: { x: number; y: number; r: number; farbe: Farbe }[];
  /** Schatten: Gerade a·x + b·y > c (relativ) wird auf `staerke` der Helligkeit abgedunkelt, weicher Rand */
  schatten?: { a: number; b: number; c: number; staerke: number };
  /** Helligkeit am dunkelsten Rand (1 = gleichmäßig) */
  licht?: number;
  rauschen?: number;
  saat?: number;
}

export function zufall(saat: number): () => number {
  let z = saat >>> 0 || 1;
  return () => {
    z = (z + 0x6d2b79f5) >>> 0;
    let t = z;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function grund(art: Untergrund, x: number, y: number, breite: number): Farbe {
  const s = 1000 / breite;
  const X = x * s;
  const Y = y * s;
  if (art === "hell") return [222, 221, 218];
  if (art === "beige") return [214, 190, 150];
  if (art === "bunt") {
    const f = Math.sin(X / 38) * Math.cos(Y / 31);
    return f > 0.35 ? [150, 60, 50] : f < -0.35 ? [40, 90, 120] : [90, 100, 70];
  }
  if (art === "fliesen") return X % 160 < 6 || Y % 160 < 6 ? [120, 118, 115] : [70, 74, 80];
  if (art === "holz") {
    const m = Math.sin(Y / 7 + 3 * Math.sin(X / 170)) * 0.5 + Math.sin(Y / 2.6 + X / 90) * 0.3 + Math.sin(Y / 23) * 0.4;
    const fuge = Y % 230 < 5 ? 0.45 : 1;
    return [(112 + 32 * m) * fuge, (76 + 26 * m) * fuge, (48 + 20 * m) * fuge];
  }
  return [58, 56, 60];
}

/** Farbe des Blatts an der Stelle u, v (0–1) */
function blattFarbe(b: TestBlatt, u: number, v: number, verhaeltnis: number): Farbe {
  const papier = b.papier ?? [238, 236, 230];
  if (b.balken && v > b.balken[0] && v < b.balken[1]) return [30, 45, 80];
  if (b.leer) return papier;
  const y = v * verhaeltnis; // in Blattbreiten
  // Kopf: Logo rechts oben, darunter Zeilen mit Lücken, Stempel unten rechts
  if (u > 0.68 && u < 0.88 && y > 0.07 && y < 0.15) return [40, 90, 150];
  const st = Math.hypot(u - 0.72, y - (verhaeltnis - 0.25));
  if (st > 0.075 && st < 0.09) return [180, 40, 50];
  const zeile = Math.floor(y / 0.032);
  const inZeile = (y / 0.032) % 1;
  if (u > 0.1 && u < 0.9 && y > 0.28 && y < verhaeltnis - 0.4 && inZeile > 0.25 && inZeile < 0.7) {
    const wort = Math.floor(u * 60);
    const h = Math.imul((wort + 1) * 73856093, zeile * 19349663 + 7) >>> 0;
    if (h % 7 > 1 && (zeile % 9 !== 8 || u < 0.5)) return [45, 45, 50];
  }
  return papier;
}

export function erzeugeFoto(t: TestFoto): Bildpunkte {
  const { breite, hoehe } = t;
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  const r = zufall(t.saat ?? 7);
  const blaetter = t.blaetter.map((b) => {
    const px = b.ecken.map((p) => ({ x: p.x * breite, y: p.y * hoehe }));
    const m = umkehren(quadratZuViereck([px[0], px[1], px[2], px[3]]) as Matrix) as Matrix;
    const kb = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y);
    const kh = Math.hypot(px[3].x - px[0].x, px[3].y - px[0].y);
    return { b, m, v: kh / kb };
  });
  const rauschen = t.rauschen ?? 6;
  const licht = t.licht ?? 0.85;
  const farbeAn = (x: number, y: number): Farbe => {
    for (const g of t.gegenstaende ?? []) if (Math.hypot(x - g.x * breite, y - g.y * hoehe) < g.r * breite) return g.farbe;
    for (let i = blaetter.length - 1; i >= 0; i--) {
      const { b, m, v } = blaetter[i];
      const q = wende(m, { x, y });
      const p = { x: q.x, y: q.y - (b.woelbung ?? 0) * 4 * q.x * (1 - q.x) };
      if (p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) return blattFarbe(b, p.x, p.y, v);
    }
    return grund(t.untergrund, x, y, breite);
  };
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const f = [0, 0, 0];
      for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const c = farbeAn(x + dx, y + dy);
        for (let k = 0; k < 3; k++) f[k] += c[k] / 4;
      }
      let hell = 1 - (1 - licht) * (x / breite) * 0.6 - (1 - licht) * (y / hoehe) * 0.4;
      if (t.schatten) {
        const d = t.schatten.a * (x / breite) + t.schatten.b * (y / hoehe) - t.schatten.c;
        hell *= 1 - (1 - t.schatten.staerke) * Math.min(1, Math.max(0, d / 0.03 + 0.5));
      }
      const n = (r() + r() - 1) * rauschen;
      const o = (y * breite + x) * 4;
      for (let k = 0; k < 3; k++) daten[o + k] = f[k] * hell + n;
      daten[o + 3] = 255;
    }
  }
  return { daten, breite, hoehe };
}
