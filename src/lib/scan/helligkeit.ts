// Bausteine der Blatterkennung auf einem kleinen Helligkeitsbild (Paket „scan“): Umrechnen, Glätten, Schließen von
// Schrift, Schwelle nach Otsu, Öffnen, größte zusammenhängende Flächen, konvexe Hülle. Reine Funktionen.

import type { Punkt } from "./geometrie";

export interface Graubild {
  werte: Uint8Array;
  breite: number;
  hoehe: number;
}

/**
 * RGBA → Helligkeit. Genommen wird der kleinste der drei Farbkanäle: Papier ist fast farblos und in allen hell; helles
 * Holz oder eine beige Tischdecke fällt im Blaukanal ab und hebt sich so besser ab als in der üblichen Graustufe.
 */
export function helligkeit(rgba: Uint8ClampedArray | Uint8Array, breite: number, hoehe: number): Graubild {
  const werte = new Uint8Array(breite * hoehe);
  for (let i = 0, o = 0; i < werte.length; i++, o += 4) werte[i] = Math.min(rgba[o], rgba[o + 1], rgba[o + 2]);
  return { werte, breite, hoehe };
}

/** Wendet `f` (Zeile lesen, Zeile schreiben) auf alle Zeilen und danach auf alle Spalten an. */
function zeilenUndSpalten(b: Graubild, f: (ein: Uint8Array, aus: Uint8Array, n: number) => void): Graubild {
  const { breite, hoehe } = b;
  const werte = new Uint8Array(b.werte.length);
  const ein = new Uint8Array(Math.max(breite, hoehe));
  const aus = new Uint8Array(Math.max(breite, hoehe));
  for (let y = 0; y < hoehe; y++) {
    ein.set(b.werte.subarray(y * breite, (y + 1) * breite));
    f(ein, aus, breite);
    werte.set(aus.subarray(0, breite), y * breite);
  }
  for (let x = 0; x < breite; x++) {
    for (let y = 0; y < hoehe; y++) ein[y] = werte[y * breite + x];
    f(ein, aus, hoehe);
    for (let y = 0; y < hoehe; y++) werte[y * breite + x] = aus[y];
  }
  return { werte, breite, hoehe };
}

/** Zweimal gleitendes Mittel über drei Punkte (nahe an einer Gauß-Glättung mit σ ≈ 1,2). */
export function glaette(b: Graubild): Graubild {
  const mittel = (ein: Uint8Array, aus: Uint8Array, n: number) => {
    for (let i = 0; i < n; i++) aus[i] = (ein[Math.max(0, i - 1)] + ein[i] + ein[Math.min(n - 1, i + 1)] + 1) / 3;
  };
  return zeilenUndSpalten(zeilenUndSpalten(b, mittel), mittel);
}

/** Größter (`gross`) bzw. kleinster Wert im Fenster von ± r. Ohne Rückruf je Punkt: Das läuft millionenfach. */
function fenster(b: Graubild, r: number, gross: boolean): Graubild {
  return zeilenUndSpalten(b, (ein, aus, n) => {
    for (let i = 0; i < n; i++) {
      let w = ein[i];
      const bis = Math.min(n - 1, i + r);
      for (let k = Math.max(0, i - r); k <= bis; k++) {
        const v = ein[k];
        if (gross ? v > w : v < w) w = v;
      }
      aus[i] = w;
    }
  });
}

/** Dunkles, das schmaler als 2 r ist (Schrift, Linien), verschwindet; gerade Kanten bleiben, wo sie sind. */
export const schliesse = (b: Graubild, r: number): Graubild => fenster(fenster(b, r, true), r, false);
/** Helles, das schmaler als 2 r ist (Maserung, Stege zwischen Flächen), verschwindet. */
export const oeffne = (b: Graubild, r: number): Graubild => fenster(fenster(b, r, false), r, true);

/** Schwelle nach Otsu unter den Werten `ab` … `bis`; null, wenn es dort nichts zu trennen gibt. */
export function otsu(b: Graubild, ab = 0, bis = 255): number | null {
  const h = new Float64Array(256);
  let n = 0;
  let summe = 0;
  for (const w of b.werte) {
    if (w < ab || w > bis) continue;
    h[w]++;
    n++;
    summe += w;
  }
  let beste = -1;
  let schwelle: number | null = null;
  let n0 = 0;
  let s0 = 0;
  for (let t = ab; t < bis; t++) {
    n0 += h[t];
    s0 += t * h[t];
    const n1 = n - n0;
    if (n0 === 0) continue;
    if (n1 === 0) break;
    const d = s0 / n0 - (summe - s0) / n1;
    const guete = n0 * n1 * d * d;
    if (guete > beste) {
      beste = guete;
      schwelle = t;
    }
  }
  return schwelle;
}

export interface Fleck {
  /** Bildpunkte */
  anzahl: number;
  /** äußerste Punkte je Zeile (genügen für die konvexe Hülle) */
  rand: Punkt[];
  /** Kennzahl in `marken` */
  marke: number;
}

/** Zusammenhängende Flächen (Nachbarn über die Kanten) mit Wert über `schwelle`, größte zuerst; `marken` je Punkt. */
export function flecken(b: Graubild, schwelle: number, mindestens: number): { flecken: Fleck[]; marken: Int32Array } {
  const { werte, breite, hoehe } = b;
  const marken = new Int32Array(werte.length);
  const stapel = new Int32Array(werte.length);
  const liste: Fleck[] = [];
  let marke = 0;
  for (let start = 0; start < werte.length; start++) {
    if (marken[start] !== 0 || werte[start] <= schwelle) continue;
    marke++;
    let hoch = 0;
    let anzahl = 0;
    stapel[hoch++] = start;
    marken[start] = marke;
    const links = new Int32Array(hoehe).fill(breite);
    const rechts = new Int32Array(hoehe).fill(-1);
    const nimm = (i: number) => {
      if (marken[i] === 0 && werte[i] > schwelle) {
        marken[i] = marke;
        stapel[hoch++] = i;
      }
    };
    while (hoch > 0) {
      const i = stapel[--hoch];
      const x = i % breite;
      const y = (i - x) / breite;
      anzahl++;
      if (x < links[y]) links[y] = x;
      if (x > rechts[y]) rechts[y] = x;
      if (x > 0) nimm(i - 1);
      if (x < breite - 1) nimm(i + 1);
      if (y > 0) nimm(i - breite);
      if (y < hoehe - 1) nimm(i + breite);
    }
    if (anzahl < mindestens) continue;
    const rand: Punkt[] = [];
    for (let y = 0; y < hoehe; y++) {
      if (rechts[y] < 0) continue;
      // Ecken der Bildpunkte, damit die Hülle die ganze Fläche umfasst
      rand.push({ x: links[y], y }, { x: links[y], y: y + 1 }, { x: rechts[y] + 1, y }, { x: rechts[y] + 1, y: y + 1 });
    }
    liste.push({ anzahl, rand, marke });
  }
  return { flecken: liste.sort((a, c) => c.anzahl - a.anzahl), marken };
}

/** Konvexe Hülle (Andrew), im Bild im Uhrzeigersinn. */
export function huelle(punkte: readonly Punkt[]): Punkt[] {
  const p = [...punkte].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const halb = (liste: readonly Punkt[]) => {
    const aus: Punkt[] = [];
    for (const q of liste) {
      while (aus.length >= 2) {
        const a = aus[aus.length - 2];
        const b = aus[aus.length - 1];
        if ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 0) break;
        aus.pop();
      }
      aus.push(q);
    }
    aus.pop();
    return aus;
  };
  return [...halb(p), ...halb(p.reverse())];
}
