// Kennzahlen bei Eigennutzung.
//
// Regeln:
// - Belastung/Monat = durchschnittliche Rate im ersten Jahr (Zinsen + regelmäßige Tilgung der Monate 1–12, / 12,
//   gerundet) + laufende Kosten. Mehrbelastung = Belastung − ersparte Miete (positiv = mehr als bisher).
// - Getilgt nach 10/20 Jahren = Darlehenssumme − Restschuld nach Monat 120/240 (inkl. Sondertilgung), ohne
//   Wertsteigerung und ohne Eigenkapital.
// - Keine AfA und kein Abzug von Schuldzinsen (privat genutzt); § 35a EStG nur als Text in den Annahmen.

import type { Eingaben } from "./eingaben";
import { type DarlehenLauf, restschuldSummeNach } from "./darlehen";
import type { Eigennutzung, Finanzierung } from "./typen";

export function rechneEigennutzung(eingaben: Eingaben, finanzierung: Finanzierung, laeufe: DarlehenLauf[]): Eigennutzung {
  const e = eingaben.eigennutzung;
  const summe = laeufe.reduce((a, l) => a + l.ergebnis.betragCent, 0);
  const belastung = finanzierung.rateJahr1MonatCent + e.kostenMonatCent;
  return {
    belastungMonatCent: belastung,
    ersparteMieteMonatCent: e.ersparteMieteMonatCent,
    mehrbelastungMonatCent: belastung - e.ersparteMieteMonatCent,
    getilgt10JahreCent: summe - restschuldSummeNach(laeufe, 120),
    getilgt20JahreCent: summe - restschuldSummeNach(laeufe, 240),
  };
}
