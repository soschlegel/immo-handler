// Job-Art „gmail-abruf“ und die Einplanung alle 15 Minuten (ruft der Worker regelmäßig auf).

import { db } from "@/server/db";
import { fuehreAbrufAus } from "@/server/gmail/abruf";
import { EndgueltigerFehler, type JobArt } from "../registry";
import { legeJobAn } from "../warteschlange";

export const JOB_GMAIL_ABRUF = "gmail-abruf";

/** Abstand der regelmäßigen Abrufe je Verbindung. */
export const ABRUF_ABSTAND_MS = 15 * 60 * 1000;

export const gmailAbruf: JobArt = {
  async ausfuehren(job) {
    const n = job.nutzlast as { objekt?: unknown } | null;
    if (typeof n?.objekt !== "string") throw new EndgueltigerFehler("Nutzlast ohne Verbindungs-Id.");
    const ausgang = await fuehreAbrufAus(n.objekt);
    if (ausgang.art === "fertig") {
      const e = ausgang.ergebnis;
      console.log(`Gmail-Abruf: ${e.neu} neu, ${e.vorhanden} vorhanden, ${e.anhaengeUebersprungen} Anhänge übersprungen${e.nachrichtenUebersprungen ? `, ${e.nachrichtenUebersprungen} Nachrichten nicht lesbar` : ""}${e.vollstaendig ? "" : ", Rest im nächsten Lauf"}.`);
    } else console.log(`Gmail-Abruf übersprungen: ${ausgang.grund}.`);
  },
};

/**
 * Plant für jede verbundene, nutzbare Verbindung einen Abruf ein, wenn der letzte vor mindestens 15 Minuten
 * angelegt wurde. Ein offener oder laufender Job je Verbindung genügt (legeJobAn legt dann keinen zweiten an).
 */
export async function planeGmailAbrufe(jetzt = new Date()): Promise<number> {
  const verbindungen = await db.gmailVerbindung.findMany({ where: { neuVerbindenNoetig: false }, select: { id: true } });
  let angelegt = 0;
  for (const v of verbindungen) {
    const juengster = await db.job.findFirst({
      where: { typ: JOB_GMAIL_ABRUF, nutzlast: { path: ["objekt"], equals: v.id } },
      orderBy: { erstelltAm: "desc" },
      select: { erstelltAm: true },
    });
    if (juengster && jetzt.getTime() - juengster.erstelltAm.getTime() < ABRUF_ABSTAND_MS) continue;
    const job = await db.$transaction((tx) => legeJobAn(tx, JOB_GMAIL_ABRUF, { objekt: v.id }));
    if (job.neu) angelegt++;
  }
  return angelegt;
}
