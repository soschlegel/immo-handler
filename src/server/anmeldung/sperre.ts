// Sperre eines Kontos nach Fehlversuchen bei der Passwort-Anmeldung. Reine Funktionen.

export const MAX_FEHLVERSUCHE = 5;
export const SPERRE_MS = 15 * 60 * 1000;

export function istGesperrt(gesperrtBis: Date | null, jetzt: Date = new Date()): boolean {
  return gesperrtBis !== null && gesperrtBis.getTime() > jetzt.getTime();
}

/**
 * Zustand nach einem Fehlversuch. Mit dem fünften Fehlversuch wird das Konto 15 Minuten gesperrt und der
 * Zähler beginnt danach von vorn.
 */
export function nachFehlversuch(
  fehlversuche: number,
  jetzt: Date = new Date(),
): { fehlversuche: number; gesperrtBis: Date | null; neuGesperrt: boolean } {
  const anzahl = fehlversuche + 1;
  if (anzahl >= MAX_FEHLVERSUCHE) {
    return { fehlversuche: 0, gesperrtBis: new Date(jetzt.getTime() + SPERRE_MS), neuGesperrt: true };
  }
  return { fehlversuche: anzahl, gesperrtBis: null, neuGesperrt: false };
}
