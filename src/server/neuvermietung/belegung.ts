// Belegung einer Einheit für den frühen Hinweis der Neuvermietung (Paket „gefuehrt“, Regeln in src/lib/neuvermietung/belegung.ts). Ohne Akteur: Rechte
// prüfen die Dienste vorher. In einer Transaktion nutzbar: Abfragen laufen nacheinander.

import { heute } from "@/lib/datum";
import { belegungsHinweis, type BelegungsHinweis } from "@/lib/neuvermietung/belegung";
import type { db, Tx } from "@/server/db";

const ZEITRAUM = { id: true, beginn: true, ende: true } as const;

/** Was einem neuen Mietverhältnis ab diesem Tag im Weg steht; null = nichts bekannt. */
export async function ladeBelegungsHinweis(client: Tx | typeof db, wohnungId: string, ab: Date | null): Promise<BelegungsHinweis | null> {
  const mvs = await client.mietverhaeltnis.findMany({ where: { wohnungId }, select: ZEITRAUM });
  const selbst = await client.selbstnutzung.findMany({ where: { wohnungId }, select: ZEITRAUM });
  return belegungsHinweis([...mvs.map((x) => ({ ...x, art: "mietverhaeltnis" as const })), ...selbst.map((x) => ({ ...x, art: "selbstnutzung" as const }))], ab, heute());
}
