"use client";

// Derselbe Haken wie in ./felder.ts für Formularseiten mit eigenem Zustand (Kaution abrechnen, Mieterhöhung, Indexanpassung, Mietvertrag).

import { useState } from "react";
import type { EinsetzbareArt, UnterschriftWahl } from "@/lib/unterschrift/arten";
import { UNTERSCHRIFT_HINWEIS, unterschriftBeschriftung } from "./felder";

/** `texte` ersetzt Beschriftung und Hinweis (Mietvertrag); ohne einstellbare Vorgabe ist der Haken am Anfang immer aus. */
export function useUnterschrift(wahl: UnterschriftWahl | null, art: EinsetzbareArt, texte?: { beschriftung: string; hinweis: string }) {
  const [an, setAn] = useState(wahl?.vorgaben.some((v) => v === art) ?? false);
  return {
    /** Haken herausnehmen, z. B. wenn die Rückfrage neu aufgeht */
    leere: () => setAn(false),
    /** Werte für die Server Action */
    werte: { unterschriftsbild: wahl && an ? "ja" : "nein", unterschriftVon: wahl?.eigentuemerId ?? "" },
    haken: wahl && (
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="unterschriftsbild" className="mt-0.5 size-4 shrink-0 accent-akzent" checked={an} onChange={(e) => setAn(e.target.checked)} />
        <span>
          <span className="font-medium">{texte?.beschriftung ?? unterschriftBeschriftung(wahl)}</span>
          <span className="mt-0.5 block text-xs text-gedaempft">{texte?.hinweis ?? UNTERSCHRIFT_HINWEIS}</span>
        </span>
      </label>
    ),
  };
}
