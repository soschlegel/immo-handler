// Typen der Oberfläche des Kontoabgleichs (Paket „konto“): Antwort beim Einlesen. Keine Client-Datei.

import type { OrtsAngabe } from "@/lib/orts-optionen";
import type { GebuchtEintrag } from "@/lib/kontoabgleich/aufteilung";
import type { ZeilenBefund } from "@/lib/kontoabgleich/vorhanden";
import type { VorhandeneBuchung } from "@/server/kontoabgleich/anzeige";

/** Paket „abgleich“: Buchung zum Verknüpfen mit ihrem Rest (nur einfache Werte für den Browser). */
export type BuchungsTreffer = Pick<VorhandeneBuchung, "id" | "text" | "kategorie" | "beschreibung" | "ort" | "datum" | "betragCent" | "restCent">;

export const buchungsTreffer = (b: VorhandeneBuchung): BuchungsTreffer => ({
  id: b.id,
  text: b.text,
  kategorie: b.kategorie,
  beschreibung: b.beschreibung,
  ort: b.ort,
  datum: b.datum,
  betragCent: b.betragCent,
  restCent: b.restCent,
});

/** Paket „abgleich“: Filter der Buchungssuche (leer = alle). */
export interface AuswahlFilterEingabe {
  ort: string;
  kategorie: string;
  jahr: string;
  suche: string;
}

export type SuchAntwort = { status: "ok"; eintraege: BuchungsTreffer[]; gesamt: number } | { status: "fehler"; meldung: string };
export type KurzAntwort = { status: "ok"; hinweis: string } | { status: "fehler"; meldung: string };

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
  /** Paket „abgleich“: Buchung über den ganzen Betrag geprüft, trotzdem aufteilen */
  trotzdem: boolean;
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
  | { status: "befunde"; zeilen: ({ befund: ZeilenBefund; vorhandene: { text: string; href: string }[] } | null)[]; /** Buchung über den ganzen Betrag */ gesamt: { text: string; href: string }[] | null };
