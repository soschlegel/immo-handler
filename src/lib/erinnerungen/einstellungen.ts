// Einstellungen der Erinnerungen je Person (Paket „erinnerungen“), gespeichert als JSON am Nutzer
// (`User.erinnerungsEinstellungen`). Jedes Feld hat eine Vorgabe (`catch`), damit alte oder unvollständige Stände
// lesbar bleiben. Vorgaben: alle Anlässe an, Vorlauf für Verträge 30 Tage, Ruhezeit 21–7 Uhr, Mitteilungen am Gerät
// an (wirken erst mit einem angemeldeten Gerät), neutrale Texte.

import { z } from "zod";
import { ANLASS_SCHALTER, type AnlassSchalter } from "./anlaesse";

export const VORLAUF_VORGABE = 30;
export const VORLAUF_MAX = 90;

const schalter = z.boolean().catch(true);
const stunde = (vorgabe: number) => z.number().int().min(0).max(23).catch(vorgabe);

export const einstellungenSchema = z.object({
  anlaesse: z
    .object(Object.fromEntries(ANLASS_SCHALTER.map((a) => [a, schalter])) as Record<AnlassSchalter, typeof schalter>)
    .catch(Object.fromEntries(ANLASS_SCHALTER.map((a) => [a, true])) as Record<AnlassSchalter, boolean>),
  vertragVorlaufTage: z.number().int().min(1).max(VORLAUF_MAX).catch(VORLAUF_VORGABE),
  mitteilungen: z.boolean().catch(true),
  einzelheiten: z.boolean().catch(false),
  ruheVon: stunde(21),
  ruheBis: stunde(7),
});

export type ErinnerungsEinstellungen = z.infer<typeof einstellungenSchema>;

/** Gespeicherter Stand (beliebiges JSON oder null) → vollständige Einstellungen. */
export function leseEinstellungen(roh: unknown): ErinnerungsEinstellungen {
  const basis = roh && typeof roh === "object" && !Array.isArray(roh) ? (roh as Record<string, unknown>) : {};
  const anlaesse = basis.anlaesse && typeof basis.anlaesse === "object" ? basis.anlaesse : {};
  return einstellungenSchema.parse({ ...basis, anlaesse });
}
