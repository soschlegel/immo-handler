// Sitzungs-Cookie und Absender der Anfrage (nur in Seiten, Server Actions und Route-Handlern verwenden).

import { cookies, headers } from "next/headers";
import { sitzungsCookieName } from "./test-anmeldung";

/** Cookie wie Auth.js: HttpOnly, SameSite=Lax, über HTTPS Secure. */
export async function setzeSitzungsCookie(sessionToken: string, expires: Date): Promise<void> {
  const name = sitzungsCookieName();
  (await cookies()).set(name, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: name.startsWith("__Secure-"),
    expires,
  });
}

export async function loescheSitzungsCookie(): Promise<void> {
  (await cookies()).delete(sitzungsCookieName());
}

export async function leseSitzungsToken(): Promise<string | null> {
  return (await cookies()).get(sitzungsCookieName())?.value ?? null;
}

/**
 * Absender einer Anfrage für Begrenzungen: erste Adresse aus X-Forwarded-For (hinter dem Reverse-Proxy),
 * sonst X-Real-IP, sonst „unbekannt“. Ohne Proxy ist der Kopf fälschbar; die Sperre je Konto gilt trotzdem.
 */
export async function absender(): Promise<string> {
  const h = await headers();
  const weitergeleitet = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (weitergeleitet || h.get("x-real-ip") || "unbekannt").slice(0, 64);
}
