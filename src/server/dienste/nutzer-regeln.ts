// Reine Regeln für die Verwaltung von Personen (Entwurf Abschnitt 4). Keine Datenbank, kein Next.

import type { Rolle } from "@/server/access/regeln";

export const MELDUNG_ADMIN_EMAILS =
  "Diese Adresse steht in ADMIN_EMAILS und ist dadurch immer Administrator. Ändern lässt sich das nur in der Umgebungsvariablen.";
export const MELDUNG_SELBST_AUSSPERREN = "Sie können sich nicht selbst aussperren.";
export const MELDUNG_SELBST_HERABSTUFEN = "Sie können Ihre eigene Rolle nicht herabsetzen.";
export const MELDUNG_LETZTER_ADMIN = "Es muss mindestens ein Administrator bleiben.";

export interface AenderungsEingabe {
  /** E-Mail der handelnden Person (normalisiert). */
  akteurEmail: string;
  /** E-Mail der betroffenen Person (normalisiert). */
  zielEmail: string;
  /** Rolle der betroffenen Person laut Freischaltung vor der Änderung. */
  zielRolleVorher: Rolle;
  /** Neue Rolle; null = aussperren (Einladung entfernen). */
  neueRolle: Rolle | null;
  adminEmails: readonly string[];
  /** Zahl der freigeschalteten Administratoren vor der Änderung (ADMIN_EMAILS und Einladungen mit ADMIN). */
  anzahlAdmins: number;
}

/**
 * Prüft, ob eine Rollenänderung oder ein Aussperren erlaubt ist. Liefert die Meldung für die Oberfläche
 * oder null, wenn alles in Ordnung ist.
 */
export function pruefeAenderung(e: AenderungsEingabe): string | null {
  if (e.adminEmails.includes(e.zielEmail)) return MELDUNG_ADMIN_EMAILS;
  const verliertAdmin = e.zielRolleVorher === "ADMIN" && e.neueRolle !== "ADMIN";
  if (e.zielEmail === e.akteurEmail) {
    if (e.neueRolle === null) return MELDUNG_SELBST_AUSSPERREN;
    if (verliertAdmin) return MELDUNG_SELBST_HERABSTUFEN;
  }
  if (verliertAdmin && e.anzahlAdmins <= 1) return MELDUNG_LETZTER_ADMIN;
  return null;
}

/** Zahl der freigeschalteten Administratoren: Vereinigung aus ADMIN_EMAILS und Einladungen mit ADMIN. */
export function zaehleAdmins(adminEmails: readonly string[], einladungen: readonly { email: string; rolle: Rolle }[]): number {
  const menge = new Set(adminEmails);
  for (const e of einladungen) if (e.rolle === "ADMIN") menge.add(e.email);
  return menge.size;
}
