// Typen der Aufnahme eines Übergabeprotokolls (serialisierbar zwischen Server und Client).

import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import type { Raum, RaumZustand, Schluessel } from "@/lib/uebergabe";

/** Ergebnis einer Aktion der Aufnahme: neue Version des Protokolls oder Fehlermeldung (mit Feldfehlern). */
export type AufnahmeErgebnis<T = unknown> =
  | { ok: true; version: number; unterschriftenZurueckgesetzt?: boolean; wert?: T }
  | { ok: false; meldung: string; feldFehler?: Record<string, string> };

export interface AufnahmeZaehler {
  id: string;
  art: string;
  artText: string;
  nummer: string;
  einheit: string;
  lage: string | null;
  /** letzter Stand vor dem Datum der Übergabe (Hinweis), als Text mit Punkt */
  letzter: { stand: string; datum: string } | null;
}

export interface AufnahmeFoto {
  id: string;
  raumIndex: number | null;
  beschriftung: string | null;
}

export interface AufnahmeDaten {
  id: string;
  version: number;
  art: "EINZUG" | "AUSZUG";
  titel: string;
  wohnungId: string;
  mietverhaeltnisId: string;
  /** „JJJJ-MM-TT“ */
  datum: string;
  anwesende: string;
  bemerkungen: string;
  raeume: Raum[];
  schluessel: Schluessel[];
  zaehlerangaben: { zaehlerId: string; stand: string; notiz: string | null }[];
  keineZaehler: boolean;
  zaehler: AufnahmeZaehler[];
  fotos: AufnahmeFoto[];
  unterschriften: { vermieter: { name: string; vorhanden: boolean }; mieter: { name: string; vorhanden: boolean } };
  /** Vorschlag für die Namen beim Unterschreiben */
  namenVorschlag: { vermieter: string; mieter: string };
  /** Dokumente am Mietverhältnis (Auswahl des Scans, wenn die Unterschriften auf Papier vorliegen) */
  dokumente: DokumentEintrag[];
}

export type { RaumZustand };
