// Gesammelte Titelvorschläge der Dokumentenliste (Paket „objektseite“).

/** So viele Vorschläge stehen auf einmal im Dialog; mehr liest niemand durch. */
export const TITEL_JE_DIALOG = 20;

export const sammelTitelText = (anzahl: number) => `Titel für ${anzahl === 1 ? "1 Dokument" : `${anzahl} Dokumente`} vorschlagen`;
