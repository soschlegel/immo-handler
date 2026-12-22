// Job „wartung“ (Paket „pflege3“): einmal am Tag alte Jobs löschen und die Ablage mit der Datenbank abgleichen
// (nur zählen, außer `.tmp`-Resten). Der Worker plant ihn neben dem Eingang-Aufräumen ein.

import { db } from "@/server/db";
import { pruefeAblage } from "@/server/wartung/ablage";
import { raeumeJobsAuf } from "@/server/wartung/jobs";
import { raeumeErinnerungenAuf } from "@/server/erinnerungen/aufraeumen";
import { raeumeKontoabgleichAuf } from "@/server/wartung/kontoabgleich";
import type { JobArt } from "../registry";
import { legeJobAn } from "../warteschlange";

export const JOB_WARTUNG = "wartung";
const OBJEKT = "system";
const TAG_MS = 24 * 60 * 60 * 1000;

export const wartung: JobArt = {
  async ausfuehren() {
    const jobs = await raeumeJobsAuf();
    const a = await pruefeAblage();
    const erinnerungen = await raeumeErinnerungenAuf();
    const konto = await raeumeKontoabgleichAuf();
    console.log(`Wartung Kontoabgleich: ${konto.gekuerzt} Umsätze gekürzt, ${konto.verwaist} verwaiste Einträge entfernt.`);
    console.log(
      `Wartung: ${jobs} alte Jobs gelöscht, ${a.tmpGeloescht} .tmp-Reste entfernt; Ablage: ${a.ohneVerweis.anzahl} Dateien ohne Verweis, ${a.ohneDatei.anzahl} Einträge ohne Datei; ${erinnerungen} alte Erinnerungen gelöscht.`,
    );
  },
};

/** Legt den Job an, wenn in den letzten 24 Stunden keiner angelegt wurde. Liefert true, wenn neu angelegt. */
export async function planeWartung(jetzt: Date = new Date()): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${JOB_WARTUNG}`}))`;
    const letzter = await tx.job.findFirst({
      where: { typ: JOB_WARTUNG, erstelltAm: { gt: new Date(jetzt.getTime() - TAG_MS) } },
      select: { id: true },
    });
    if (letzter) return false;
    return (await legeJobAn(tx, JOB_WARTUNG, { objekt: OBJEKT })).neu;
  });
}
