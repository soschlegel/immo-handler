// Abgelaufene Zähler für Anmeldeversuche löschen (Paket „luecken2“), jede Minute im Worker. Das Fenster ist dasselbe wie in der
// Datenbank-Funktion `zaehle_anmeldeversuch`, gemessen mit der Uhr der Datenbank. `SKIP LOCKED`: Eine gesperrte Zeile (auch eine, die ein
// übernommenes Mieter-Image festhält) hält den Worker nicht auf.

import { db } from "@/server/db";

export function raeumeAnmeldeversucheAuf(): Promise<number> {
  return db.$executeRaw`
    DELETE FROM "Anmeldeversuch" WHERE (bereich, schluessel) IN (
      SELECT bereich, schluessel FROM "Anmeldeversuch"
      WHERE beginn <= (clock_timestamp() AT TIME ZONE 'UTC') - interval '15 minutes'
      FOR UPDATE SKIP LOCKED)`;
}
