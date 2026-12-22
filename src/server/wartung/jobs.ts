// Alte Jobs aufräumen (Paket „pflege3“, täglich im Worker): erledigte und endgültig fehlgeschlagene Jobs, die
// älter als 30 Tage sind, werden gelöscht. Offene und laufende Jobs bleiben. Die Einplanung (Gmail alle 15 Minuten,
// Aufräumen einmal am Tag) schaut nur auf die letzten Stunden; Fehlermeldungen der KI-Auswertung stehen am Dokument.

import { db } from "@/server/db";

export const JOB_AUFBEWAHRUNG_TAGE = 30;
const TAG_MS = 24 * 60 * 60 * 1000;
const STAPEL = 1000;

/** Löscht alte erledigte und fehlgeschlagene Jobs in Stapeln; liefert die Anzahl. */
export async function raeumeJobsAuf(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt.getTime() - JOB_AUFBEWAHRUNG_TAGE * TAG_MS);
  let geloescht = 0;
  for (;;) {
    const alt = await db.job.findMany({
      where: { status: { in: ["FERTIG", "FEHLER"] }, geaendertAm: { lt: grenze } },
      select: { id: true },
      take: STAPEL,
    });
    if (alt.length === 0) return geloescht;
    const { count } = await db.job.deleteMany({ where: { id: { in: alt.map((j) => j.id) }, status: { in: ["FERTIG", "FEHLER"] } } });
    geloescht += count;
    if (alt.length < STAPEL) return geloescht;
  }
}
