// Datenbank-Sitzungen selbst anlegen (wie Auth.js nach einer OAuth-Anmeldung). Ohne Next-Abhängigkeiten.

import { createHash, randomBytes } from "node:crypto";
import type { db, Tx } from "@/server/db";

export async function erstelleSitzung(
  tx: Tx | typeof db,
  userId: string,
  dauerMs: number,
  zweiterFaktorBestaetigtAm: Date | null = null,
): Promise<{ sessionToken: string; expires: Date }> {
  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + dauerMs);
  await tx.session.create({ data: { sessionToken, userId, expires, zweiterFaktorBestaetigtAm } });
  return { sessionToken, expires };
}

/** Merkt die erfolgreiche Anmeldung am Nutzer („Letzte Anmeldung“ in den Einstellungen). */
export async function merkeAnmeldung(tx: Tx | typeof db, userId: string, jetzt: Date = new Date()): Promise<void> {
  await tx.user.update({ where: { id: userId }, data: { letzteAnmeldungAm: jetzt } });
}

/** Kurzer Schlüssel für Begrenzungen im Speicher (das Token selbst wird nicht als Schlüssel gehalten). */
export function sitzungsSchluessel(sessionToken: string): string {
  return createHash("sha256").update(sessionToken).digest("hex").slice(0, 32);
}
