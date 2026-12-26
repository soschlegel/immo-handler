// Nächste Fälligkeit im Mietkonto (Paket „mietreiter“, Übersicht des Mietverhältnisses): die früheste noch offene Forderung, die heute
// oder später fällig ist, sonst die Miete des nächsten Monats. Gerechnet mit derselben Funktion wie das Konto (`berechneKonto`), nur mit
// späterem Stichtag; Vorauszahlungen des Mieters sind damit berücksichtigt. Nach dem Mietende gibt es keine. Reine Funktion.

import type { KontoGrundlage } from "./forderungen";
import { berechneKonto } from "./konto";
import type { Zahlung } from "./verrechnung";

export function naechsteFaelligkeit(k: { grundlage: KontoGrundlage; zahlungen: readonly Zahlung[] }, heute: Date): { am: Date; offenCent: number } | null {
  // letzter Tag des übernächsten Monats: Dann ist auch dabei, wer den nächsten Monat schon gezahlt hat.
  const stichtag = new Date(Date.UTC(heute.getUTCFullYear(), heute.getUTCMonth() + 3, 0));
  const naechste = berechneKonto(k.grundlage, k.zahlungen, { stichtag, schonfristTage: 0 })
    .posten.filter((p) => p.faelligAm.getTime() >= heute.getTime() && p.offenCent > 0 && !p.erledigt)
    .sort((a, b) => a.faelligAm.getTime() - b.faelligAm.getTime())[0];
  return naechste ? { am: naechste.faelligAm, offenCent: naechste.offenCent } : null;
}
