// Wirkung eines Kaufs auf den Bestand (Paket „kauf3“): heutiger Bestand gegenüber „mit diesem Kauf“. Reine Funktion.
//
// Regeln (Entscheidung des Agenten, in der Oberfläche als Annahme sichtbar):
// - Bestand = Einheiten mit Status BESTAND im Bereich der Person (Kandidaten nie), mit Eigentümer-Filter nur sein Anteil
//   (zentrale Anteils-Funktionen, Aufteilung auf den Cent ohne Verlust).
// - Miete = Kaltmiete der heute laufenden Mietverhältnisse im Monat. Raten = erfasste Monatsraten der Darlehen,
//   Schulden = erfasste Restschuld, ohne Angabe der Darlehensbetrag (dann gezählt in `ohneRestschuld`).
// - Überschuss vor Steuern = Miete − Raten, ohne Bewirtschaftungskosten: Buchungen der letzten 12 Monate wären
//   unvollständig und ungleichmäßig (Jahresabrechnungen, Nachzahlungen), sie würden den Vergleich verzerren. Auf der
//   Kaufseite gilt dasselbe: Kaltmiete des Szenarios (nur Vermietung) − regelmäßige Monatsrate aller Darlehen.
// - Mit Kauf: Schulden + Summe der Darlehen des Szenarios. Verhältnis Schulden zu Jahreskaltmiete in Hundertsteln
//   (null ohne Miete).

import { anteil } from "./rechnen";
import type { Eingaben, SzenarioNutzung } from "./eingaben";
import type { Ergebnis } from "./typen";

export interface BestandSummen {
  kaltmieteMonatCent: number;
  rateMonatCent: number;
  restschuldCent: number;
  einheiten: number;
  darlehen: number;
  /** Darlehen ohne erfasste Monatsrate (zählen mit 0) */
  ohneRate: number;
  /** Darlehen ohne erfasste Restschuld (zählen mit dem Darlehensbetrag) */
  ohneRestschuld: number;
  /** Name des Eigentümers, wenn gefiltert */
  eigentuemer: string | null;
}

export interface BestandStand {
  kaltmieteMonatCent: number;
  rateMonatCent: number;
  ueberschussMonatCent: number;
  schuldenCent: number;
  /** Schulden / Jahreskaltmiete in Hundertsteln (12,5-fach = 1250); null ohne Miete */
  schuldenFaktorHundertstel: number | null;
}

export interface BestandWirkung {
  heute: BestandStand;
  mitKauf: BestandStand;
  annahme: string;
}

function stand(miete: number, rate: number, schulden: number): BestandStand {
  return {
    kaltmieteMonatCent: miete,
    rateMonatCent: rate,
    ueberschussMonatCent: miete - rate,
    schuldenCent: schulden,
    schuldenFaktorHundertstel: miete > 0 ? anteil(schulden, 100, miete * 12) : null,
  };
}

export function rechneBestandWirkung(b: BestandSummen, eingaben: Eingaben, nutzung: SzenarioNutzung, ergebnis: Ergebnis): BestandWirkung {
  const miete = nutzung === "VERMIETUNG" ? eingaben.vermietung.kaltmieteMonatCent : 0;
  const lucken = [
    b.ohneRate > 0 ? `${b.ohneRate} Darlehen ohne erfasste Rate (mit 0 gezählt)` : null,
    b.ohneRestschuld > 0 ? `${b.ohneRestschuld} Darlehen ohne Restschuld (mit dem Darlehensbetrag gezählt)` : null,
  ].filter(Boolean);
  return {
    heute: stand(b.kaltmieteMonatCent, b.rateMonatCent, b.restschuldCent),
    mitKauf: stand(b.kaltmieteMonatCent + miete, b.rateMonatCent + ergebnis.finanzierung.rateGesamtCent, b.restschuldCent + ergebnis.kosten.darlehenSummeCent),
    annahme:
      `Bestand: ${b.einheiten} Einheiten und ${b.darlehen} erfasste Darlehen in Ihrem Bereich${b.eigentuemer ? `, Anteil von ${b.eigentuemer}` : ""}, ohne Kaufkandidaten. ` +
      "Überschuss = Kaltmiete der laufenden Mietverhältnisse − Monatsraten, ohne Bewirtschaftungskosten und Steuern; mit Kauf zuzüglich Kaltmiete (nur Vermietung), Rate und Darlehen des Szenarios." +
      (lucken.length ? ` Lücken: ${lucken.join("; ")}.` : ""),
  };
}
