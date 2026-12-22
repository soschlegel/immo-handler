// Soll der Nebenkosten-Vorauszahlungen in einem Abrechnungszeitraum (Paket „mietkonto“): aus den Mietstufen statt
// aus der heutigen Vorauszahlung, damit eine Abrechnung für ein früheres Jahr die damals gültige Vorauszahlung nimmt.
// Reine Funktion, Geld in Cent, Kalendertage um 00:00 UTC.
//
// Regeln:
// - Es zählt jeder Tag, an dem Zeitraum und Mietverhältnis zugleich laufen; je Kalendermonat taggenau nach der an
//   jedem Tag gültigen Stufe (`monatsSoll`), kaufmännisch gerundet. Ganze Monate mit einer Stufe ergeben genau deren
//   Vorauszahlung (Beispiel: 2025 mit 150 € bis Juni und 180 € ab Juli → 6 × 150 € + 6 × 180 € = 1.980 €).
// - Eine Monats-Anpassung des Mietkontos ersetzt die Vorauszahlung dieses Monats; liegt der Monat nur teilweise im
//   Zeitraum, zählt sie anteilig nach Tagen.

import { rundeDiv } from "@/lib/kaufrechner/rechnen";
import type { Anpassung } from "./forderungen";
import { monatSchluessel, monatsSoll, type Laufzeit, type Stufe } from "./stufen";

export function vorauszahlungenSoll(
  laufzeit: Laufzeit,
  stufen: readonly Stufe[],
  anpassungen: readonly Pick<Anpassung, "monat" | "nebenkostenVorauszahlungCent">[],
  zeitraum: { von: Date; bis: Date },
): number {
  const beginn = new Date(Math.max(laufzeit.beginn.getTime(), zeitraum.von.getTime()));
  const endeMs = Math.min(laufzeit.ende?.getTime() ?? Number.POSITIVE_INFINITY, zeitraum.bis.getTime());
  if (endeMs < beginn.getTime()) return 0;
  const ende = new Date(endeMs);
  const anp = new Map(anpassungen.map((a) => [monatSchluessel(a.monat.getUTCFullYear(), a.monat.getUTCMonth()), a]));
  let summe = 0;
  let jahr = beginn.getUTCFullYear();
  let monat0 = beginn.getUTCMonth();
  for (let i = 0; i < 2400 && Date.UTC(jahr, monat0, 1) <= endeMs; i++) {
    const soll = monatsSoll({ beginn, ende }, stufen, jahr, monat0);
    if (soll) {
      const a = anp.get(monatSchluessel(jahr, monat0));
      summe += a ? rundeDiv(a.nebenkostenVorauszahlungCent * soll.tage, soll.monatstage) : soll.nebenkostenCent;
    }
    monat0++;
    if (monat0 > 11) {
      monat0 = 0;
      jahr++;
    }
  }
  return summe;
}
