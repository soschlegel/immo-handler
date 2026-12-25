// „Papier aufhellen“ (Paket „scan“): Schatten und Farbstich eines fotografierten Blatts ausgleichen. Kein Schwarz-Weiß:
// Stempel, Unterschriften und farbige Logos behalten ihren Farbton.
//
// 1. Raster aus rund 24 Kacheln an der langen Kante; je Kachel und Farbkanal gilt der Wert, unter dem 90 % der Punkte
//    liegen, als Farbe des Papiers an dieser Stelle (Schrift ist dunkler und in der Minderheit).
// 2. Kacheln, die viel dunkler sind als das Papier insgesamt (Fotos, dunkle Balken), bekommen den Wert des ganzen Blatts,
//    sonst würde ein schwarzer Balken grau.
// 3. Glätten über die Nachbarn, dann je Punkt bilinear: Wert × (ZIEL / Papierfarbe), Faktor zwischen 1 und MAX_FAKTOR.
//    Es wird nie abgedunkelt; ein ohnehin weißes Blatt bleibt praktisch, wie es ist.
//
// Vorgabe aus: Sanfte Verläufe verschwinden sauber, an einer scharfen Schattenkante bleiben aber Höfe, und der Ton von
// farbigem Papier geht verloren. Bei Belegen soll das niemand ungefragt bekommen.

import type { Bildpunkte } from "./entzerren";

const KACHELN = 24;
/** So hell soll Papier werden (etwas unter 255, damit nichts ausfrisst). */
const ZIEL = 246;
export const MAX_FAKTOR = 2.2;
/** Dunkler als dieser Anteil des Papiers insgesamt: kein Papier */
const KEIN_PAPIER = 0.5;

export interface PapierRaster {
  spalten: number;
  zeilen: number;
  /** Faktor je Kachel und Farbkanal */
  faktor: Float32Array;
}

function anteilWert(h: Uint32Array, anzahl: number, anteil: number): number {
  let summe = 0;
  for (let i = 0; i < 256; i++) {
    summe += h[i];
    if (summe >= anzahl * anteil) return i;
  }
  return 255;
}

export function papierRaster(bild: Bildpunkte): PapierRaster {
  const { daten, breite, hoehe } = bild;
  const kante = Math.max(1, Math.max(breite, hoehe) / KACHELN);
  const spalten = Math.max(1, Math.round(breite / kante));
  const zeilen = Math.max(1, Math.round(hoehe / kante));
  const roh = new Float32Array(spalten * zeilen * 3);
  const h = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  // Jeder zweite Punkt genügt für die Verteilung.
  const schritt = Math.min(breite, hoehe) > 400 ? 2 : 1;
  for (let r = 0; r < zeilen; r++) {
    for (let s = 0; s < spalten; s++) {
      h.forEach((x) => x.fill(0));
      let n = 0;
      for (let y = Math.floor((r * hoehe) / zeilen); y < Math.floor(((r + 1) * hoehe) / zeilen); y += schritt) {
        for (let x = Math.floor((s * breite) / spalten); x < Math.floor(((s + 1) * breite) / spalten); x += schritt) {
          const i = (y * breite + x) * 4;
          h[0][daten[i]]++;
          h[1][daten[i + 1]]++;
          h[2][daten[i + 2]]++;
          n++;
        }
      }
      for (let k = 0; k < 3; k++) roh[(r * spalten + s) * 3 + k] = n > 0 ? anteilWert(h[k], n, 0.9) : 255;
    }
  }
  // Papier insgesamt: Median der Kacheln je Kanal
  const gesamt = [0, 1, 2].map((k) => {
    const w = Array.from({ length: spalten * zeilen }, (_, i) => roh[i * 3 + k]).sort((a, b) => a - b);
    return w[w.length >> 1];
  });
  const hell = gesamt[0] + gesamt[1] + gesamt[2];
  for (let i = 0; i < spalten * zeilen; i++) {
    if (roh[i * 3] + roh[i * 3 + 1] + roh[i * 3 + 2] < hell * KEIN_PAPIER) for (let k = 0; k < 3; k++) roh[i * 3 + k] = gesamt[k];
  }
  const faktor = new Float32Array(roh.length);
  for (let r = 0; r < zeilen; r++) {
    for (let s = 0; s < spalten; s++) {
      for (let k = 0; k < 3; k++) {
        let summe = 0;
        let n = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let ds = -1; ds <= 1; ds++) {
            const rr = r + dr;
            const ss = s + ds;
            if (rr < 0 || ss < 0 || rr >= zeilen || ss >= spalten) continue;
            summe += roh[(rr * spalten + ss) * 3 + k];
            n++;
          }
        }
        faktor[(r * spalten + s) * 3 + k] = Math.max(1, ZIEL / Math.max(1, summe / n));
      }
      // Grenze für alle Kanäle gemeinsam, sonst bekäme ein tiefer Schatten einen Farbstich.
      const o = (r * spalten + s) * 3;
      const zuViel = Math.max(faktor[o], faktor[o + 1], faktor[o + 2]) / MAX_FAKTOR;
      if (zuViel > 1) for (let k = 0; k < 3; k++) faktor[o + k] = Math.max(1, faktor[o + k] / zuViel);
    }
  }
  return { spalten, zeilen, faktor };
}

/** Hellt die Zeilen `von` bis `bis` an Ort und Stelle auf. */
export function helleZeilenAuf(bild: Bildpunkte, raster: PapierRaster, von = 0, bis = bild.hoehe): void {
  const { daten, breite, hoehe } = bild;
  const { spalten, zeilen, faktor } = raster;
  for (let y = von; y < bis; y++) {
    const ry = Math.min(zeilen - 1, Math.max(0, ((y + 0.5) * zeilen) / hoehe - 0.5));
    const r0 = ry | 0;
    const fy = ry - r0;
    const o0 = r0 * spalten * 3;
    const o1 = Math.min(zeilen - 1, r0 + 1) * spalten * 3;
    for (let x = 0; x < breite; x++) {
      const rx = Math.min(spalten - 1, Math.max(0, ((x + 0.5) * spalten) / breite - 0.5));
      const s0 = rx | 0;
      const fx = rx - s0;
      const a = s0 * 3;
      const b = Math.min(spalten - 1, s0 + 1) * 3;
      const i = (y * breite + x) * 4;
      for (let k = 0; k < 3; k++) {
        const oben = faktor[o0 + a + k] * (1 - fx) + faktor[o0 + b + k] * fx;
        const unten = faktor[o1 + a + k] * (1 - fx) + faktor[o1 + b + k] * fx;
        daten[i + k] = daten[i + k] * (oben * (1 - fy) + unten * fy);
      }
    }
  }
}
