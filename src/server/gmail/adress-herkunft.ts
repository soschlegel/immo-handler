// Herkunft einer E-Mail-Adresse an Mieter, Kontakt und Hausverwaltung (Regel im Kopf von `adressen.ts`).
// Die Dienste rufen das beim Anlegen und Ändern auf und übernehmen das Ergebnis in ihre Daten.

import { normalisiereAdresse } from "./suche";
import type { Akteur } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";

const gleich = (a: string | null | undefined, b: string | null | undefined) =>
  (normalisiereAdresse(a ?? null) ?? (a ?? "").trim().toLowerCase()) === (normalisiereAdresse(b ?? null) ?? (b ?? "").trim().toLowerCase());

/**
 * Feld `emailUnbestaetigtVon` für einen neuen (`alt` = undefined) oder geänderten Datensatz:
 * - Adresse neu oder geändert durch eine eingeschränkte Person → ihre Nutzer-Id (unbestätigt),
 * - Adresse neu oder geändert durch eine uneingeschränkte Person, oder Adresse entfernt → null (bestätigt),
 * - Adresse unverändert → keine Angabe (der bisherige Zustand bleibt).
 */
export function markiereEmailHerkunft(
  akteur: Akteur,
  alt: string | null | undefined,
  neu: string | null | undefined,
): { emailUnbestaetigtVon?: string | null } {
  // Beim Ändern heißt `neu === undefined`: Feld nicht angegeben, Adresse bleibt.
  if (alt !== undefined && (neu === undefined || gleich(alt, neu))) return {};
  const gesetzt = typeof neu === "string" && neu.trim() !== "";
  return { emailUnbestaetigtVon: gesetzt && istEingeschraenkt(akteur) ? akteur.nutzer.id : null };
}
