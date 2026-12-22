// Anlass „Frist der Nebenkostenabrechnung“ (Paket „erinnerungen“). Paket „steuer“: auf die Fristen der
// Nebenkostenabrechnung umgestellt (eine Stelle: `src/lib/nebenkosten/fristen.ts`, geladen über
// `src/server/nebenkosten/fristen.ts` – kennt abweichende Abrechnungszeiträume und ausgezogene Mieter). Stufen
// 90/30/7 Tage (`nebenkostenStufe`) und Schlüssel `nebenkosten:<Mietverhältnis>:<Jahr>:<Stufe>` bleiben wie bisher,
// damit schon gemeldete Fristen nicht doppelt erscheinen.

import { nebenkostenStufe, tageBis } from "@/lib/erinnerungen/regeln";
import { ladeOffeneFristen } from "@/server/nebenkosten/fristen";
import type { AnlassDefinition, Fund } from "../typen";

export const nebenkostenfristAnlass: AnlassDefinition = {
  anlaesse: ["nebenkosten"],
  async finde({ sicht, heute }) {
    const fristen = await ladeOffeneFristen(sicht, heute);
    const funde: Fund[] = [];
    for (const f of fristen) {
      const stufe = nebenkostenStufe(tageBis(f.frist, heute));
      if (!stufe) continue;
      funde.push({ anlass: "nebenkosten", schluessel: `nebenkosten:${f.mietverhaeltnisId}:${f.jahr}:${stufe}`, bezugId: f.mietverhaeltnisId, datum: f.frist, daten: { jahr: f.jahr } });
    }
    return { funde };
  },
};
