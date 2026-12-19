// Herkunftsprüfung für Browser-Anfragen an Schnittstellen mit Bearer-Key (MCP). Verglichen wird mit dem eigenen
// Ursprung aus AUTH_URL (wie beim Gmail-Rückruf), nicht mit dem Host der Anfrage: Hinter einem Reverse Proxy sieht
// die App oft einen anderen Host (z. B. app:3000), der Browser schickt aber die öffentliche Adresse.

import { appBasis } from "@/server/gmail/basis";

/**
 * true, wenn die Anfrage aus einem Browser von einer fremden Seite kommt: `Origin` gesetzt und nicht der eigene
 * Ursprung. `Origin: null` (Sandbox, Datei, Weiterleitung) und Unlesbares gelten als fremd. Ohne `Origin`
 * (Programme, CLI-Clients) nicht fremd – dort schützt allein der Key.
 */
export function fremdeHerkunft(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  try {
    return new URL(origin).origin !== new URL(appBasis(request)).origin;
  } catch {
    return true;
  }
}
