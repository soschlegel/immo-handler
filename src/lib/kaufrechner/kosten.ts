// Gesamtkosten des Kaufs und Anpassung von Darlehen 1 an die Finanzierungslücke.
//
// Regeln:
// - Grunderwerbsteuer = Kaufpreis × Satz; Satz aus dem Szenario oder (null) Vorgabe des Bundeslands
//   (`grunderwerbsteuerVorgabeBp`, unbekanntes Bundesland → höchster üblicher Satz).
// - Notar/Grundbuch und Makler je Kaufpreis × Satz; jeder Posten sofort auf den Cent gerundet.
// - Nebenkosten = Grunderwerbsteuer + Notar/Grundbuch + Makler + sonstige Kosten.
// - Gesamt = Kaufpreis + Nebenkosten + Anfangsinvestition. Eigenkapitalquote = EK / Gesamt (null bei 0).
// - Differenz = EK + Summe Darlehen − Gesamt (> 0 Überdeckung, < 0 Lücke).
// - `passeDarlehen1An`: Betrag von Darlehen 1 = Gesamt − EK − übrige Darlehen, nicht unter 0 und nicht über
//   `MAX_BETRAG_CENT`; ohne Darlehen wird eines mit Vorgaben angelegt. Eine feste Rate bleibt unverändert.

import { type Eingaben, MAX_BETRAG_CENT, neuesDarlehen, type ObjektRahmen } from "./eingaben";
import { grunderwerbsteuerVorgabeBp } from "./grunderwerbsteuer";
import { bpVon, verhaeltnisBp } from "./rechnen";
import type { Gesamtkosten } from "./typen";

export function rechneKosten(eingaben: Eingaben, rahmen: ObjektRahmen): Gesamtkosten {
  const kauf = eingaben.kauf;
  const kaufpreis = kauf.kaufpreisCent;
  const vorgabe = kauf.grunderwerbsteuerBp === null;
  const grestBp = kauf.grunderwerbsteuerBp ?? grunderwerbsteuerVorgabeBp(rahmen.bundesland);
  const grunderwerbsteuer = bpVon(kaufpreis, grestBp);
  const notar = bpVon(kaufpreis, kauf.notarGrundbuchBp);
  const makler = bpVon(kaufpreis, kauf.maklerBp);
  const nebenkosten = grunderwerbsteuer + notar + makler + kauf.sonstigeCent;
  const gesamt = kaufpreis + nebenkosten + kauf.investitionCent;
  const eigenkapital = eingaben.finanzierung.eigenkapitalCent;
  const darlehenSumme = eingaben.finanzierung.darlehen.reduce((a, d) => a + d.betragCent, 0);
  return {
    kaufpreisCent: kaufpreis,
    nebenkosten: {
      grunderwerbsteuerBp: grestBp,
      grunderwerbsteuerVorgabe: vorgabe,
      grunderwerbsteuerCent: grunderwerbsteuer,
      notarGrundbuchCent: notar,
      maklerCent: makler,
      sonstigeCent: kauf.sonstigeCent,
      summeCent: nebenkosten,
    },
    investitionCent: kauf.investitionCent,
    gesamtCent: gesamt,
    eigenkapitalCent: eigenkapital,
    darlehenSummeCent: darlehenSumme,
    eigenkapitalquoteBp: verhaeltnisBp(eigenkapital, gesamt),
    differenzCent: eigenkapital + darlehenSumme - gesamt,
  };
}

/** Setzt Darlehen 1 so, dass Eigenkapital + Darlehen = Gesamtkosten (nicht unter 0). */
export function passeDarlehen1An(eingaben: Eingaben, rahmen: ObjektRahmen): Eingaben {
  const gesamt = rechneKosten(eingaben, rahmen).gesamtCent;
  const [erstes, ...weitere] = eingaben.finanzierung.darlehen;
  const uebrige = weitere.reduce((a, d) => a + d.betragCent, 0);
  const betrag = Math.min(MAX_BETRAG_CENT, Math.max(0, gesamt - eingaben.finanzierung.eigenkapitalCent - uebrige));
  const darlehen1 = erstes ? { ...erstes, betragCent: betrag } : neuesDarlehen({ betragCent: betrag });
  return {
    ...eingaben,
    finanzierung: { ...eingaben.finanzierung, darlehen: [darlehen1, ...weitere] },
  };
}
