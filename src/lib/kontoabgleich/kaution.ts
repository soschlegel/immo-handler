// Kaution im Kontoabgleich (Paket „konto“, Anbindung an das Paket „kaution“). Reine Funktion über die Regeln aus
// `src/lib/kaution/regeln.ts` (Ratenplan, Stand) – keine eigene Raten- oder Standlogik.
//
// Passend für eine Einzahlung ist ein Betrag, der dem offenen Teil der nächsten Rate, einer Folge offener Raten (z. B.
// zwei Raten auf einmal) oder dem ganzen offenen Rest entspricht. Ohne vereinbarte Kaution bzw. bei einer Bürgschaft
// passt nichts. Beispiel: vereinbart 1.500,00 € (Raten 500/500/500), eingezahlt 500,00 € → passend 500,00 € und
// 1.000,00 €.

import { istGeldkaution, kautionsStand, ratenplan, type Bewegung, type KautionAnlage } from "@/lib/kaution/regeln";

export function passendeKautionsBetraege(p: { vereinbartCent: number | null; beginn: Date; anlage: KautionAnlage | null; bewegungen: readonly Bewegung[] }): number[] {
  if (!istGeldkaution(p.anlage)) return [];
  const stand = kautionsStand(p.vereinbartCent, p.bewegungen);
  if (stand.offenCent <= 0) return [];
  const raten = ratenplan(p.vereinbartCent, p.beginn);
  let gedeckt = stand.eingezahltCent;
  const offen: number[] = [];
  for (const r of raten) {
    const teil = Math.min(gedeckt, r.betragCent);
    gedeckt -= teil;
    if (r.betragCent - teil > 0) offen.push(r.betragCent - teil);
  }
  const werte = new Set<number>([stand.offenCent]);
  let summe = 0;
  for (const o of offen) werte.add((summe += o));
  return [...werte].filter((w) => w > 0);
}

/** Guthaben der Kaution (für eine Rückzahlung). */
export function kautionsGuthaben(bewegungen: readonly Bewegung[]): number {
  return kautionsStand(null, bewegungen).guthabenCent;
}
