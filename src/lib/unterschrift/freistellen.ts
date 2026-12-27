// Unterschrift vom Papier lösen (Paket „unterschrift“): helle, nahezu weiße Flächen durchsichtig machen und den Rand beschneiden. Reine
// Funktion auf RGBA-Punkten; Lesen und Schreiben des Bilds in src/server/unterschrift/bild.ts.
//
// Rechnung: Das Bild wird in Kacheln geteilt, weil Fotos selten gleichmäßig hell sind. Die Helligkeit des Papiers je Kachel ist der Wert,
// den drei Viertel ihrer Punkte nicht überschreiten (eine Unterschrift bedeckt nur wenig), mindestens 70 % der Helligkeit des ganzen Bilds
// (eine Kachel voll Tinte ist kein Papier); zwischen den Kacheln wird gemittelt. Punkte ab 86 % davon gelten als Papier (durchsichtig), bis
// 60 % als Tinte (deckend), dazwischen nimmt die Deckung gleichmäßig ab – so bleiben die Ränder der Striche weich. Ein dunkler
// Hintergrund lässt sich so nicht lösen (`dunkel`).

export interface RgbaBild {
  daten: Uint8ClampedArray | Uint8Array;
  breite: number;
  hoehe: number;
}

export type Freigestellt = { ok: true; bild: RgbaBild } | { ok: false; grund: "dunkel" | "leer" };

const PAPIER_AB = 0.86;
const TINTE_BIS = 0.6;
/** dunkler ist kein Papier */
const PAPIER_MIN = 110;
/** ab dieser Deckung zählt ein Punkt beim Beschneiden */
const SICHTBAR = 48;
/** so viele sichtbare Punkte braucht eine Zeile bzw. Spalte am Rand (einzelne Staubkörner zählen nicht) */
const MINDESTENS = 2;

/** Helligkeit eines Punkts auf weißem Grund, 0–255. */
function helligkeit(d: Uint8ClampedArray | Uint8Array, i: number): number {
  const a = d[i + 3] / 255;
  return (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) * a + 255 * (1 - a);
}

/** Helligkeit des Papiers in einem Ausschnitt (oberes Viertel der Punkte). */
function papierIn(hell: Uint8Array, breite: number, x0: number, y0: number, x1: number, y1: number): number {
  const haeufigkeit = new Uint32Array(256);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) haeufigkeit[hell[y * breite + x]]++;
  const grenze = (x1 - x0) * (y1 - y0) * 0.75;
  let summe = 0;
  for (let h = 0; h < 256; h++) {
    summe += haeufigkeit[h];
    if (summe >= grenze) return h;
  }
  return 255;
}

/** Helligkeit des Papiers an jeder Stelle, aus Kacheln gemittelt. */
function papierVerlauf(hell: Uint8Array, breite: number, hoehe: number, gesamt: number): (x: number, y: number) => number {
  const seite = Math.max(32, Math.ceil(Math.max(breite, hoehe) / 12));
  const [nx, ny] = [Math.ceil(breite / seite), Math.ceil(hoehe / seite)];
  const kacheln = Array.from({ length: ny }, (_, j) =>
    Array.from({ length: nx }, (_, i) => Math.max(gesamt * 0.7, papierIn(hell, breite, i * seite, j * seite, Math.min(breite, (i + 1) * seite), Math.min(hoehe, (j + 1) * seite)))),
  );
  const lage = (p: number, n: number) => {
    const t = Math.min(n - 1, Math.max(0, p / seite - 0.5));
    const unten = Math.floor(t);
    return [unten, Math.min(n - 1, unten + 1), t - unten] as const;
  };
  return (x, y) => {
    const [i0, i1, fx] = lage(x, nx);
    const [j0, j1, fy] = lage(y, ny);
    return (kacheln[j0][i0] * (1 - fx) + kacheln[j0][i1] * fx) * (1 - fy) + (kacheln[j1][i0] * (1 - fx) + kacheln[j1][i1] * fx) * fy;
  };
}

/** Erster und letzter Index, dessen Zahl reicht; null, wenn keiner reicht. */
function spanne(zahlen: Uint32Array): [number, number] | null {
  const von = zahlen.findIndex((n) => n >= MINDESTENS);
  if (von < 0) return null;
  let bis = zahlen.length - 1;
  while (zahlen[bis] < MINDESTENS) bis--;
  return [von, bis];
}

/** Beschneidet auf die sichtbaren Punkte mit etwas Rand; null, wenn nichts zu sehen ist. */
function beschneide(b: RgbaBild): RgbaBild | null {
  const zeilen = new Uint32Array(b.hoehe);
  const spalten = new Uint32Array(b.breite);
  for (let y = 0; y < b.hoehe; y++) {
    for (let x = 0; x < b.breite; x++) {
      if (b.daten[(y * b.breite + x) * 4 + 3] < SICHTBAR) continue;
      zeilen[y]++;
      spalten[x]++;
    }
  }
  const [h, w] = [spanne(zeilen), spanne(spalten)];
  if (!h || !w) return null;
  const rand = 4;
  const [x0, x1] = [Math.max(0, w[0] - rand), Math.min(b.breite - 1, w[1] + rand)];
  const [y0, y1] = [Math.max(0, h[0] - rand), Math.min(b.hoehe - 1, h[1] + rand)];
  const breite = x1 - x0 + 1;
  const hoehe = y1 - y0 + 1;
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) {
    const start = ((y + y0) * b.breite + x0) * 4;
    daten.set(b.daten.subarray(start, start + breite * 4), y * breite * 4);
  }
  return { daten, breite, hoehe };
}

export function stelleFrei(b: RgbaBild): Freigestellt {
  const hell = new Uint8Array(b.breite * b.hoehe);
  for (let i = 0; i < hell.length; i++) hell[i] = Math.round(helligkeit(b.daten, i * 4));
  const gesamt = papierIn(hell, b.breite, 0, 0, b.breite, b.hoehe);
  if (gesamt < PAPIER_MIN) return { ok: false, grund: "dunkel" };
  const papierBei = papierVerlauf(hell, b.breite, b.hoehe, gesamt);
  const daten = new Uint8ClampedArray(b.daten);
  for (let i = 0; i < hell.length; i++) {
    const papier = papierBei(i % b.breite, Math.floor(i / b.breite));
    const deckung = Math.min(1, Math.max(0, (papier * PAPIER_AB - hell[i]) / (papier * (PAPIER_AB - TINTE_BIS))));
    daten[i * 4 + 3] = Math.round(b.daten[i * 4 + 3] * deckung);
    // Unter durchsichtigen Punkten bleibt nichts vom Papier zurück.
    if (daten[i * 4 + 3] === 0) daten.fill(0, i * 4, i * 4 + 3);
  }
  const bild = beschneide({ ...b, daten });
  return bild ? { ok: true, bild } : { ok: false, grund: "leer" };
}
