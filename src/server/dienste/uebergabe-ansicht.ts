// Ansicht eines Übergabeprotokolls für die Verwaltung (Druckansicht, Ansicht nach Abschluss). Was sie zeigt, bestimmt
// src/server/uebergabe/ansicht.ts; Mieter: mieterportal-uebergaben.ts.

import type { Akteur } from "@/server/access/regeln";
import { protokollAnsicht, type ProtokollAnsicht } from "@/server/uebergabe/ansicht";
import { holeUebergabeprotokoll } from "./uebergabeprotokolle";

/** Ansicht eines Protokolls für die Verwaltung (ab VIEWER). */
export async function ladeUebergabeAnsicht(akteur: Akteur, id: string): Promise<ProtokollAnsicht> {
  return protokollAnsicht(await holeUebergabeprotokoll(akteur, id));
}
