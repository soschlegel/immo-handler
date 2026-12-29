// Sitzungs-Cookie und Absender der Anfrage (nur in Seiten, Server Actions und Route-Handlern verwenden).

import { absenderAus } from "@/server/absender";
import { ansichtCookieName } from "@/lib/mieteransicht";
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

const ansichtName = () => ansichtCookieName(sitzungsCookieName().startsWith("__Secure-"));

/** Cookie der Ansicht der Verwaltung im Eingang der Mieter (src/server/mieteransicht.ts); `strict`, weil nur Seiten dieses Eingangs es brauchen. */
export async function setzeAnsichtCookie(wert: string, bis: Date): Promise<void> {
  (await cookies()).set(ansichtName(), wert, { httpOnly: true, sameSite: "strict", path: "/", secure: ansichtName().startsWith("__Secure-"), expires: bis });
}

export async function leseAnsichtCookie(): Promise<string | null> {
  return (await cookies()).get(ansichtName())?.value ?? null;
}

export async function loescheAnsichtCookie(): Promise<void> {
  (await cookies()).delete(ansichtName());
}

/**
 * Absender einer Anfrage für Begrenzungen: letzter Eintrag aus X-Forwarded-For (genau ein eigener Reverse-Proxy
 * davor), sonst X-Real-IP, sonst „unbekannt“ – Regel in `src/server/absender.ts`.
 */
export async function absender(): Promise<string> {
  return absenderAus(await headers());
}
