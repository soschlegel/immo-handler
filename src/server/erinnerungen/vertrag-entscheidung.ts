// Hinweise zum Kündigungstermin folgen der Entscheidung am Vertrag sofort (Paket „weiterlaufen“, Muster ./aufgabe-status.ts): „Soll weiterlaufen“
// und „Diesmal nicht kündigen“ nehmen Zeile und Zahl an der Glocke für alle Personen weg, „Rückgängig machen“ bringt sie zurück. In der Transaktion
// der Änderung. Ob Handlungsbedarf besteht, sagt nur `vertragsStand` (src/lib/vertraege.ts).
//
// Zurück kommt nur der Hinweis zum heutigen Kündigungstermin; der nächste Abgleich (./abgleich.ts) prüft ihn wie jeden anderen und holt ihn auch
// dann zurück, wenn hier keiner lag (`wiederbeleben`).

import { heute as heuteBerechnen } from "@/lib/datum";
import { vertragsStand, type VertragsEntscheidungen, type VertragsLaufzeit } from "@/lib/vertraege";
import type { Tx } from "@/server/db";

type Angaben = VertragsLaufzeit & VertragsEntscheidungen;

export async function fuehreVertragsHinweisNachInTx(tx: Tx, id: string, alt: Angaben, neu: Angaben): Promise<void> {
  const heute = heuteBerechnen();
  const war = vertragsStand(alt, heute);
  const ist = vertragsStand(neu, heute);
  const zur = { anlass: "vertrag", bezugId: id };
  if (!ist.handeln) await tx.erinnerung.updateMany({ where: { ...zur, erledigtAm: null }, data: { erledigtAm: new Date() } });
  else if (!war.handeln) await tx.erinnerung.updateMany({ where: { ...zur, datum: ist.kuendigungBis!, erledigtAm: { not: null } }, data: { erledigtAm: null } });
}
