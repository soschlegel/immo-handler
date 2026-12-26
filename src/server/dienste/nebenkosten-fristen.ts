// Fristen der Nebenkostenabrechnung sichtbar machen (Paket „nebenkosten“): „Abrechnung JJJJ für … noch nicht
// versendet – Frist TT.MM.JJJJ“ für Mietverhältnisse im Bestand, die im abgelaufenen Jahr bestanden und eine
// Vorauszahlung schuldeten, ohne versendete oder erledigte Abrechnung dieses Jahres. Nur Anzeige, keine
// Benachrichtigung. Agent: auch ausgezogene Mieter (sie haben ebenso Anspruch auf eine Abrechnung).

import { heute } from "@/lib/datum";
import type { Frist } from "@/lib/nebenkosten/ergebnis";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { ladeOffeneFristen } from "@/server/nebenkosten/fristen";

export interface NebenkostenFrist extends Frist {
  mietverhaeltnisId: string;
  jahr: number;
  mieter: string[];
  wohnung: { id: string; bezeichnung: string; wohnobjekt: string; wohnobjektId: string };
  /** vorhandener Entwurf (nicht versendet) */
  abrechnungId: string | null;
}

/**
 * Offene Abrechnungen des abgelaufenen Jahres (Stichtag: Berliner Kalendertag), in Reihenfolge des Mietbeginns. Paket
 * „steuer“: Die Regel steht an einer Stelle (`src/lib/nebenkosten/fristen.ts`, geladen über
 * `src/server/nebenkosten/fristen.ts`) und gilt auch für die Erinnerung; ein Entwurf mit abweichendem
 * Abrechnungszeitraum bestimmt die Frist. `mietverhaeltnisId`: nur dieses Mietverhältnis.
 */
export async function nebenkostenFristen(akteur: Akteur, stichtag: Date = heute(), mietverhaeltnisId?: string): Promise<NebenkostenFrist[]> {
  verlangeLesen(akteur);
  const fristen = await ladeOffeneFristen(await ladeSicht(akteur), stichtag, mietverhaeltnisId);
  return fristen.map((f) => ({
    frist: f.frist,
    tageBis: f.tageBis,
    ampel: f.ampel,
    mietverhaeltnisId: f.mietverhaeltnisId,
    jahr: f.jahr,
    mieter: f.mieter,
    wohnung: f.wohnung,
    abrechnungId: f.abrechnungId,
  }));
}
