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

/** Nach dem wievielten Versuch ist Schluss? */
export function weitererVersuch(versuche: number): boolean {
  return versuche < MAX_VERSUCHE;
}
