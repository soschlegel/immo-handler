// Kaltmiete gegen ortsübliche Vergleichsmiete für den Hinweis „verbilligte Überlassung“ (§ 21 Abs. 2 EStG; Paket
// „steuer“, Regel 4 in `pruefen.ts`). Reine Funktion; die Miete eines früheren Zeitraums kommt aus den Mietstufen
// (`stufeAm`), die Vergleichsmiete aus `src/lib/mietrecht/vergleichsmiete.ts` (wirksame Spanne, Basis, Monatsbetrag).
//
// Regeln:
// 1. Je Mietverhältnis, das das Jahr berührt: Kaltmiete der Stufe, die am letzten Tag des Mietverhältnisses im Jahr
//    gilt (31.12. bzw. Ende). Maßgeblich ist die niedrigste dieser Kaltmieten.
// 2. Vergleichsmiete im Monat = Basis je m² (Mittelwert, ohne Mittelwert Oberwert) × Wohnfläche. Ohne Spanne, ohne
//    Fläche oder ohne Mietverhältnis: null (kein Hinweis, nichts gerechnet).
//    Beispiel: Spanne 9,00–12,00 €/m², Mittel 10,00 €, 60 m² → 600,00 €; Kaltmiete 380,00 € → 63,33 % → Hinweis.

import { stufeAm, type Stufe } from "@/lib/mietkonto/stufen";
import { basisQmCent, monatsbetrag, wirksameSpanne, type Spanne } from "@/lib/mietrecht/vergleichsmiete";
import type { Mietvergleich } from "./pruefen";

export interface MietverhaeltnisImJahr {
  beginn: Date;
  ende: Date | null;
  stufen: readonly Stufe[];
}

export function mietvergleichImJahr(
  jahr: number,
  mvs: readonly MietverhaeltnisImJahr[],
  spannen: { einheit: Spanne | null; objekt: Spanne | null },
  flaecheHundertstelQm: number | null,
): Mietvergleich | null {
  const spanne = wirksameSpanne(spannen.einheit, spannen.objekt);
  if (!spanne || flaecheHundertstelQm === null || flaecheHundertstelQm <= 0) return null;
  const jahresende = Date.UTC(jahr, 11, 31);
  let kalt: number | null = null;
  for (const mv of mvs) {
    if (mv.beginn.getTime() > jahresende || (mv.ende && mv.ende.getUTCFullYear() < jahr)) continue;
    const tag = new Date(Math.min(jahresende, mv.ende ? mv.ende.getTime() : jahresende));
    const s = stufeAm(mv.stufen, tag);
    if (s && (kalt === null || s.kaltmieteCent < kalt)) kalt = s.kaltmieteCent;
  }
  if (kalt === null) return null;
  const basis = basisQmCent(spanne.spanne);
  return { kaltmieteMonatCent: kalt, vergleichMonatCent: monatsbetrag(basis.qmCent, flaecheHundertstelQm), basis: basis.art };
}
