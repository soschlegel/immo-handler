// Typen der Oberfläche des Kontoabgleichs (Paket „konto“): Antwort beim Einlesen. Keine Client-Datei.

import type { GebuchtEintrag } from "@/lib/kontoabgleich/aufteilung";

export type EinleseAntwort =
  | { status: "ok"; importId: string }
  | { status: "fehler"; meldung: string }
  | { status: "spalten"; kopf: string[]; vorschlag: Record<string, number>; fehlt: string[]; beispiel: string[] }
  | { status: "format"; datum: string[] | null; betrag: string[] | null };

/** Paket „aufteilen“: Ort im Dialog „Auf mehrere Einheiten aufteilen“ (nur einfache Werte). */
export interface AufteilOrtOption {
  /** „wohnung:id“ bzw. „wohnobjekt:id“ */
  wert: string;
  text: string;
  flaecheHundertstel: number | null;
  /** je Jahr: erfasste Grundsteuer (null = keine) */
  grundsteuer: Record<number, { jahresCent: number | null }>;
  /** gebuchte Grundsteuer je Monat (für `gebuchtImJahr`) */
  gebucht: GebuchtEintrag[];
}

/** Paket „aufteilen“: Eingabe des Dialogs an die Server Action (Beträge als Euro-Text). */
export interface AufteilEingabe {
  kategorie: string;
  beschreibung: string;
  zeilen: { ort: string; betrag: string; entscheidung: "verknuepfen" | "trotzdem" | null }[];
  merken: boolean;
  regel: string;
  schluessel: string;
}

/** Paket „aufteilen“: Antwort der Server Action. */
export type AufteilAntwort =
  | { status: "ok"; hinweis: string }
  | { status: "fehler"; meldung: string; feldFehler: Record<string, string> }
  | { status: "befunde"; zeilen: ({ befund: "monat" | "jahresbetrag"; vorhandene: { text: string; href: string }[] } | null)[] };
