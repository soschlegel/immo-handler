// Gemeinsame Angaben für die Reiter der Einheit (Seite /wohnungen/[id]): Jede Reiter-Datei lädt nur, was sie zeigt.

import { einheitText } from "@/lib/nutzung";
import type { Akteur } from "@/server/access/regeln";
import type { OrtRechte } from "@/server/access/sicht";
import type { holeWohnung } from "@/server/dienste/wohnungen";

export type Einheit = Awaited<ReturnType<typeof holeWohnung>>;

export interface ReiterAngaben {
  akteur: Akteur;
  w: Einheit;
  rechte: OrtRechte;
  heute: Date;
}

/** „Wohnung“, „Haus“, „Stellplatz“ (Paket „Häuser“). */
export function wasText(w: Einheit): string {
  return einheitText(w.art);
}

/** „Die Wohnung ist“ / „Das Haus ist“ / „Der Stellplatz ist“. */
export function einheitSatzanfang(w: Einheit): string {
  return w.art === "HAUS" ? "Das Haus ist" : w.art === "STELLPLATZ" ? "Der Stellplatz ist" : "Die Wohnung ist";
}
