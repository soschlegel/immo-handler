import { aufgabenOptionen } from "@/components/aufgaben/felder";
import { istAktuell } from "@/lib/zeitraum";
import type { AufgabenAuswahl } from "@/server/dienste/aufgaben";
import type { SchadenOptionen } from "./schaden-dialog";

/** Orte und Mietverhältnisse für den Dialog (dieselbe Auswahl wie bei Aufgaben). */
export function schadenOptionen(a: AufgabenAuswahl, heute: Date): SchadenOptionen {
  const { orte, mvs } = aufgabenOptionen(a);
  return { orte, mvs, laufend: Object.fromEntries(a.mvs.filter((m) => istAktuell(m, heute)).map((m) => [m.wohnungId, m.id])) };
}
