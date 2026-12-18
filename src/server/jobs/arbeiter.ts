// Ein Durchgang des Workers: nächsten Job holen, ausführen, Ergebnis vermerken.

import { MAX_VERSUCHE } from "./abstand";
import { EndgueltigerFehler, jobArt, type AbgeholterJob } from "./registry";
import { holeNaechstenJob, schliesseJobAb, vermerkeFehlschlag } from "./warteschlange";

export type Durchgang = "leer" | "fertig" | "wiederholen" | "fehler";

function meldungAus(fehler: unknown): string {
  return fehler instanceof Error ? fehler.message : String(fehler);
}

async function scheitern(job: AbgeholterJob, meldung: string, endgueltig: boolean): Promise<Durchgang> {
  const ende = await vermerkeFehlschlag(job, meldung, endgueltig);
  if (!ende) return "wiederholen";
  try {
    await jobArt(job.typ)?.endgueltigGescheitert?.(job, meldung);
  } catch (fehler) {
    console.error(`Job ${job.id}: Nacharbeit nach Fehler gescheitert:`, meldungAus(fehler));
  }
  return "fehler";
}

/** Bearbeitet höchstens einen Job. "leer", wenn nichts fällig war. */
export async function bearbeiteNaechstenJob(): Promise<Durchgang> {
  const job = await holeNaechstenJob();
  if (!job) return "leer";
  if (job.versuche > MAX_VERSUCHE) {
    return scheitern(job, "Abgebrochen: zu viele Versuche (Worker wurde mehrfach unterbrochen).", true);
  }
  const art = jobArt(job.typ);
  if (!art) return scheitern(job, `Unbekannte Job-Art „${job.typ}“.`, true);
  try {
    await art.ausfuehren(job);
    await schliesseJobAb(job.id);
    return "fertig";
  } catch (fehler) {
    const meldung = meldungAus(fehler);
    console.error(`Job ${job.id} (${job.typ}), Versuch ${job.versuche}: ${meldung}`);
    return scheitern(job, meldung, fehler instanceof EndgueltigerFehler);
  }
}
