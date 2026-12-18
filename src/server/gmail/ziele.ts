// Feste Ziele der Gmail-Anbindung (Entwurf Abschnitt 8). Für Tests und lokale Prüfung gegen einen Schein-Server
// lassen sich die Basisadressen über zwei Umgebungsvariablen umlenken – wirksam nur unter denselben Bedingungen
// wie die Test-Anmeldung (NODE_ENV nicht production, Datenbankname endet auf _dev, _test oder _e2e). Reine Funktionen.

import { testAnmeldungErlaubt } from "@/server/anmeldung/test-schalter";

export interface GoogleZiele {
  /** Zustimmungsseite (Weiterleitung des Browsers) */
  zustimmung: string;
  /** Token tauschen und erneuern */
  token: string;
  /** Token widerrufen */
  widerruf: string;
  /** Basis der Gmail-API (ohne Pfad) */
  gmail: string;
}

export const GOOGLE_ZIELE: GoogleZiele = {
  zustimmung: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  widerruf: "https://oauth2.googleapis.com/revoke",
  gmail: "https://gmail.googleapis.com",
};

/** Umgebungsvariable: ersetzt accounts.google.com und oauth2.googleapis.com (Pfade /auth, /token, /revoke). */
export const UMLENKUNG_OAUTH = "GMAIL_TEST_OAUTH_BASIS";
/** Umgebungsvariable: ersetzt gmail.googleapis.com. */
export const UMLENKUNG_API = "GMAIL_TEST_API_BASIS";

/** Basisadresse ohne abschließenden Schrägstrich, nur http/https ohne Zugangsdaten; sonst null. */
function basis(wert: string | undefined): string | null {
  if (!wert?.trim()) return null;
  try {
    const url = new URL(wert.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Die wirksamen Ziele: fest, außer die Umlenkung ist erlaubt und gesetzt. */
export function googleZiele(
  nodeEnv: string | undefined,
  databaseUrl: string | undefined | null,
  umgebung: Record<string, string | undefined>,
): GoogleZiele {
  if (!testAnmeldungErlaubt(nodeEnv, databaseUrl)) return GOOGLE_ZIELE;
  const oauth = basis(umgebung[UMLENKUNG_OAUTH]);
  const api = basis(umgebung[UMLENKUNG_API]);
  return {
    zustimmung: oauth ? `${oauth}/auth` : GOOGLE_ZIELE.zustimmung,
    token: oauth ? `${oauth}/token` : GOOGLE_ZIELE.token,
    widerruf: oauth ? `${oauth}/revoke` : GOOGLE_ZIELE.widerruf,
    gmail: api ?? GOOGLE_ZIELE.gmail,
  };
}

/** Ziele aus der aktuellen Umgebung. */
export function aktuelleZiele(): GoogleZiele {
  return googleZiele(process.env.NODE_ENV, process.env.DATABASE_URL, process.env);
}
