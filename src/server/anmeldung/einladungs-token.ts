// Token der Mieter-Einladungslinks. Reine Funktionen (nur node:crypto).
// Das Token geht genau einmal an die anlegende Person (als Link) und wird nur als SHA-256 gespeichert.

import { createHash, randomBytes } from "node:crypto";

/** 32 Byte Zufall → 43 Zeichen base64url. */
const TOKEN_BYTES = 32;
const MUSTER = /^[A-Za-z0-9_-]{43}$/;

/** Gültigkeit eines Einladungslinks. */
export const EINLADUNG_GUELTIG_MS = 7 * 24 * 60 * 60 * 1000;

export function hashToken(token: string): string {
  return createHash("sha256").update(`mieter-einladung:${token}`, "utf8").digest("hex");
}

export function erzeugeEinladungsToken(zufall: (n: number) => Buffer = randomBytes): { token: string; hash: string } {
  const token = zufall(TOKEN_BYTES).toString("base64url");
  return { token, hash: hashToken(token) };
}

/** Vorprüfung der Form (sagt nichts über die Gültigkeit). */
export function siehtAusWieToken(text: string): boolean {
  return MUSTER.test(text);
}

/** Pfad des Einladungslinks. */
export function einladungsPfad(token: string): string {
  return `/einladung/${token}`;
}
