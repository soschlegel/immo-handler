// Höchstzahl der Spalten für `spalten-*` (globals.css), wenn die Karten sehr verschieden hoch sind (Paket „breitbild2“).
// Der Browser füllt Spalte für Spalte bis zur kleinsten möglichen Höhe; die bestimmt oft eine einzige lange Karte, und die
// letzte Spalte bleibt fast leer. Diese Funktion rechnet das mit geschätzten Höhen nach und nimmt die größte Spaltenzahl,
// bei der jede Spalte gut gefüllt ist, sonst die ausgewogenste (mindestens zwei). Ergebnis als `style={{ "--anzahl": n }}` am Element.

/** Füllung der kürzesten Spalte, ab der die Aufteilung als ausgewogen gilt (Anteil an der höchsten). */
const FUELLUNG = 0.6;

/** Höhen der Spalten, wie `column-fill: balance` sie füllt: der Reihe nach bis zur kleinsten Höhe, bei der alles passt. */
export function fuelleSpalten(hoehen: readonly number[], spalten: number): number[] {
  const packe = (grenze: number) => {
    const s: number[] = [];
    for (const h of hoehen) {
      const letzte = s.length - 1;
      if (letzte >= 0 && s[letzte] + h <= grenze) s[letzte] += h;
      else s.push(h);
    }
    return s;
  };
  // Als Grenze kommt nur die Summe aufeinanderfolgender Karten in Frage.
  const grenzen = new Set<number>();
  for (let a = 0; a < hoehen.length; a++) {
    let summe = 0;
    for (let b = a; b < hoehen.length; b++) grenzen.add((summe += hoehen[b]));
  }
  for (const g of [...grenzen].sort((x, y) => x - y)) {
    if (g < Math.max(...hoehen)) continue;
    const s = packe(g);
    if (s.length <= spalten) return s;
  }
  return [];
}

export function ausgewogeneSpalten(hoehen: readonly number[], hoechstens = 6): number {
  let beste = { n: Math.min(2, Math.max(1, hoehen.length)), anteil: 0 };
  for (let n = Math.min(hoechstens, hoehen.length); n > 1; n--) {
    const s = fuelleSpalten(hoehen, n);
    if (s.length !== n) continue;
    const anteil = Math.min(...s) / Math.max(...s);
    if (anteil >= FUELLUNG) return n;
    if (anteil > beste.anteil) beste = { n, anteil };
  }
  return beste.n;
}
