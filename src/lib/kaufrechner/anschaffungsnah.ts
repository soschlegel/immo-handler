// 15-Prozent-Grenze für anschaffungsnahe Herstellungskosten (§ 6 Abs. 1 Nr. 1a EStG; Paket „kauf3“).
//
// STAND 22.12.2026, an der Quelle nachgelesen (§ 6 Abs. 1 Nr. 1a EStG): 15 % der Anschaffungskosten des Gebäudes,
// innerhalb von drei Jahren nach der Anschaffung, ohne Umsatzsteuer; Erweiterungen und jährlich üblicherweise
// anfallende Erhaltungsarbeiten zählen nicht mit.
//
// Regeln (Überschlag, keine Steuerberatung):
// - Grenze = 15 % der Anschaffungskosten des Gebäudes. Anschaffungskosten des Gebäudes = (Kaufpreis +
//   Kaufnebenkosten) × Gebäudeanteil (1 − Bodenanteil) – die Nebenkosten gehören anteilig dazu (wie die
//   AfA-Bemessung). Stufe 1 rechnete vereinfacht nur mit dem Gebäudeanteil des Kaufpreises und Bruttobeträgen.
// - Maßgeblich sind die Instandsetzungs- und Modernisierungskosten der ersten drei Jahre nach dem Kauf **ohne
//   Umsatzsteuer**: Anfangsinvestition + weitere geplante Ausgaben in den Jahren 2 und 3. Die Beträge im Rechner gelten
//   als brutto; netto = brutto × 100 / 119 (gerundet) als Annahme, umschaltbar „Beträge sind netto“.
// - Über der Grenze (netto > 15 %, exakt ohne Rundung verglichen): die Ausgaben (brutto, ein privater Vermieter zieht
//   keine Vorsteuer) sind Herstellungskosten und gehen in die AfA-Bemessung. Im Rechner erhöht im ersten Jahr nur die
//   Anfangsinvestition die Bemessung; spätere Ausgaben erst ab dem Jahr der Zahlung (nicht gerechnet).
// - Bis zur Grenze: sofort abziehbarer Erhaltungsaufwand im Jahr der Zahlung (auf Wunsch über 2–5 Jahre verteilbar,
//   § 82b EStDV, nicht gerechnet). Option „im ersten Jahr abziehen“ zieht die Anfangsinvestition im steuerlichen
//   Ergebnis des ersten Jahres ab.
// - Ampel: rot = über der Grenze; gelb = ab 90 % der Grenze (knapp); grün = darunter. Abstand = Grenze − geplant
//   (netto; positiv = so viel Spielraum, negativ = so viel darüber), dazu brutto umgerechnet.
// - Nicht berücksichtigt: Erweiterungen (immer Herstellungskosten), jährlich übliche Erhaltungsarbeiten (zählen nicht
//   mit), Änderung bereits ergangener Bescheide, wenn die Grenze erst im dritten Jahr überschritten wird.

import type { Eingaben } from "./eingaben";
import { anteil, bpVon } from "./rechnen";
import type { Gesamtkosten } from "./typen";

export type Ampel = "gruen" | "gelb" | "rot";

export interface Anschaffungsnah {
  /** Anschaffungskosten des Gebäudes (Kaufpreis + Nebenkosten) × Gebäudeanteil */
  anschaffungskostenGebaeudeCent: number;
  grenzeCent: number;
  /** Anfangsinvestition + weitere geplante Ausgaben in den Jahren 2–3, wie eingegeben */
  geplantCent: number;
  geplantNettoCent: number;
  betraegeNetto: boolean;
  ueberschritten: boolean;
  ampel: Ampel;
  /** Grenze − geplant netto (positiv = Spielraum, negativ = darüber) */
  abstandNettoCent: number;
  /** derselbe Abstand brutto (bei „Beträge sind netto“ gleich) */
  abstandCent: number;
}

/** Netto aus brutto mit 19 % Umsatzsteuer (kaufmännisch gerundet). */
export function nettoAusBrutto(bruttoCent: number): number {
  return anteil(bruttoCent, 100, 119);
}

export function bruttoAusNetto(nettoCent: number): number {
  return anteil(nettoCent, 119, 100);
}

/** Grenze = 15 % der Anschaffungskosten des Gebäudes (gerundet; nur Anzeige). Auch für den Steuer-Report. */
export function anschaffungsnaheGrenzeCent(akGebaeudeCent: number): number {
  return anteil(akGebaeudeCent, 15, 100);
}

/** Über der Grenze: netto > 15 % der Anschaffungskosten des Gebäudes, exakt ohne Rundung (Kaufrechner und Steuer-Report). */
export function ueberAnschaffungsnaherGrenze(nettoCent: number, akGebaeudeCent: number): boolean {
  // netto > 15 % von ak  ⇔  netto × 100 > ak × 15
  return nettoCent > 0 && nettoCent * 100 > akGebaeudeCent * 15;
}

export function rechneAnschaffungsnah(eingaben: Eingaben, kosten: Gesamtkosten): Anschaffungsnah {
  const gebaeudeBp = 10_000 - eingaben.kauf.bodenanteilBp;
  const ak = bpVon(kosten.kaufpreisCent + kosten.nebenkosten.summeCent, gebaeudeBp);
  const san = eingaben.sanierung;
  const geplant = kosten.investitionCent + san.weitereDreiJahreCent;
  const netto = san.betraegeNetto ? geplant : nettoAusBrutto(geplant);
  const ueberschritten = ueberAnschaffungsnaherGrenze(netto, ak);
  const grenze = anschaffungsnaheGrenzeCent(ak);
  const knapp = netto * 1000 >= ak * 135; // ≥ 90 % der Grenze
  const abstandNetto = grenze - netto;
  return {
    anschaffungskostenGebaeudeCent: ak,
    grenzeCent: grenze,
    geplantCent: geplant,
    geplantNettoCent: netto,
    betraegeNetto: san.betraegeNetto,
    ueberschritten,
    ampel: ueberschritten ? "rot" : knapp && netto > 0 ? "gelb" : "gruen",
    abstandNettoCent: abstandNetto,
    abstandCent: san.betraegeNetto ? abstandNetto : bruttoAusNetto(abstandNetto),
  };
}

/** Kurzer Text zur Ampel für Oberfläche und PDF. */
export function anschaffungsnahText(a: Anschaffungsnah): string {
  if (a.ueberschritten) {
    return "Über der Grenze: Die Ausgaben der ersten drei Jahre sind anschaffungsnahe Herstellungskosten und wirken nur über die Abschreibung.";
  }
  if (a.ampel === "gelb") {
    return "Knapp unter der Grenze: Erhaltungsaufwand ist im Jahr der Zahlung sofort abziehbar – schon kleine Mehrkosten in den ersten drei Jahren kippen das.";
  }
  return "Unter der Grenze: Erhaltungsaufwand ist im Jahr der Zahlung sofort abziehbar.";
}
