// Aufrufe an Google: Code tauschen, Token erneuern, widerrufen, Profil lesen, Nachrichten suchen und lesen,
// Anhänge laden. Nur lesend (gmail.readonly). Diese Datei lädt auch der Worker; das Senden steht deshalb getrennt in senden.ts, das nur
// der Versanddienst der Web-Oberfläche nutzt (Paket „mailversand“). Ändern oder Löschen gibt es nicht.

import { anfrage, GoogleAbgelehntFehler, wirfFuerStatus } from "./http";
import type { GmailNachricht } from "./nachricht";
import { GMAIL_SCOPE } from "./oauth";
import { GMAIL_KOSTEN, imTakt } from "./takt";
import { aktuelleZiele, type GoogleZiele } from "./ziele";

const MAX_KLEIN = 1_000_000;
/** Nachricht im Format full: Text und kleine Anhänge inline. */
const MAX_NACHRICHT = 15 * 1024 * 1024;
/** Anhang bis 25 MB, base64url (+ ~34 %) plus JSON. */
const MAX_ANHANG = 36 * 1024 * 1024;

export interface ClientDaten {
  clientId: string;
  clientSecret: string;
}

/** Client-Id und -Secret der Google-OAuth-App, oder null, wenn nicht eingerichtet. */
export function clientDaten(): ClientDaten | null {
  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function formular(werte: Record<string, string>): string {
  return new URLSearchParams(werte).toString();
}

function json<T>(text: string, was: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GoogleAbgelehntFehler(`${was}: Antwort ist kein JSON.`, 200, "antwort-ungueltig");
  }
}

const FORM = { "content-type": "application/x-www-form-urlencoded", accept: "application/json" };

/** Erteilte Scopes aus einer Token-Antwort; ohne Angabe leer (dann gilt nichts als erlaubt). Google lässt Menschen einzelne abwählen. */
const scopesAus = (wert: unknown): string[] => (typeof wert === "string" ? wert.split(/\s+/).filter((s) => /^[\x21-\x7e]{1,200}$/.test(s)).slice(0, 50) : []);

/**
 * Tauscht den Code gegen Tokens (mit PKCE-Verifier). Verlangt den Scope gmail.readonly und ein Refresh-Token;
 * Ablehnungen tragen eine `ursache` (scope-fehlt, kein-refresh-token, client-abgelehnt, weiterleitung-falsch,
 * grant-ungueltig), damit das Verbinden einen festen, passenden Text zeigen kann.
 */
export async function tauscheCode(
  p: { code: string; verifier: string; redirectUri: string },
  client: ClientDaten,
  ziele: GoogleZiele = aktuelleZiele(),
): Promise<{ accessToken: string; refreshToken: string; scopes: string[] }> {
  const geheim = [p.code, p.verifier, client.clientSecret];
  const a = await anfrage(
    ziele.token,
    {
      method: "POST",
      headers: FORM,
      body: formular({
        grant_type: "authorization_code",
        code: p.code,
        code_verifier: p.verifier,
        redirect_uri: p.redirectUri,
        client_id: client.clientId,
        client_secret: client.clientSecret,
      }),
    },
    MAX_KLEIN,
  );
  if (a.status !== 200) wirfFuerStatus(a, "Code tauschen", geheim, true);
  const j = json<{ access_token?: unknown; refresh_token?: unknown; scope?: unknown }>(a.text, "Code tauschen");
  if (typeof j.access_token !== "string" || !j.access_token) throw new GoogleAbgelehntFehler("Google hat kein Zugriffstoken geliefert.", 200);
  // Zuerst der Scope: Ohne Häkchen bei „E-Mails ansehen“ hilft auch ein Refresh-Token nicht.
  if (typeof j.scope === "string" && !j.scope.split(/\s+/).includes(GMAIL_SCOPE)) {
    throw new GoogleAbgelehntFehler("Der Lesezugriff auf Gmail wurde nicht erteilt.", 200, "scope-fehlt");
  }
  if (typeof j.refresh_token !== "string" || !j.refresh_token) {
    throw new GoogleAbgelehntFehler(
      "Google hat kein Refresh-Token geliefert. Bitte im Google-Konto den Zugriff der App entfernen und erneut verbinden.",
      200,
      "kein-refresh-token",
    );
  }
  return { accessToken: j.access_token, refreshToken: j.refresh_token, scopes: scopesAus(j.scope) };
}

/** Neues Zugriffstoken aus dem Refresh-Token. invalid_grant → GoogleTokenUngueltigFehler. */
export async function erneuereToken(refreshToken: string, client: ClientDaten, ziele: GoogleZiele = aktuelleZiele()): Promise<string> {
  return (await erneuereTokenMitScopes(refreshToken, client, ziele)).accessToken;
}

/** Wie `erneuereToken`, dazu die Scopes des Tokens; null, wenn Google keine nennt. */
export async function erneuereTokenMitScopes(refreshToken: string, client: ClientDaten, ziele: GoogleZiele = aktuelleZiele()): Promise<{ accessToken: string; scopes: string[] | null }> {
  const a = await anfrage(
    ziele.token,
    {
      method: "POST",
      headers: FORM,
      body: formular({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: client.clientId,
        client_secret: client.clientSecret,
      }),
    },
    MAX_KLEIN,
  );
  if (a.status !== 200) wirfFuerStatus(a, "Token erneuern", [refreshToken, client.clientSecret], true);
  const j = json<{ access_token?: unknown; scope?: unknown }>(a.text, "Token erneuern");
  if (typeof j.access_token !== "string" || !j.access_token) throw new GoogleAbgelehntFehler("Google hat kein Zugriffstoken geliefert.", 200);
  return { accessToken: j.access_token, scopes: typeof j.scope === "string" ? scopesAus(j.scope) : null };
}

/** Widerruft ein Token bei Google. */
export async function widerrufeToken(token: string, ziele: GoogleZiele = aktuelleZiele()): Promise<void> {
  const a = await anfrage(ziele.widerruf, { method: "POST", headers: FORM, body: formular({ token }) }, MAX_KLEIN, 15_000);
  // 400 invalid_token: bereits widerrufen – auch gut.
  if (a.status === 200 || a.status === 400) return;
  wirfFuerStatus(a, "Token widerrufen", [token]);
}

/** Quota-Kosten eines Gmail-Pfads (takt.ts): Profil, Liste, Anhang, sonst eine Nachricht im Format full. */
function kostenFuer(pfad: string): number {
  if (pfad === "profile") return GMAIL_KOSTEN.profil;
  if (pfad.startsWith("messages?")) return GMAIL_KOSTEN.liste;
  if (pfad.includes("/attachments/")) return GMAIL_KOSTEN.anhang;
  return GMAIL_KOSTEN.nachricht;
}

/** GET an die Gmail-API: gedrosselt unter der Grenze je Minute, bei Ratenbegrenzung mit Wiederholung (takt.ts). */
async function gmailGet<T>(pfad: string, accessToken: string, maxBytes: number, ziele: GoogleZiele): Promise<T> {
  return imTakt(kostenFuer(pfad), async () => {
    const a = await anfrage(
      `${ziele.gmail}/gmail/v1/users/me/${pfad}`,
      { method: "GET", headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" } },
      maxBytes,
    );
    if (a.status !== 200) wirfFuerStatus(a, "Gmail", [accessToken]);
    return json<T>(a.text, "Gmail");
  });
}

/** Adresse des verbundenen Postfachs. */
export async function leseProfil(accessToken: string, ziele: GoogleZiele = aktuelleZiele()): Promise<string> {
  const j = await gmailGet<{ emailAddress?: unknown }>("profile", accessToken, MAX_KLEIN, ziele);
  if (typeof j.emailAddress !== "string" || !j.emailAddress.includes("@")) {
    throw new GoogleAbgelehntFehler("Gmail hat keine Adresse des Postfachs geliefert.", 200);
  }
  return j.emailAddress.trim().toLowerCase();
}

/** Eine Seite Nachrichten-Ids zu einer Suche. */
export async function sucheNachrichten(
  accessToken: string,
  suche: string,
  seite: string | null,
  ziele: GoogleZiele = aktuelleZiele(),
): Promise<{ ids: string[]; weiter: string | null }> {
  const q = new URLSearchParams({ q: suche, maxResults: "500" });
  if (seite) q.set("pageToken", seite);
  const j = await gmailGet<{ messages?: { id?: unknown }[]; nextPageToken?: unknown }>(`messages?${q}`, accessToken, MAX_KLEIN * 2, ziele);
  const ids = (j.messages ?? []).map((m) => m.id).filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(id));
  return { ids, weiter: typeof j.nextPageToken === "string" && j.nextPageToken ? j.nextPageToken : null };
}

/** Höchstlänge einer Anhang-Id. Gmail liefert dafür lange base64url-Werte (mehrere hundert Zeichen), anders als bei Nachrichten. */
export const MAX_ANHANG_ID = 4000;

/** Id als Pfadteil: nur base64url-Zeichen und begrenzte Länge (nichts von Gmail geht ungeprüft in eine Adresse). */
export function istGmailId(id: string, max = 200): boolean {
  return id.length >= 1 && id.length <= max && /^[A-Za-z0-9_-]+$/.test(id);
}

function pruefeId(id: string, max = 200): string {
  if (!istGmailId(id, max)) throw new GoogleAbgelehntFehler("Ungültige Id von Gmail.", 200, "antwort-ungueltig");
  return id;
}

export async function leseNachricht(accessToken: string, id: string, ziele: GoogleZiele = aktuelleZiele()): Promise<GmailNachricht> {
  const n = await gmailGet<GmailNachricht>(`messages/${pruefeId(id)}?format=full`, accessToken, MAX_NACHRICHT, ziele);
  if (n.id !== id) throw new GoogleAbgelehntFehler("Gmail hat eine andere Nachricht geliefert.", 200, "antwort-ungueltig");
  return n;
}

export async function leseAnhang(
  accessToken: string,
  nachrichtId: string,
  anhangId: string,
  ziele: GoogleZiele = aktuelleZiele(),
): Promise<Buffer> {
  const j = await gmailGet<{ data?: unknown }>(
    `messages/${pruefeId(nachrichtId)}/attachments/${pruefeId(anhangId, MAX_ANHANG_ID)}`,
    accessToken,
    MAX_ANHANG,
    ziele,
  );
  if (typeof j.data !== "string") throw new GoogleAbgelehntFehler("Gmail hat keinen Anhang geliefert.", 200, "antwort-ungueltig");
  return Buffer.from(j.data.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
