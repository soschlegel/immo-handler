"use client";

// Derselbe Haken wie in ./felder.ts für Formularseiten mit eigenem Zustand (Kaution abrechnen, Mieterhöhung, Indexanpassung).

import { useState } from "react";
import type { SchreibenArt, UnterschriftWahl } from "@/lib/unterschrift/arten";
import { UNTERSCHRIFT_HINWEIS, unterschriftBeschriftung } from "./felder";

export function useUnterschrift(wahl: UnterschriftWahl | null, art: SchreibenArt) {
  const [an, setAn] = useState(wahl?.vorgaben.includes(art) ?? false);
  return {
    /** Werte für die Server Action */
    werte: { unterschriftsbild: wahl && an ? "ja" : "nein", unterschriftVon: wahl?.eigentuemerId ?? "" },
    haken: wahl && (
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="unterschriftsbild" className="mt-0.5 size-4 shrink-0 accent-akzent" checked={an} onChange={(e) => setAn(e.target.checked)} />
        <span>
          <span className="font-medium">{unterschriftBeschriftung(wahl)}</span>
          <span className="mt-0.5 block text-xs text-gedaempft">{UNTERSCHRIFT_HINWEIS}</span>
        </span>
      </label>
    ),
  };
}
