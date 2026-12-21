// Reine Funktionen zur Freischaltung (Entwurf Abschnitt 4).
import type { VerwalterRolle } from "@/server/access/regeln";

export function normalisiereEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Liest `ADMIN_EMAILS` (kommagetrennt) in eine Liste normalisierter Adressen. */
export function parseAdminEmails(wert: string | undefined | null): string[] {
  if (!wert) return [];
  return [...new Set(wert.split(",").map(normalisiereEmail).filter((e) => e.includes("@")))];
}

export interface FreischaltungsEingabe {
  email: string | null | undefined;
  /** Vom Anbieter bestätigt, dass die Adresse verifiziert ist. */
  emailVerifiziert: boolean;
  adminEmails: readonly string[];
  /** Rolle aus der Tabelle `Einladung`, falls es eine Einladung für die Adresse gibt. */
  einladungRolle: VerwalterRolle | null;
  /** Einladung mit eingeschränkter Sicht (Paket „zugang“); wirkt nie für ADMIN. */
  einladungEingeschraenkt?: boolean;
}

export type Freischaltung =
  | { erlaubt: true; email: string; rolle: VerwalterRolle; eingeschraenkt: boolean }
  | { erlaubt: false; grund: "keine-email" | "nicht-verifiziert" | "nicht-freigeschaltet" | "mieter-konto" };

/**
 * Entscheidet, ob eine Anmeldung zugelassen wird und mit welcher Rolle.
 * ADMIN_EMAILS hat Vorrang vor einer Einladung und ergibt immer ADMIN.
 */
export function pruefeFreischaltung(eingabe: FreischaltungsEingabe): Freischaltung {
  if (!eingabe.email) return { erlaubt: false, grund: "keine-email" };
  if (!eingabe.emailVerifiziert) return { erlaubt: false, grund: "nicht-verifiziert" };
  const email = normalisiereEmail(eingabe.email);
  if (eingabe.adminEmails.includes(email)) return { erlaubt: true, email, rolle: "ADMIN", eingeschraenkt: false };
  if (eingabe.einladungRolle) {
    const eingeschraenkt = eingabe.einladungRolle !== "ADMIN" && eingabe.einladungEingeschraenkt === true;
    return { erlaubt: true, email, rolle: eingabe.einladungRolle, eingeschraenkt };
  }
  return { erlaubt: false, grund: "nicht-freigeschaltet" };
}
