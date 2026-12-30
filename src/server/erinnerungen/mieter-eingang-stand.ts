// Stand des Eingangs aus Sicht der Verwaltung (Paket „luecken3“): was auf die Übernahme wartet und ob Uploads mangels Platz abgelehnt wurden. Die
// Ablehnungen vermerkt das Mieter-Image im AuditLog (src/server/mieter-eingang.ts).

import { TAG_MS } from "@/lib/datum";
import { EINGANG_ABSENDER_VOLL, EINGANG_VOLL } from "@/lib/mieter-eingang";
import { db } from "@/server/db";

/** Länger zurückliegende Ablehnungen zählen nicht mehr. */
const FENSTER_MS = 30 * TAG_MS;

/** `groesse` 0: abgelehnt und gelöscht, belegt also nichts (src/server/mieter-ablage/uebernahme.ts). */
const WARTEND = { imEingang: true, groesse: { gt: 0 } } as const;

const letzteAblehnung = (jetzt: Date) =>
  db.auditLog.findFirst({ where: { aktion: { in: [EINGANG_VOLL, EINGANG_ABSENDER_VOLL] }, zeitpunkt: { gt: new Date(jetzt.getTime() - FENSTER_MS) } }, select: { zeitpunkt: true }, orderBy: { zeitpunkt: "desc" } });

export async function eingangStand(jetzt: Date = new Date()): Promise<{ dateien: number; bytes: number; abgelehntAm: Date | null }> {
  const auswahl = { where: WARTEND, _count: true, _sum: { groesse: true } } as const;
  const [fotos, unterlagen, abgelehnt] = [await db.schadenFoto.aggregate(auswahl), await db.interessentUnterlage.aggregate(auswahl), await letzteAblehnung(jetzt)];
  return { dateien: fotos._count + unterlagen._count, bytes: (fotos._sum.groesse ?? 0) + (unterlagen._sum.groesse ?? 0), abgelehntAm: abgelehnt?.zeitpunkt ?? null };
}

/**
 * Zeitpunkt der letzten Ablehnung, solange sie die Verwaltung angeht, sonst null: mindestens einen Tag, danach, bis nichts mehr wartet, was damals
 * schon wartete. Steht „mieter-dateien“, bleibt der Hinweis also, auch wenn niemand mehr hochlädt; läuft er wieder, geht er von selbst.
 */
export async function eingangVollSeit(jetzt: Date): Promise<Date | null> {
  const am = (await letzteAblehnung(jetzt))?.zeitpunkt;
  if (!am) return null;
  if (jetzt.getTime() - am.getTime() < TAG_MS) return am;
  const alt = { where: { ...WARTEND, erstelltAm: { lte: am } } };
  return (await db.schadenFoto.count(alt)) + (await db.interessentUnterlage.count(alt)) > 0 ? am : null;
}
