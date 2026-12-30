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
    // Nicht den ganzen Eintrag zurückholen: Das Mieter-Image darf das AuditLog nur schreiben.
    select: { id: true },
  });
}

/**
 * AuditLog-Eintrag eines öffentlichen Formulars ohne Konto (Paket „interessenten“): ohne Nutzer, Kanal `SYSTEM`, mit dem Vermerk
 * `weg`. Nie mit Token, Namen oder Inhalten.
 */
export async function oeffentlicherEintrag(tx: Tx | typeof db, aktion: string, objektArt: string, objektId: string, details: Record<string, string | number | boolean>): Promise<void> {
  await tx.auditLog.create({ data: { nutzerId: null, kanal: "SYSTEM", aktion, objektArt, objektId, details: { ...details, weg: "einladungslink" } }, select: { id: true } });
}

/**
 * AuditLog-Eintrag eines Hintergrundjobs (Worker) ohne Nutzer, Kanal `SYSTEM`. Nur aus Jobs aufrufen; Dienste mit
 * Akteur nutzen `auditEintrag` (der Kanal ergibt sich dort immer aus dem Akteur, von außen ist SYSTEM nicht setzbar).
 */
export async function systemEintrag(
  tx: Tx | typeof db,
  aktion: string,
  objektArt: string,
  objektId: string,
  details?: Prisma.InputJsonValue,
): Promise<void> {
  await tx.auditLog.create({ data: { nutzerId: null, kanal: "SYSTEM", aktion, objektArt, objektId, details } });
}
