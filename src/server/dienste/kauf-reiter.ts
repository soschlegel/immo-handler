// Paket „schnell“: Welche Kauf-Reiter ein Wohnobjekt im Bestand zeigt. Kaufrechner, Vorschläge, Besichtigung und
// Unterlagen erscheinen dort nur, wenn es dazu schon Inhalt gibt (meist aus der Zeit als Kaufkandidat); „Zustand“ und
// die Adressen bleiben immer. Gezählt wird nur am Objekt, dessen Einträge die Person lesen darf (wie die Reiter selbst).

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

export interface KaufInhalt {
  rechner: boolean;
  vorschlaege: boolean;
  besichtigung: boolean;
  unterlagen: boolean;
}

/** Gibt es am Objekt Szenarien, Auslesevorschläge, Besichtigungen bzw. Unterlagen? */
export async function kaufInhaltAmObjekt(akteur: Akteur, wohnobjektId: string): Promise<KaufInhalt> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", UNBEKANNT);
  const o = await db.wohnobjekt.findUniqueOrThrow({
    where: { id: wohnobjektId },
    select: { _count: { select: { szenarien: true, auslesevorschlaege: true, besichtigungen: true, unterlagen: true } } },
  });
  return {
    rechner: o._count.szenarien > 0,
    vorschlaege: o._count.auslesevorschlaege > 0,
    besichtigung: o._count.besichtigungen > 0,
    unterlagen: o._count.unterlagen > 0,
  };
}
