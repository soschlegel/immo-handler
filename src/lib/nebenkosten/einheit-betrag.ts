// Betrag der Einheit im ganzen Abrechnungszeitraum je Posten (Paket „schreiben2“, Spalte „Wohnung im Jahr“ und Vorschlag der
// neuen Vorauszahlung). Reine Funktionen in Cent.
//
// Regeln:
// 1. Kandidaten der Reihe nach: der gespeicherte Betrag der Einheit, dann Gesamtbetrag × Anteil der Einheit.
// 2. Ein Kandidat gilt nur, wenn er zum Betrag des Mieters passt (Kandidat × Zeitanteil = Betrag, höchstens 2 Cent Rundung);
//    ohne Zeitanteil oder bei Zeitanteil 0 gilt er ungeprüft.
// 3. Passt keiner (z. B. von Hand geänderter Betrag), ist der Betrag der Einheit unbekannt (null) – nichts wird geraten.
//
// Beispiel: Gesamt 12.000,00 €, Anteil 50/1.200, Mietzeit 306/365 → 500,00 € für die Wohnung, 419,18 € für den Mieter.

import type { Bruch } from "./schluessel";
import { anteilCent } from "./teilen";

/** Brüche können Dezimalzahlen sein (Anteile aus der Hausgeldabrechnung): auf Tausendstel gerundet ganzzahlig machen. */
export const ganz = (x: number) => Math.round(x * 1000);

export function einheitBetrag(p: { betragCent: number; gesamtbetragCent: number | null; einheitBetragCent?: number | null; anteil: Bruch | null; zeit: Bruch | null }): number | null {
  const passt = (cent: number) =>
    !p.zeit || p.zeit.nenner <= 0 || p.zeit.zaehler <= 0 || Math.abs(anteilCent(cent, ganz(p.zeit.zaehler), ganz(p.zeit.nenner)) - p.betragCent) <= 2;
  if (typeof p.einheitBetragCent === "number" && passt(p.einheitBetragCent)) return p.einheitBetragCent;
  if (p.gesamtbetragCent !== null && p.anteil && p.anteil.nenner > 0) {
    const cent = anteilCent(p.gesamtbetragCent, ganz(p.anteil.zaehler), ganz(p.anteil.nenner));
    if (passt(cent)) return cent;
  }
  return null;
}
