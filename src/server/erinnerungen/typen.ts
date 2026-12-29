// Gemeinsame Typen der Erinnerungen (Paket „erinnerungen“).

import type { Prisma } from "@/generated/prisma/client";
import type { ErinnerungsEinstellungen } from "@/lib/erinnerungen/einstellungen";
import type { Anlass } from "@/lib/erinnerungen/anlaesse";
import type { Akteur } from "@/server/access/regeln";
import type { Sicht } from "@/server/access/sicht";
import type { Mietkonto } from "@/server/mietkonto/laden";

/** Ein Hinweis, wie ihn ein Anlass zum Stichtag liefert (ohne Titel: die entstehen beim Anzeigen). */
export interface Fund {
  anlass: Anlass;
  /** eindeutig je Person; ein Hinweis entsteht je Schlüssel genau einmal */
  schluessel: string;
  /** Folge desselben Anlasses: solange ein Hinweis der Kette aktiv ist, entsteht kein neuer (er wird nachgeführt) */
  kette?: string;
  bezugId?: string;
  datum: Date;
  daten?: Prisma.InputJsonValue;
  /** Paket „nacharbeit7“: noch keine Reaktion – nur bei Anlässen in `TAEGLICH_WIEDERHOLT`, dort wiederholt sich der Hinweis täglich */
  wiederholen?: boolean;
  /** Paket „luecken“: ein zurückgezogener Hinweis mit diesem Schlüssel kommt zurück (Aufgabe der App, deren gerechnete Frist entfiel; Vertrag, dessen Entscheidung aufgehoben wurde) */
  wiederbeleben?: boolean;
}

/** Was je Lauf einmal geladen wird (für alle Personen gemeinsam). */
export interface LaufZwischenspeicher {
  mietkonten?: Promise<Map<string, Mietkonto>>;
}

export interface Kontext {
  akteur: Akteur;
  sicht: Sicht;
  /** Berliner Kalendertag */
  heute: Date;
  jetzt: Date;
  einstellungen: ErinnerungsEinstellungen;
  lauf: LaufZwischenspeicher;
  /**
   * Paket „nachzug2“: Abgleich ohne Versand (Aufruf von „Was steht an“/Glocke, „Jetzt prüfen“, Beispieldaten). Was
   * dabei neu entsteht, sieht die Person gerade selbst – es gilt als zugestellt (`gesendetAm` = `jetzt`), der Lauf im
   * Worker schickt dafür keine Mitteilung mehr.
   */
  ohneVersand?: boolean;
}

export interface AnlassErgebnis {
  funde: Fund[];
  /**
   * Bezüge, die der Anlass geprüft hat (nur Rückstände): Fällt ein Hinweis weg und sein Bezug ist hier enthalten,
   * ist der Anlass wirklich erledigt (sonst nur außer Sicht) – dann entsteht „ausgeglichen“.
   */
  geprueft?: Set<string>;
}

export interface AnlassDefinition {
  /** Anlässe, deren Hinweise diese Definition verwaltet (zurückziehen, wenn sie wegfallen) */
  anlaesse: Anlass[];
  finde(k: Kontext): Promise<AnlassErgebnis>;
}
