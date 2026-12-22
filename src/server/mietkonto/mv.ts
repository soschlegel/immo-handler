// Gemeinsames der schreibenden Mietkonto-Dienste (Paket „mietkonto“).

import { RegelFehler, NichtGefundenFehler } from "@/server/access/fehler";
import type { Tx } from "@/server/db";

export const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_KANDIDAT = "Mietverhältnisse an Kaufkandidaten haben kein Mietkonto.";

/** Mietverhältnis eines Wohnobjekts im Bestand (Kaufkandidaten haben kein Mietkonto). */
export async function ladeMvImBestand(tx: Pick<Tx, "mietverhaeltnis">, id: string) {
  const mv = await tx.mietverhaeltnis.findUnique({
    where: { id },
    select: { id: true, wohnungId: true, beginn: true, ende: true, kontoAb: true, wohnung: { select: { wohnobjekt: { select: { status: true } } } } },
  });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  if (mv.wohnung.wohnobjekt.status !== "BESTAND") throw new RegelFehler(MELDUNG_KANDIDAT);
  return mv;
}
