import type { Prisma } from "@/generated/prisma/client";
import type { Akteur } from "@/server/access/regeln";
import type { db, Tx } from "@/server/db";

/**
 * Schreibt einen AuditLog-Eintrag. In schreibenden Diensten innerhalb derselben Transaktion aufrufen:
 *
 * await db.$transaction(async (tx) => {
 *   const w = await tx.wohnobjekt.create({ data });
 *   await auditEintrag(tx, akteur, "anlegen", "Wohnobjekt", w.id, { name: w.name });
 * });
 */
export async function auditEintrag(
  tx: Tx | typeof db,
  akteur: Akteur,
  aktion: string,
  objektArt: string,
  objektId: string,
  details?: Prisma.InputJsonValue,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      nutzerId: akteur.nutzer.id,
      kanal: akteur.art === "key" ? "KEY" : "WEB",
      keyPraefix: akteur.art === "key" ? akteur.keyPraefix : null,
      aktion,
      objektArt,
      objektId,
      details,
    },
  });
}
