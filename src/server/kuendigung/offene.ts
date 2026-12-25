// Offene Kündigungen eines Mietverhältnisses (Paket „nacharbeit5“): höchstens eine je Seite, siehe Regel 6 in
// src/lib/kuendigung/regeln.ts. Ohne eigene Prüfung der Rechte: Der aufrufende Dienst hat den Ort schon geprüft.

import type { Prisma } from "@/generated/prisma/client";
import type { db, Tx } from "@/server/db";

const AUSWAHL = { id: true, von: true, status: true, datumSchreiben: true, gesetztesEnde: true, vorigesEnde: true, bestaetigtUm: true, vorigesAusAnderer: true } as const satisfies Prisma.KuendigungSelect;
export type OffeneKuendigung = Prisma.KuendigungGetPayload<{ select: typeof AUSWAHL }>;

/** Erfasste und bestätigte Kündigungen, die mit dem frühesten festgehaltenen Ende zuerst. */
export async function ladeOffeneKuendigungen(client: Tx | typeof db, mietverhaeltnisId: string): Promise<OffeneKuendigung[]> {
  return client.kuendigung.findMany({
    where: { mietverhaeltnisId, status: { not: "ZURUECKGENOMMEN" } },
    select: AUSWAHL,
    orderBy: [{ gesetztesEnde: { sort: "asc", nulls: "last" } }, { id: "asc" }],
  });
}

/** Die offene Kündigung der anderen Seite, sonst null. */
export function andereOffene(offene: readonly OffeneKuendigung[], k: { id: string; status: string }): OffeneKuendigung | null {
  return k.status === "ZURUECKGENOMMEN" ? null : (offene.find((x) => x.id !== k.id) ?? null);
}
