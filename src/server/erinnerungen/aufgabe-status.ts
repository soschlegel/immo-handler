// Hinweise zu einer Aufgabe folgen ihrem Status sofort (Paket „startseite“), nicht erst mit dem nächsten Lauf des Workers: „Erledigt“ in „Was steht
// an“ nimmt die Zeile und die Zahl an der Glocke für alle Personen weg, „Rückgängig machen“ bringt sie zurück. In der Transaktion des Statuswechsels.
//
// Zurück kommt nur der Hinweis zum heutigen Termin der Aufgabe; der nächste Abgleich (./abgleich.ts) prüft ihn wie jeden anderen (z. B. gegen die
// gerechnete Frist zum selben Anlass). Lesestand und Mitteilung bleiben, wie sie waren.

import type { AufgabenStatus } from "@/lib/aufgaben";
import { heute } from "@/lib/datum";
import type { Tx } from "@/server/db";

export async function fuehreAufgabenHinweisNachInTx(tx: Tx, aufgabe: { id: string; status: AufgabenStatus; faelligAm: Date | null }, neu: { status: AufgabenStatus; faelligAm: Date | null }): Promise<void> {
  const war = aufgabe.status === "ERLEDIGT";
  const ist = neu.status === "ERLEDIGT";
  if (war === ist) return;
  const zur = { anlass: "aufgabe", bezugId: aufgabe.id };
  if (ist) await tx.erinnerung.updateMany({ where: { ...zur, erledigtAm: null }, data: { erledigtAm: new Date() } });
  else if (neu.faelligAm && neu.faelligAm <= heute()) await tx.erinnerung.updateMany({ where: { ...zur, datum: neu.faelligAm, erledigtAm: { not: null } }, data: { erledigtAm: null } });
}
