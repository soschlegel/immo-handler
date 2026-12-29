// Rückfrage zum Standwechsel in einem Zug (Paket „gefuehrt“, Regeln in src/lib/interessenten/standwechsel.ts): Text und versteckte Felder für den Dialog
// einer Aktion, die einen Stand voraussetzt. Ohne nötigen Wechsel bleibt beides leer.

import { Meldung } from "@/components/ui/meldung";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { standwechselText, type ZielStand } from "@/lib/interessenten/standwechsel";

export function StandwechselHinweis({ von, ziel }: { von: InteressentStand; ziel: ZielStand | null }) {
  return ziel && <Meldung ton="hinweis">{standwechselText(von, ziel)}</Meldung>;
}

/** Felder, an denen die Server Action den bestätigten Wechsel erkennt. */
export const standwechselFelder = (ziel: ZielStand | null, version: number): Record<string, string> => (ziel ? { standwechsel: ziel, baseVersion: String(version) } : {});
