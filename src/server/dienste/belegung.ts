// Belegung einer Einheit (Paket „Häuser“): Mietverhältnisse und Selbstnutzungen derselben Einheit dürfen sich
// nicht überschneiden – weder untereinander noch miteinander. Nur innerhalb einer Transaktion der Dienste aufrufen.

import { formatiereDatum } from "@/lib/datum";
import { findeUeberschneidung, type Zeitraum } from "@/lib/zeitraum";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import type { Tx } from "@/server/db";

const bisText = (ende: Date | null) => (ende ? `bis ${formatiereDatum(ende)}` : "ohne Ende");

/**
 * Sperrt die Einheit für die Dauer der Transaktion (gleichzeitige Anlagen warten aufeinander) und prüft, dass sich
 * `neu` mit keinem anderen Mietverhältnis und keiner anderen Selbstnutzung der Einheit überschneidet. `ohne` nennt
 * den eigenen Eintrag beim Ändern.
 */
export async function pruefeBelegung(
  tx: Tx,
  wohnungId: string,
  neu: Zeitraum,
  ohne: { mietverhaeltnisId?: string; selbstnutzungId?: string } = {},
) {
  const gesperrt = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Wohnung" WHERE id = ${wohnungId} FOR UPDATE`;
  if (gesperrt.length === 0) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
  const auswahl = { where: { wohnungId }, select: { id: true, beginn: true, ende: true } };
  // nacheinander: Eine Transaktion hat nur eine Verbindung (pg 9 lehnt gleichzeitige Abfragen darauf ab)
  const mvs = await tx.mietverhaeltnis.findMany(auswahl);
  const selbst = await tx.selbstnutzung.findMany(auswahl);
  const mv = findeUeberschneidung(mvs, neu, ohne.mietverhaeltnisId);
  if (mv) {
    throw new RegelFehler(
      `Der Zeitraum überschneidet sich mit dem Mietverhältnis ab ${formatiereDatum(mv.beginn)} ${bisText(mv.ende)}.`,
      "beginn",
    );
  }
  const sn = findeUeberschneidung(selbst, neu, ohne.selbstnutzungId);
  if (sn) {
    throw new RegelFehler(
      `Der Zeitraum überschneidet sich mit der Selbstnutzung ab ${formatiereDatum(sn.beginn)} ${bisText(sn.ende)}.`,
      "beginn",
    );
  }
}
