// Anlässe des Pakets „vertrag“: „unterschrift-fehlt“ (erzeugter Mietvertrag ohne vollständig unterschriebenes Exemplar,
// ab 14 Tage nach dem Erzeugen) und der mildere Hinweis „unterschrift-verknuepfen“ (am Mietverhältnis liegt ein später
// abgelegtes Dokument der Kategorie Mietvertrag). Regel: `unterschriftErinnerung` (src/lib/mietvertrag/unterschrift.ts),
// dieselbe wie die Prüfung auf „Einrichten“. Bezug ist der Vertrag (Entwurf), Stichtag der 14. Tag; keine Titel.

import { datumZuEingabe } from "@/lib/datum";
import { unterschriftErinnerung } from "@/lib/mietvertrag/unterschrift";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, undBereich } from "@/server/access/sicht";
import { ladeUnterschriftStaende } from "@/server/mietvertrag/unterschrift-stand";
import type { AnlassDefinition, Fund } from "../typen";

export const unterschriftAnlass: AnlassDefinition = {
  anlaesse: ["unterschrift-fehlt", "unterschrift-verknuepfen"],
  async finde({ sicht, heute }) {
    const staende = await ladeUnterschriftStaende(undBereich({ ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)));
    const funde: Fund[] = [];
    for (const stand of staende.values()) {
      const e = unterschriftErinnerung(stand, heute);
      if (!e) continue;
      const anlass = e.art === "fehlt" ? "unterschrift-fehlt" : "unterschrift-verknuepfen";
      funde.push({ anlass, schluessel: `${anlass}:${e.vertragId}:${datumZuEingabe(e.stichtag)}`, bezugId: e.vertragId, datum: e.stichtag });
    }
    return { funde };
  },
};
