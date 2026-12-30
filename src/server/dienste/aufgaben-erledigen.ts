// Aufgaben, die die App zum Einzug und Auszug selbst angelegt hat, erledigen, sobald ihr Anlass erfüllt ist (Paket „luecken“). In der
// Transaktion des Aufrufers, der Ort und Recht geprüft hat; je Aufgabe ein Eintrag im AuditLog. Der Hinweis zur Aufgabe geht mit (Paket „luecken3“).
//
// Regeln:
// - Nur Aufgaben mit dem Kennzeichen der App (`einzugSchritt`, `auszugSchritt`) an diesem Mietverhältnis, die seit dem Anlegen niemand
//   geändert hat (Version 1). Was ein Mensch angelegt oder angefasst hat (auch nur den Status), bleibt, wie es ist.
// - Es gibt keinen Rückweg: Wird der Anlass zurückgenommen, bleibt die Aufgabe erledigt; „Was steht an“ zeigt dann die gerechnete Frist.

import { heute } from "@/lib/datum";
import type { AuszugSchritt } from "@/lib/kuendigung/aufgaben";
import { WGB_SCHRITT } from "@/lib/wohnungsgeber/regeln";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import type { Tx } from "@/server/db";
import { fuehreAufgabenHinweisNachInTx } from "@/server/erinnerungen/aufgabe-status";

export type AppSchritt = { einzugSchritt: typeof WGB_SCHRITT } | { auszugSchritt: AuszugSchritt };

/** Liefert die Zahl der erledigten Aufgaben. */
export async function erledigeAppAufgabenInTx(tx: Tx, akteur: Akteur, mietverhaeltnisId: string, schritte: readonly AppSchritt[]): Promise<number> {
  const offen = await tx.aufgabe.findMany({
    where: { mietverhaeltnisId, version: 1, status: { not: "ERLEDIGT" }, OR: [...schritte] },
    select: { id: true, status: true, faelligAm: true, einzugSchritt: true, auszugSchritt: true },
    orderBy: { id: "asc" },
  });
  let erledigt = 0;
  for (const a of offen) {
    const { count } = await tx.aufgabe.updateMany({ where: { id: a.id, version: 1 }, data: { status: "ERLEDIGT", erledigtAm: heute(), version: { increment: 1 } } });
    if (count === 0) continue;
    erledigt++;
    await fuehreAufgabenHinweisNachInTx(tx, a, { status: "ERLEDIGT", faelligAm: a.faelligAm });
    await auditEintrag(tx, akteur, "status", "Aufgabe", a.id, { von: a.status, nach: "ERLEDIGT", automatisch: true, anlass: a.einzugSchritt ?? a.auszugSchritt });
  }
  return erledigt;
}
