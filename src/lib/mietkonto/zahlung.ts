// Aufteilung einer Zahlung auf EINEN Monat nach einer Stufe (Paket „mietkonto“). Die Mietzahlung selbst verteilt
// seit der Nacharbeit Monat für Monat (`aufteilung.ts`, Entscheidung des Eigentümers); diese Regel gilt dort je Monat.
// Reine Funktionen, Geld in Cent.
//
// Regeln:
// - Maßgeblich ist die am Zahlungsdatum gültige Stufe (`stufeAm`).
// - Zuerst auf die Kaltmiete (bis zu ihrem Monatsbetrag), der Rest auf die Vorauszahlung (bis zu deren Betrag).
// - Ein Überschuss darüber hinaus zählt als Miete (im Konto als Guthaben bzw. für den nächsten Monat).
// Beispiel: Stufe 800 € + 150 €. Zahlung 950 € → 800 € Miete, 150 € Vorauszahlung; 900 € → 800 € + 100 €;
// 500 € → 500 € Miete; 1.000 € → 850 € Miete, 150 € Vorauszahlung.

import { stufeAm, type Stufe } from "./stufen";

export interface Aufteilung {
  mieteCent: number;
  vorauszahlungCent: number;
}

export function teileMietzahlung(betragCent: number, stufe: Pick<Stufe, "kaltmieteCent" | "nebenkostenVorauszahlungCent"> | null): Aufteilung {
  if (!stufe) return { mieteCent: betragCent, vorauszahlungCent: 0 };
  const miete = Math.min(betragCent, stufe.kaltmieteCent);
  const rest = betragCent - miete;
  const vorauszahlung = Math.min(rest, stufe.nebenkostenVorauszahlungCent ?? 0);
  return { mieteCent: miete + (rest - vorauszahlung), vorauszahlungCent: vorauszahlung };
}

/** Aufteilung nach der am Datum gültigen Stufe. */
export function teileMietzahlungAm(betragCent: number, stufen: readonly Stufe[], datum: Date): Aufteilung {
  return teileMietzahlung(betragCent, stufeAm(stufen, datum));
}
