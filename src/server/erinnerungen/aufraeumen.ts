// Aufräumen der Erinnerungen (Paket „erinnerungen“, in der täglichen Wartung): Hinweise, die seit mehr als 90 Tagen
// zurückgezogen sind, und gelesene Ereignisse (Wochenübersicht, „ausgeglichen“), die vor mehr als 90 Tagen gelesen
// wurden, werden gelöscht. Aktive gelesene Hinweise bleiben (sonst entstünden sie im nächsten Lauf neu).
// Paket „nacharbeit7“: ebenso Vermerke über Mitteilungen an Mieter nach 90 Tagen und Abos des Mieterbereichs, zu deren Konto kein
// aktiver Zugang (mehr) gehört – bedient werden sie schon vorher nicht (mieter-lauf.ts).

import { EREIGNISSE } from "@/lib/erinnerungen/anlaesse";
import { TAG_MS } from "@/lib/datum";
import { db } from "@/server/db";

export const ERINNERUNG_AUFBEWAHRUNG_TAGE = 90;

export async function raeumeErinnerungenAuf(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt.getTime() - ERINNERUNG_AUFBEWAHRUNG_TAGE * TAG_MS);
  await db.mieterMitteilung.deleteMany({ where: { gesendetAm: { lt: grenze } } });
  await db.pushAbo.deleteMany({ where: { fuerMieter: true, nutzer: { OR: [{ rolle: { not: "MIETER" } }, { mieterZugaenge: { none: { gesperrtAm: null } } }] } } });
  const { count } = await db.erinnerung.deleteMany({
    where: { OR: [{ erledigtAm: { lt: grenze } }, { anlass: { in: [...EREIGNISSE] }, gelesenAm: { lt: grenze } }] },
  });
  return count;
}
