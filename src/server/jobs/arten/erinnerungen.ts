// Job „erinnerungen“ (Paket „erinnerungen“): Hinweise aller Personen abgleichen und neue als Mitteilung senden
// (`src/server/erinnerungen/lauf.ts`). Der Worker plant ihn alle 15 Minuten; die Planung sperrt über einen
// Advisory-Lock, die Ausführung über die Job-Sperre der Warteschlange (nie zwei Läufe gleichzeitig).

import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import type { JobArt } from "../registry";
import { legeJobAn } from "../warteschlange";

export const JOB_ERINNERUNGEN = "erinnerungen";
export const ERINNERUNGEN_TAKT_MS = 15 * 60 * 1000;

export const erinnerungen: JobArt = {
  async ausfuehren() {
    const e = await fuehreErinnerungslaufAus();
    if (e.neu + e.zurueckgezogen + e.gesendet > 0) {
      console.log(`Erinnerungen: ${e.neu} neu, ${e.zurueckgezogen} zurückgezogen, an ${e.gesendet} Personen gesendet.`);
    }
  },
};

/**
 * Lauf sofort statt mit dem nächsten Takt (Paket „nacharbeit6“: vom Mieter gemeldeter Notfall), vor allen wartenden Jobs. Dieselbe
 * Job-Art wie der Takt: Der Worker arbeitet beide nacheinander ab, und was gesendet ist, sendet der nächste Lauf nicht noch
 * einmal. Nach dem Commit des Auslösers aufrufen; wirft nie. Geht es schief, meldet sich der nächste Lauf (≤ 15 Minuten).
 */
export async function planeSofortlauf(objekt: string): Promise<void> {
  try {
    await db.$transaction((tx) => legeJobAn(tx, JOB_ERINNERUNGEN, { objekt }, true));
  } catch (fehler) {
    console.error("Mitteilung zum Notfall nicht eingeplant, der nächste Lauf holt sie nach:", fehler instanceof Error ? fehler.message : fehler);
  }
}

/** Legt den Job an, wenn in den letzten 15 Minuten keiner angelegt wurde und keiner offen ist. */
export async function planeErinnerungen(jetzt: Date = new Date()): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${JOB_ERINNERUNGEN}`}))`;
    const letzter = await tx.job.findFirst({
      where: { typ: JOB_ERINNERUNGEN, OR: [{ erstelltAm: { gt: new Date(jetzt.getTime() - ERINNERUNGEN_TAKT_MS) } }, { status: { in: ["OFFEN", "LAEUFT"] } }] },
      select: { id: true },
    });
    if (letzter) return false;
    return (await legeJobAn(tx, JOB_ERINNERUNGEN, { objekt: "system" })).neu;
  });
}
