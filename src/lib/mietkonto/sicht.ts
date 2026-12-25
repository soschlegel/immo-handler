// Was im Mietkonto ohne Aufklappen zu sehen ist (Paket „nacharbeit8“, Entscheidung des Eigentümers: „Offenes plus die
// letzten drei Monate“). Reine Funktionen über die fertig gerechneten Posten; Saldo und Summen rechnet weiter
// `verrechnung.ts` über alle Posten, hier wird nur die Liste geteilt.
//
// Immer sichtbar ist ein Posten, wenn eines davon gilt:
// - nicht ganz bezahlt (offen oder teilweise), gleich wie alt;
// - noch nicht fällig (auch das Ergebnis einer Abrechnung, auch wenn es schon gedeckt ist);
// - fällig in den letzten SICHTBARE_MONATE Monaten des Kontos (oder danach), egal ob bezahlt. Gezählt werden die Monate
//   mit Miete, nicht Kalendermonate: Bei einem beendeten Mietverhältnis sind es seine letzten drei.
// Alles andere ist ausgeglichen und steht eingeklappt darunter.
//
// Beispiel 1: Jan bis Dez, alles bezahlt → sichtbar Okt, Nov, Dez; eingeklappt „9 Monate bezahlt“.
// Beispiel 2: Jan bis Dez, im März fehlen 50 € → sichtbar März, Okt, Nov, Dez; eingeklappt 8 Monate.

import { euroText } from "@/lib/geld";

export const SICHTBARE_MONATE = 3;
/** So viele ältere Posten stehen nach dem Aufklappen auf einer Seite. */
export const AELTERE_JE_SEITE = 12;
/** So viele Zahlungen stehen ohne Aufklappen da. */
export const SICHTBARE_ZAHLUNGEN = 3;

export interface SichtPosten {
  art: "MIETE" | "ABRECHNUNG" | "ANFANG";
  jahr?: number | null;
  monat0?: number | null;
  faelligAm: Date;
  betragCent: number;
  zustand: "bezahlt" | "teilweise" | "offen";
  faellig: boolean;
  erledigt?: boolean | null;
}

/** Teilt die Posten; die Reihenfolge der Eingabe bleibt in beiden Teilen erhalten. */
export function teilePosten<P extends SichtPosten>(posten: readonly P[]): { sichtbar: P[]; aeltere: P[] } {
  const monate = posten.flatMap((p) => (p.art === "MIETE" && p.jahr != null && p.monat0 != null ? [Date.UTC(p.jahr, p.monat0, 1)] : [])).sort((a, b) => b - a);
  // Höchstens drei Monate: Dann bleibt alles stehen.
  const ab = monate.length > SICHTBARE_MONATE ? monate[SICHTBARE_MONATE - 1] : Number.NEGATIVE_INFINITY;
  const immer = (p: P) => p.zustand !== "bezahlt" || !p.faellig || p.faelligAm.getTime() >= ab;
  return { sichtbar: posten.filter(immer), aeltere: posten.filter((p) => !immer(p)) };
}

/** „9 Monate“, „9 Monate, 1 Abrechnung“ */
export function mengeText(posten: readonly SichtPosten[]): string {
  const zahl = (art: SichtPosten["art"]) => posten.filter((p) => p.art === art).length;
  const teil = (n: number, eins: string, mehrere: string) => (n === 0 ? [] : [`${n} ${n === 1 ? eins : mehrere}`]);
  return [...teil(zahl("MIETE"), "Monat", "Monate"), ...teil(zahl("ABRECHNUNG"), "Abrechnung", "Abrechnungen"), ...teil(zahl("ANFANG"), "Übertrag", "Überträge")].join(", ");
}

/** „9 Monate bezahlt, zusammen 5.850,00 €“; eine erledigte Abrechnung gilt als ausgeglichen, auch ohne gebuchte Zahlung. */
export function aeltereText(aeltere: readonly SichtPosten[]): string {
  const summe = aeltere.reduce((n, p) => n + p.betragCent, 0);
  return `${mengeText(aeltere)} ${aeltere.some((p) => p.erledigt) ? "bezahlt oder erledigt" : "bezahlt"}, zusammen ${euroText(summe)}`;
}

/** Liste in Seiten zu `groesse` Einträgen */
export function inSeiten<T>(liste: readonly T[], groesse = AELTERE_JE_SEITE): T[][] {
  return Array.from({ length: Math.ceil(liste.length / groesse) }, (_, i) => liste.slice(i * groesse, (i + 1) * groesse));
}
