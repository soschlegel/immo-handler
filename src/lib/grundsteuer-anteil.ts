// Grundsteuer als Posten einer Nebenkostenabrechnung (Paket „Aufgaben und Verträge“, Nacharbeit): Anteil des
// Jahresbetrags nach Tagen des Abrechnungszeitraums im Kalenderjahr. Reine Funktionen.

import { tageImJahr } from "./datum";
import { anteiligCent, tageImJahrVon } from "./nutzung";

export const GRUNDSTEUER_BEZEICHNUNG = "Grundsteuer";

export interface GrundsteuerAnteil {
  betragCent: number;
  /** Tage des Abrechnungszeitraums im Jahr (Beginn und Ende zählen mit). */
  tage: number;
  /** 365 bzw. 366 im Schaltjahr. */
  jahrestage: number;
  voll: boolean;
  /** Umlageschlüssel des Postens: „direkt“ oder „anteilig 184/365 Tage“. */
  schluessel: string;
}

export { tageImJahr };

/**
 * Anteil des Jahresbetrags für den Teil des Zeitraums, der im Kalenderjahr `jahr` liegt: Betrag × Tage / Tage des
 * Jahres, kaufmännisch auf ganze Cent gerundet (halbe Cent aufwärts). Deckt der Zeitraum das ganze Jahr, ist es der
 * volle Betrag. Null, wenn kein Tag des Zeitraums im Jahr liegt.
 */
export function grundsteuerAnteil(jahresbetragCent: number, jahr: number, zeitraum: { von: Date; bis: Date }): GrundsteuerAnteil | null {
  // Dieselbe Tages- und Rundungsregel wie die Selbstnutzung (`nutzung.ts`); Beträge sind hier nie negativ.
  const tage = tageImJahrVon({ beginn: zeitraum.von, ende: zeitraum.bis }, jahr);
  if (tage === 0) return null;
  const jahrestage = tageImJahr(jahr);
  const voll = tage >= jahrestage;
  const betragCent = anteiligCent(jahresbetragCent, { tage, jahrestage });
  return { betragCent, tage, jahrestage, voll, schluessel: voll ? "direkt" : `anteilig ${tage}/${jahrestage} Tage` };
}
