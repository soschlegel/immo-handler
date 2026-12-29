// Typen der Oberfläche des Kontoabgleichs (Paket „konto“): Antwort beim Einlesen. Keine Client-Datei.

import type { OrtsAngabe } from "@/lib/orts-optionen";
import type { GebuchtEintrag } from "@/lib/kontoabgleich/aufteilung";

export type EinleseAntwort =
  | { status: "ok"; importId: string; /** Umsätze in der Prüfliste */ pruefung: number }
  | { status: "fehler"; meldung: string }
  | { status: "spalten"; kopf: string[]; vorschlag: Record<string, number>; fehlt: string[]; beispiel: string[] }
  | { status: "format"; datum: string[] | null; betrag: string[] | null };

/** Paket „aufteilen“: Ort im Dialog „Auf mehrere Einheiten aufteilen“ (nur einfache Werte). */
export interface AufteilOrtOption {
  /** „wohnung:id“ bzw. „wohnobjekt:id“ */
  wert: string;
  text: string;
  /** Gruppe und Kurzname für die Ortsauswahl (setzt die Seite) */
  ort?: OrtsAngabe;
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

/** Paket „konto3“: Rückfrage „Zurücknehmen“ (nur einfache Werte). */
export type ZuruecknehmAnsicht =
  | { status: "fehler"; meldung: string }
  | {
      status: "ok";
      loeschen: { text: string; href: string | null; gruende: string[]; sperre?: string | null }[];
      loesen: { text: string; href: string | null; gruende: string[]; sperre?: string | null }[];
      fehlen: number;
      kaution: { text: string; gruende: string[] } | null;
      restschuld: string | null;
      zuordnung: boolean;
      bestaetigen: boolean;
      /** Paket „sperre“: eine angelegte Buchung ist gesperrt → Zurücknehmen nicht bedienbar */
      gesperrt: boolean;
    };

/** Paket „aufteilen“: Antwort der Server Action. */
export type AufteilAntwort =
  | { status: "ok"; hinweis: string }
  | { status: "fehler"; meldung: string; feldFehler: Record<string, string> }
  | { status: "befunde"; zeilen: ({ befund: "monat" | "jahresbetrag"; vorhandene: { text: string; href: string }[] } | null)[] };
