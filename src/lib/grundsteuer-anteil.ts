// Grundsteuer als Posten einer Nebenkostenabrechnung (Paket „Aufgaben und Verträge“, Nacharbeit): Anteil des
// Jahresbetrags nach Tagen des Abrechnungszeitraums im Kalenderjahr. Reine Funktionen.

const TAG_MS = 24 * 60 * 60 * 1000;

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

export function tageImJahr(jahr: number): number {
  return (Date.UTC(jahr + 1, 0, 1) - Date.UTC(jahr, 0, 1)) / TAG_MS;
}

/**
 * Anteil des Jahresbetrags für den Teil des Zeitraums, der im Kalenderjahr `jahr` liegt: Betrag × Tage / Tage des
 * Jahres, kaufmännisch auf ganze Cent gerundet (halbe Cent aufwärts). Deckt der Zeitraum das ganze Jahr, ist es der
 * volle Betrag. Null, wenn kein Tag des Zeitraums im Jahr liegt.
 */
export function grundsteuerAnteil(jahresbetragCent: number, jahr: number, zeitraum: { von: Date; bis: Date }): GrundsteuerAnteil | null {
  const von = Math.max(zeitraum.von.getTime(), Date.UTC(jahr, 0, 1));
  const bis = Math.min(zeitraum.bis.getTime(), Date.UTC(jahr, 11, 31));
  if (bis < von) return null;
  const tage = Math.round((bis - von) / TAG_MS) + 1;
  const jahrestage = tageImJahr(jahr);
  const voll = tage >= jahrestage;
  const betragCent = voll ? jahresbetragCent : Math.floor((2 * jahresbetragCent * tage + jahrestage) / (2 * jahrestage));
  return { betragCent, tage, jahrestage, voll, schluessel: voll ? "direkt" : `anteilig ${tage}/${jahrestage} Tage` };
}
