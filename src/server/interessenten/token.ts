// Token der Einladungslinks für Interessenten (Paket „interessenten“). Muster: src/server/anmeldung/einladungs-token.ts.
// 32 Byte Zufall (256 Bit) gehen genau einmal als Link an die Verwaltung; gespeichert wird nur der SHA-256 mit eigenem Zweck, damit
// ein Token des einen Wegs nie auf dem anderen gilt. Das Token steht nie in Protokollen, Fehlermeldungen oder im AuditLog.
//
// Kein eigener zeitkonstanter Vergleich: Nachgeschlagen wird der SHA-256 über den eindeutigen Index. Ein Zeitunterschied dabei hinge
// am Hash, den ein Angreifer nicht gezielt formen kann, nicht am Token; die Sicherheit liegt in den 256 Bit Zufall.

import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;
const MUSTER = /^[A-Za-z0-9_-]{43}$/;

export function hashLinkToken(token: string): string {
  return createHash("sha256").update(`interessenten-link:${token}`, "utf8").digest("hex");
}

export function erzeugeLinkToken(zufall: (n: number) => Buffer = randomBytes): { token: string; hash: string } {
  const token = zufall(TOKEN_BYTES).toString("base64url");
  return { token, hash: hashLinkToken(token) };
}

/** Vorprüfung der Form (sagt nichts über die Gültigkeit). */
export function siehtAusWieLinkToken(text: unknown): text is string {
  return typeof text === "string" && MUSTER.test(text);
}

/** Pfad des Links: nur das Token, keine weitere Kennung. */
export const linkPfad = (token: string): string => `/angaben/${token}`;
