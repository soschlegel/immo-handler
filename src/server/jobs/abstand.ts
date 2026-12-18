// Wiederholungsregeln der Warteschlange. Reine Funktionen.

/** Höchstzahl der Versuche je Job; danach Status FEHLER. */
export const MAX_VERSUCHE = 5;

/** Wie lange ein abgeholter Job gesperrt bleibt, bevor ein anderer Worker ihn übernehmen darf. */
export const SPERRDAUER_MS = 10 * 60 * 1000;

const BASIS_MS = 30 * 1000;
const HOECHSTENS_MS = 60 * 60 * 1000;

/**
 * Wartezeit vor dem nächsten Versuch, wachsend: nach Versuch 1 → 30 s, 2 → 2 min, 3 → 8 min, 4 → 32 min
 * (höchstens 1 h).
 */
export function wartezeitNachVersuch(versuch: number): number {
  const n = Math.max(1, Math.floor(versuch));
  return Math.min(BASIS_MS * 4 ** (n - 1), HOECHSTENS_MS);
}

/** Höchste Gesamtwartezeit eines zurückgestellten Jobs (ab dem Anlegen); danach FEHLER. */
export const MAX_ZURUECKSTELLEN_MS = 24 * 60 * 60 * 1000;

const ZURUECK_MIN_MS = 30 * 1000;
const ZURUECK_MAX_MS = 30 * 60 * 1000;

/**
 * Wartezeit beim Zurückstellen (Gegenstelle nicht erreichbar), abhängig davon, wie lange der Job schon
 * wartet: halb so lange wie bisher, mindestens 30 s, höchstens 30 min. Null, wenn die 24 h erreicht sind
 * (dann endgültig scheitern).
 */
export function wartezeitZurueckgestellt(bisherMs: number): number | null {
  const bisher = Math.max(0, bisherMs);
  if (bisher >= MAX_ZURUECKSTELLEN_MS) return null;
  const warte = Math.min(Math.max(ZURUECK_MIN_MS, bisher / 2), ZURUECK_MAX_MS);
  return Math.min(warte, Math.max(ZURUECK_MIN_MS, MAX_ZURUECKSTELLEN_MS - bisher));
}

/** Nach dem wievielten Versuch ist Schluss? */
export function weitererVersuch(versuche: number): boolean {
  return versuche < MAX_VERSUCHE;
}
