// Hinweise auf Aufgaben, die denselben Anlass haben wie ein gerechneter Hinweis (Paket „luecken“): Steht z. B. „Kaution abrechnen“ schon
// als Frist da, entsteht zur Aufgabe der App kein zweiter Hinweis. Welche Aufgabe zu welcher Frist gehört, sagt allein
// `doppelteAufgaben` (src/lib/mietverhaeltnis/offene-punkte.ts), wie in „Was steht an“ am Mietverhältnis.
//
// Maßgeblich sind die gefundenen Hinweise, nicht die Fachregel: Hat die Person den gerechneten Anlass abgeschaltet oder ist er
// vorbei (z. B. die Abrechnungsfrist abgelaufen), steht die Aufgabe wieder da. Für die Wohnungsgeberbestätigung gibt es keinen
// gerechneten Hinweis; ihre Aufgabe bleibt deshalb immer.

import { doppelteAufgaben } from "@/lib/mietverhaeltnis/offene-punkte";
import { zuAnlass, type AufgabenAnlass } from "@/server/dienste/aufgaben-filter";
import { db } from "@/server/db";
import type { Fund } from "./typen";

/** Aufgaben, die denselben Anlass haben wie eine der gefundenen Fristen (auch als Filter der Aufgabenliste, Startseite). */
export function doppelteAnlaesse(funde: readonly Fund[]): AufgabenAnlass[] {
  return funde.flatMap((f) => {
    if (!f.bezugId || (f.anlass !== "kaution-abrechnen" && f.anlass !== "nebenkosten")) return [];
    const anlaesse = doppelteAufgaben({ wohnungsgeberFrist: null, kaution: { nochAbzurechnen: f.anlass === "kaution-abrechnen" }, frist: f.anlass === "nebenkosten" ? { frist: f.datum } : null });
    return anlaesse.map((a) => ({ ...a, mietverhaeltnisId: f.bezugId! }));
  });
}

export async function ohneDoppelteAufgaben(funde: readonly Fund[]): Promise<Fund[]> {
  const aufgabenIds = funde.flatMap((f) => (f.anlass === "aufgabe" && f.bezugId ? [f.bezugId] : []));
  const doppelt = doppelteAnlaesse(funde).map(zuAnlass);
  if (aufgabenIds.length === 0 || doppelt.length === 0) return [...funde];
  const weg = new Set((await db.aufgabe.findMany({ where: { id: { in: aufgabenIds }, OR: doppelt }, select: { id: true } })).map((a) => a.id));
  return funde.filter((f) => f.anlass !== "aufgabe" || !f.bezugId || !weg.has(f.bezugId));
}
