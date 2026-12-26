// Gemeinsame Angaben für die Reiter des Wohnobjekts (Paket „objektseite“): Jede Reiter-Datei lädt nur, was sie zeigt.

import type { Akteur } from "@/server/access/regeln";
import type { OrtRechte } from "@/server/access/sicht";
import type { holeWohnobjekt } from "@/server/dienste/wohnobjekte";

export type Objekt = Awaited<ReturnType<typeof holeWohnobjekt>>;

export interface ObjektAngaben {
  akteur: Akteur;
  objekt: Objekt;
  rechte: OrtRechte;
  /** Einträge am Objekt lesbar; sonst sieht die Person nur einzelne Einheiten (Hülle) */
  eintraege: boolean;
}
