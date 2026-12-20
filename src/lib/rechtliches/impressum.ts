// Inhalt des Impressums (/impressum): Angaben zum Betreiber aus Einstellungen › Allgemein › Vermieter. Ohne Angaben ein
// deutlicher Hinweis statt Platzhaltern. Reine Funktion des Kontexts.

import type { Betreiber, RechtlicherKontext } from "./kontext";

export const IMPRESSUM_FEHLT = "Die Angaben zum Betreiber wurden noch nicht hinterlegt.";
export const IMPRESSUM_EMAIL_FEHLT = "Eine Kontakt-E-Mail-Adresse wurde noch nicht hinterlegt.";

export type Impressum =
  | { vollstaendig: false; betreiber: null; hinweis: string }
  | {
      vollstaendig: boolean;
      betreiber: Betreiber;
      /** Anschrift in Zeilen. */
      anschrift: string[];
      /** Hinweis, wenn etwas fehlt (nur die E-Mail-Adresse kann fehlen; Name und Anschrift sind Pflicht). */
      hinweis: string | null;
    };

export function impressum(k: RechtlicherKontext): Impressum {
  const b = k.betreiber;
  if (!b) return { vollstaendig: false, betreiber: null, hinweis: IMPRESSUM_FEHLT };
  const anschrift = b.anschrift
    .split(/\r?\n/)
    .map((z) => z.trim())
    .filter(Boolean);
  return { vollstaendig: Boolean(b.email), betreiber: b, anschrift, hinweis: b.email ? null : IMPRESSUM_EMAIL_FEHLT };
}
