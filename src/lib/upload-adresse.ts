// Upload über Schnittstellen (Paket „MCP-Upload“): Grenzen und Pfad der einmaligen Upload-Adresse. Reine Werte.

/** Eine Upload-Adresse gilt so lange (und genau einmal). */
export const UPLOAD_GUELTIG_MINUTEN = 10;
/** Höchstens so viele offene (unbenutzte, nicht abgelaufene) Upload-Adressen je Person. */
export const MAX_OFFENE_UPLOAD_ADRESSEN = 10;
/** `upload_dokument` mit `text` oder `base64`: höchstens so viele Bytes (dekodiert). */
export const MAX_INLINE_BYTES = 1024 * 1024;

/** Token: 32 Zufallsbytes als base64url (43 Zeichen). */
const TOKEN_MUSTER = /^[A-Za-z0-9_-]{43}$/;

/** Hat der Wert die Form eines Tokens? Alles andere ist ohne Datenbank „unbekannt“. */
export function istUploadToken(wert: unknown): wert is string {
  return typeof wert === "string" && TOKEN_MUSTER.test(wert);
}

/** Pfad der Upload-Route zu einem Token. */
export function uploadPfad(token: string): string {
  return `/api/mcp/upload/${token}`;
}
