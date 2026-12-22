// Wartung (Paket „pflege3“): Stand des täglichen Abgleichs Ablage ↔ Datenbank für Einstellungen › Automatik
// (nur ADMIN über die Web-Sitzung). Die Prüfung selbst läuft im Worker (src/server/wartung/ablage.ts).

import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { letzteAblagePruefung, type AblagePruefung } from "@/server/wartung/ablage";

/** Letztes Ergebnis des Abgleichs oder null (noch nie geprüft). Nur einfache Werte. */
export async function ablageStand(akteur: Akteur): Promise<AblagePruefung | null> {
  verlangeVerwalten(akteur);
  return letzteAblagePruefung();
}
