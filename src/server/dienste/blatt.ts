// Seitenabruf für Listen von REST und MCP (Paket „pflege3“): Ein Dienst, dem ein Blatt übergeben wird, zählt alle
// Treffer mit derselben Bedingung (Sicht, Bestand, Filter) und lädt nur die Seite. Ohne Blatt liefert er wie bisher
// alles (Seiten der Web-Oberfläche). Die Reihenfolge endet mit der Id, damit zwischen Seiten nichts verloren geht.

export interface Blatt {
  offset: number;
  anzahl: number;
  /** vom Dienst gesetzt: Zahl aller Treffer */
  gesamt?: number;
}

/** skip/take für findMany; ohne Blatt nichts. */
export function blattAbfrage(blatt: Blatt | undefined): { skip?: number; take?: number } {
  return blatt ? { skip: blatt.offset, take: blatt.anzahl } : {};
}

/** Zählt (nur mit Blatt) und setzt `gesamt`. */
export async function zaehleFuerBlatt(blatt: Blatt | undefined, zaehle: () => Promise<number>): Promise<void> {
  if (blatt) blatt.gesamt = await zaehle();
}

/**
 * Lage einer Seite bei Listen mit Seitennummer (Buchungen, Aufgaben, Verträge): mit `offset` ab diesem Eintrag
 * (Seite rechnerisch), sonst die Seite (auf 1 bis `seiten` begrenzt, wie bisher).
 */
export function seitenLage(f: { seite?: number; offset?: number }, proSeite: number, seiten: number): { seite: number; ab: number } {
  if (f.offset !== undefined) {
    const ab = Math.max(0, Math.floor(f.offset));
    return { ab, seite: Math.floor(ab / proSeite) + 1 };
  }
  const seite = Math.min(Math.max(Math.floor(f.seite ?? 1), 1), seiten);
  return { seite, ab: (seite - 1) * proSeite };
}
