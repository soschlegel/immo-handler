// Nur das Einplanen des Jobs „erinnerungen“ (Ausführung: arten/erinnerungen.ts, im Worker). Getrennt, damit der Eingang der Mieter
// den Lauf anstoßen kann, ohne Abgleich und Versand zu laden.

import { db } from "@/server/db";
import { legeJobAn } from "./warteschlange";

export const JOB_ERINNERUNGEN = "erinnerungen";

/**
 * Lauf sofort statt mit dem nächsten Takt (Paket „nacharbeit6“: vom Mieter gemeldeter Notfall), vor allen wartenden Jobs. Dieselbe
 * Job-Art wie der Takt: Der Worker arbeitet beide nacheinander ab, und was gesendet ist, sendet der nächste Lauf nicht noch
 * einmal. Nach dem Commit des Auslösers aufrufen; wirft nie. Geht es schief, meldet sich der nächste Lauf (≤ 15 Minuten).
 */
export async function planeSofortlauf(objekt: string): Promise<void> {
  try {
    await db.$transaction((tx) => legeJobAn(tx, JOB_ERINNERUNGEN, { objekt }, true));
  } catch (fehler) {
    console.error("Mitteilung zum Notfall nicht eingeplant, der nächste Lauf holt sie nach:", fehler instanceof Error ? fehler.message : fehler);
  }
}
