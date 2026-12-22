// Job „Eingang aufräumen“ (Paket „App-Installation“): entfernt Einträge im Eingang, die älter als 30 Tage sind.
// Der Worker plant ihn einmal am Tag ein.

import { TAG_MS } from "@/lib/datum";
import { db } from "@/server/db";
import { raeumeEingangAuf } from "@/server/dienste/eingang";
import type { JobArt } from "../registry";
import { legeJobAn } from "../warteschlange";

export const JOB_EINGANG_AUFRAEUMEN = "eingang-aufraeumen";
const OBJEKT = "eingang";

export const eingangAufraeumen: JobArt = {
  async ausfuehren() {
    const n = await raeumeEingangAuf();
    if (n > 0) console.log(`Eingang aufgeräumt: ${n} Einträge älter als 30 Tage entfernt.`);
  },
};

/** Legt den Job an, wenn in den letzten 24 Stunden keiner angelegt wurde. Liefert true, wenn neu angelegt. */
export async function planeEingangAufraeumen(jetzt: Date = new Date()): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${JOB_EINGANG_AUFRAEUMEN}`}))`;
    const letzter = await tx.job.findFirst({
      where: { typ: JOB_EINGANG_AUFRAEUMEN, erstelltAm: { gt: new Date(jetzt.getTime() - TAG_MS) } },
      select: { id: true },
    });
    if (letzter) return false;
    return (await legeJobAn(tx, JOB_EINGANG_AUFRAEUMEN, { objekt: OBJEKT })).neu;
  });
}
