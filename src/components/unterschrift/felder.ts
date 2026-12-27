// Haken „Unterschriftsbild einsetzen“ in den Dialogen der Schreiben (Paket „unterschrift“). Er erscheint nur, wenn die Art des Schreibens das
// Bild tragen darf und eines einsetzbar ist (`holeUnterschriftWahl`); vorbelegt ist er nach den Vorgaben am Eigentümer.

import type { FeldDefinition } from "@/components/formular/typen";
import { bildErlaubt, type UnterschriftWahl } from "@/lib/unterschrift/arten";

export const UNTERSCHRIFT_HINWEIS = "Das hinterlegte Bild steht über dem Namen. Es ersetzt keine eigenhändige Unterschrift.";
export const unterschriftBeschriftung = (w: UnterschriftWahl) => `Unterschriftsbild von ${w.name} einsetzen`;

/** Feld, Wert und verstecktes Feld für einen `FormularDialog`; ohne Wahl leer. */
export function unterschriftTeile(wahl: UnterschriftWahl | null, art: string): { felder: FeldDefinition[]; werte: Record<string, string>; versteckt: Record<string, string> } {
  if (!wahl || !bildErlaubt(art)) return { felder: [], werte: {}, versteckt: {} };
  return {
    felder: [{ name: "unterschriftsbild", beschriftung: unterschriftBeschriftung(wahl), typ: "schalter", breit: true, hinweis: UNTERSCHRIFT_HINWEIS }],
    werte: { unterschriftsbild: wahl.vorgaben.includes(art) ? "ja" : "nein" },
    versteckt: { unterschriftVon: wahl.eigentuemerId },
  };
}
