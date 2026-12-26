// Eigener OAuth-Ablauf für Gmail (getrennt von der Anmeldung): PKCE, state und das kurzlebige Cookie, das beides
// an den Browser bindet. Reine Funktionen (bis auf Zufall und Uhr, die Tests übergeben können).

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { entschluesseln, verschluesseln } from "@/server/secret-box";

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
/** Paket „mailversand“: Senden. Nur über den eigenen Schritt „Senden erlauben“, nie beim gewöhnlichen Verbinden. */
export const GMAIL_SENDE_SCOPE = "https://www.googleapis.com/auth/gmail.send";
export const OAUTH_COOKIE = "immo-gmail-oauth";
export const OAUTH_COOKIE_PFAD = "/api/gmail/callback";
/** Gültigkeit des Cookies (Zeit für die Zustimmung bei Google). */
export const OAUTH_DAUER_MS = 10 * 60 * 1000;
const ZWECK_COOKIE = "gmail-oauth-cookie";

/** Zweck der secret-box für das Refresh-Token (eigener Schlüssel). */
export const ZWECK_REFRESH_TOKEN = "gmail-refresh-token";

/** PKCE (RFC 7636): Verifier aus 32 Zufallsbytes, Challenge = base64url(SHA-256(Verifier)). */
export function erzeugePkce(zufall: Buffer = randomBytes(32)): { verifier: string; challenge: string } {
  const verifier = zufall.toString("base64url");
  return { verifier, challenge: pkceChallenge(verifier) };
}

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function erzeugeState(zufall: Buffer = randomBytes(24)): string {
  return zufall.toString("base64url");
}

/** Adresse der Zustimmungsseite: gmail.readonly (mit `senden` dazu gmail.send), Offline-Zugriff, Zustimmung immer neu, PKCE S256. */
export function zustimmungsUrl(p: {
  basis: string;
  clientId: string;
  redirectUri: string;
  state: string;
  challenge: string;
  loginHint?: string;
  senden?: boolean;
}): string {
  const url = new URL(p.basis);
  const q = url.searchParams;
  q.set("client_id", p.clientId);
  q.set("redirect_uri", p.redirectUri);
  q.set("response_type", "code");
  q.set("scope", p.senden ? `${GMAIL_SCOPE} ${GMAIL_SENDE_SCOPE}` : GMAIL_SCOPE);
  q.set("access_type", "offline");
  q.set("prompt", "consent");
  q.set("include_granted_scopes", "false");
  q.set("state", p.state);
  q.set("code_challenge", p.challenge);
  q.set("code_challenge_method", "S256");
  if (p.loginHint) q.set("login_hint", p.loginHint);
  return url.toString();
}

export interface OauthCookieInhalt {
  state: string;
  verifier: string;
  nutzerId: string;
  /** Ablauf in ms seit 1970 */
  ablauf: number;
  /** Paket „mailversand“: gestartet über „Senden erlauben“ */
  senden?: boolean;
}

/** Cookie-Wert: verschlüsselt und authentisiert (secret-box), damit niemand state oder Verifier unterschiebt. */
export function packeCookie(inhalt: OauthCookieInhalt, geheimnis?: string): string {
  return verschluesseln(JSON.stringify(inhalt), ZWECK_COOKIE, geheimnis);
}

export function entpackeCookie(wert: string | undefined | null, geheimnis?: string): OauthCookieInhalt | null {
  if (!wert) return null;
  try {
    const j = JSON.parse(entschluesseln(wert, ZWECK_COOKIE, geheimnis)) as Partial<OauthCookieInhalt>;
    if (typeof j.state !== "string" || typeof j.verifier !== "string" || typeof j.nutzerId !== "string") return null;
    if (typeof j.ablauf !== "number") return null;
    return { state: j.state, verifier: j.verifier, nutzerId: j.nutzerId, ablauf: j.ablauf, ...(j.senden === true ? { senden: true } : {}) };
  } catch {
    return null;
  }
}

/** Vergleich in konstanter Zeit. */
export function gleich(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export type CallbackPruefung = { ok: true; verifier: string } | { ok: false; grund: "cookie" | "abgelaufen" | "nutzer" | "state" };

/** Prüft den Rückweg: Cookie vorhanden und lesbar, nicht abgelaufen, derselbe Nutzer, state stimmt. */
export function pruefeCallback(
  cookie: OauthCookieInhalt | null,
  state: string | null,
  nutzerId: string,
  jetzt = Date.now(),
): CallbackPruefung {
  if (!cookie) return { ok: false, grund: "cookie" };
  if (cookie.ablauf < jetzt) return { ok: false, grund: "abgelaufen" };
  if (cookie.nutzerId !== nutzerId) return { ok: false, grund: "nutzer" };
  if (!state || !gleich(state, cookie.state)) return { ok: false, grund: "state" };
  return { ok: true, verifier: cookie.verifier };
}
