// Vierecke für das Zuschneiden von Blättern (Paket „scan“): reine Funktionen ohne Browser und Server.
//
// Ein Viereck sind vier Ecken in der Reihenfolge oben links, oben rechts, unten rechts, unten links DES ERGEBNISSES.
// Gespeichert wird relativ zum aufrecht (nach EXIF) gedrehten Foto: x und y von 0 bis 1. Eine Drehung des Ergebnisses um
// 90° steckt in der Reihenfolge: dieselben vier Punkte, nur eine Stelle weiter (`dreheReihenfolge`).

export interface Punkt {
  x: number;
  y: number;
}
export type Viereck = readonly [Punkt, Punkt, Punkt, Punkt];
/** Vierteldrehungen im Uhrzeigersinn */
export type Drehung = 0 | 1 | 2 | 3;

export const ECKEN_NAMEN = ["oben links", "oben rechts", "unten rechts", "unten links"] as const;
export const GANZES_BILD: Viereck = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.y - b.y);

export function abbilden(v: Viereck, f: (p: Punkt, i: number) => Punkt): Viereck {
  return [f(v[0], 0), f(v[1], 1), f(v[2], 2), f(v[3], 3)];
}

/** relative Ecken → Pixel */
export const inPixel = (v: Viereck, breite: number, hoehe: number): Viereck => abbilden(v, (p) => ({ x: p.x * breite, y: p.y * hoehe }));

/** Fläche mit Vorzeichen (Gaußsche Formel); positiv, wenn die Punkte im Bild (y nach unten) im Uhrzeigersinn liegen. */
export function flaeche(punkte: readonly Punkt[]): number {
  let s = 0;
  for (const [i, a] of punkte.entries()) {
    const b = punkte[(i + 1) % punkte.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Innenwinkel je Ecke in Grad (nur für konvexe Vierecke aussagekräftig). */
export function winkel(v: Viereck): number[] {
  return v.map((p, i) => {
    const a = v[(i + 3) % 4];
    const b = v[(i + 1) % 4];
    const w = Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(b.y - p.y, b.x - p.x);
    return Math.abs((((w * 180) / Math.PI + 540) % 360) - 180);
  });
}

/** Alle Ecken nach außen, im Uhrzeigersinn, keine drei auf einer Linie. */
export function istKonvex(v: Viereck): boolean {
  return v.every((p, i) => {
    const b = v[(i + 1) % 4];
    const c = v[(i + 2) % 4];
    return (b.x - p.x) * (c.y - b.y) - (b.y - p.y) * (c.x - b.x) > 1e-9;
  });
}

/** Von Hand gesetzte Ecken: großzügige Grenzen, nur Entartetes fällt durch. */
export const MIN_FLAECHE_HAND = 0.01;
export const MIN_WINKEL_HAND = 15;

/** Lässt sich dieses Viereck (relative Koordinaten) sinnvoll entzerren? */
export function istBrauchbar(v: Viereck): boolean {
  if (!v.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) return false;
  if (!istKonvex(v) || flaeche(v) < MIN_FLAECHE_HAND) return false;
  return winkel(v).every((w) => w >= MIN_WINKEL_HAND && w <= 180 - MIN_WINKEL_HAND);
}

/** Lage eines Punkts, nachdem das Bild `d` Vierteldrehungen im Uhrzeigersinn gedreht wurde. */
export function drehePunkt(p: Punkt, d: Drehung): Punkt {
  if (d === 1) return { x: 1 - p.y, y: p.x };
  if (d === 2) return { x: 1 - p.x, y: 1 - p.y };
  if (d === 3) return { x: p.y, y: 1 - p.x };
  return { x: p.x, y: p.y };
}

/** Ergebnis um eine Vierteldrehung weiterdrehen: Was unten links war, liegt danach oben links. */
export const dreheReihenfolge = (v: Viereck): Viereck => [v[3], v[0], v[1], v[2]];

/** Schnittpunkt der Geraden a–b und c–d; null bei (fast) parallelen Geraden. */
export function schnitt(a: Punkt, b: Punkt, c: Punkt, d: Punkt): Punkt | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const n = rx * sy - ry * sx;
  if (Math.abs(n) < 1e-6 * Math.hypot(rx, ry) * Math.hypot(sx, sy) || n === 0) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / n;
  return { x: a.x + t * rx, y: a.y + t * ry };
}

/** Größte Abweichung zweier Vierecke in Prozent der Bilddiagonale (relative Ecken, Bildmaße in Pixeln). */
export function abweichungProzent(a: Viereck, b: Viereck, breite: number, hoehe: number): number {
  const pa = inPixel(a, breite, hoehe);
  const pb = inPixel(b, breite, hoehe);
  return (Math.max(...pa.map((p, i) => abstand(p, pb[i]))) / Math.hypot(breite, hoehe)) * 100;
}
