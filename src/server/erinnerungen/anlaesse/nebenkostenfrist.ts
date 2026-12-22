// Anlass „Frist der Nebenkostenabrechnung“ (Paket „erinnerungen“). Regel in src/lib/erinnerungen/nebenkostenfrist.ts;
// diese Datei lädt nur. Nach dem Zusammenführen mit dem Paket „nebenkosten“ hier auf dessen Fristfunktion umstellen.

import { abrechnungsFrist, brauchtAbrechnung } from "@/lib/erinnerungen/nebenkostenfrist";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import type { AnlassDefinition, Fund } from "../typen";

export const nebenkostenfristAnlass: AnlassDefinition = {
  anlaesse: ["nebenkosten"],
  async finde({ sicht, heute }) {
    const { jahr, frist, stufe } = abrechnungsFrist(heute);
    if (!stufe) return { funde: [] };
    const mvs = await db.mietverhaeltnis.findMany({
      where: undBereich(
        {
          ...BESTAND_AN_WOHNUNG,
          beginn: { lte: new Date(Date.UTC(jahr, 11, 31)) },
          OR: [{ ende: null }, { ende: { gte: new Date(Date.UTC(jahr, 0, 1)) } }],
          abrechnungen: { none: { art: "NEBENKOSTEN" as const, jahr, status: { in: ["VERSENDET" as const, "ERLEDIGT" as const] } } },
        },
        anWohnungBedingung(sicht),
      ),
      select: { id: true, beginn: true, ende: true, mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } } },
    });
    return {
      funde: mvs
        .filter((mv) => brauchtAbrechnung({ ...mv, stufen: mv.mietstufen }, jahr))
        .map((mv): Fund => ({ anlass: "nebenkosten", schluessel: `nebenkosten:${mv.id}:${jahr}:${stufe}`, bezugId: mv.id, datum: frist, daten: { jahr } })),
    };
  },
};
