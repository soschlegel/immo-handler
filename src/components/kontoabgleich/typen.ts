// Typen der Oberfläche des Kontoabgleichs (Paket „konto“): Antwort beim Einlesen. Keine Client-Datei.

export type EinleseAntwort =
  | { status: "ok"; importId: string }
  | { status: "fehler"; meldung: string }
  | { status: "spalten"; kopf: string[]; vorschlag: Record<string, number>; fehlt: string[]; beispiel: string[] }
  | { status: "format"; datum: string[] | null; betrag: string[] | null };
