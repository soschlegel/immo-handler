// Aufräumen der Erinnerungen (Paket „erinnerungen“, in der täglichen Wartung): Hinweise, die seit mehr als 90 Tagen
// zurückgezogen sind, und gelesene Ereignisse (Wochenübersicht, „ausgeglichen“), die vor mehr als 90 Tagen gelesen
// wurden, werden gelöscht. Aktive gelesene Hinweise bleiben (sonst entstünden sie im nächsten Lauf neu).

import { EREIGNISSE } from "@/lib/erinnerungen/anlaesse";
import { TAG_MS } from "@/lib/datum";
import { db } from "@/server/db";

export const ERINNERUNG_AUFBEWAHRUNG_TAGE = 90;

export async function raeumeErinnerungenAuf(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt.getTime() - ERINNERUNG_AUFBEWAHRUNG_TAGE * TAG_MS);
  const { count } = await db.erinnerung.deleteMany({
    where: { OR: [{ erledigtAm: { lt: grenze } }, { anlass: { in: [...EREIGNISSE] }, gelesenAm: { lt: grenze } }] },
  });
  return count;
}
