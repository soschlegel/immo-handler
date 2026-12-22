// Verrechnung des Mietkontos (Paket „mietkonto“): Zahlungen gegen Forderungen. Reine Funktionen, Geld in Cent,
// Kalendertage um 00:00 UTC.
//
// Regeln:
// - Ein Saldo je Mietverhältnis, gerechnet aus zwei Töpfen:
//   * Abrechnungstopf: Buchungen der Kategorie Nebenkostenabrechnung (Einnahme = Nachzahlung des Mieters positiv,
//     Ausgabe = Erstattung an den Mieter negativ). Er bedient die Ergebnisse der Nebenkostenabrechnungen der Reihe
//     nach (älteste Fälligkeit zuerst): eine Nachzahlung bis zu ihrer Höhe, ein Guthaben mit Erstattungen bis zu
//     seiner Höhe. Was übrig bleibt, geht in den Mietetopf.
//   * Mietetopf: alle übrigen Zahlungen (Miete, Vorauszahlung), Anfangsguthaben, Guthaben versendeter Abrechnungen
//     (soweit nicht erstattet) und der Rest des Abrechnungstopfs. Er wird automatisch auf die Monats- und
//     Übertragsforderungen verteilt, älteste Fälligkeit zuerst – unabhängig vom Zahlungsdatum (eine Zahlung vor
//     Fälligkeit deckt die nächste Forderung; keine Zuordnung von Hand). Eine Nachzahlung aus einer Abrechnung
//     bedient er nicht: sie wird nur mit Buchungen der Kategorie Nebenkostenabrechnung bezahlt.
// - „Erledigt“ gilt als ausgeglichen (Entscheidung des Eigentümers): Eine erledigte Abrechnung nimmt aus dem
//   Abrechnungstopf genau den Teil, den sie deckt, und setzt ihren Rest auf null. Sie erscheint als beglichen und
//   wirkt nie auf Saldo oder Rückstand – gleich ob, wie viel oder keine Zahlung dazu gebucht ist.
//   Beispiele (erledigt): Nachzahlung 300 € ohne Buchung → beglichen, Saldo ±0; mit Buchung 300 € → ±0; mit Buchung
//   100 € → ±0 (die 100 € gelten als ihre Zahlung). Guthaben 80 € ohne Erstattung → ±0; mit Erstattung 80 € → ±0.
//   Erst eine Erstattung über das Guthaben hinaus (100 € bei 80 €) ergibt −20 € – nur im Saldo, nicht als Rückstand.
//   Zum Vergleich „versendet“: Nachzahlung 300 €, Buchung 100 € → 200 € offen; Guthaben 80 € ohne Erstattung → +80 €.
// - Je Forderung: bezahlt (nichts offen), teilweise oder offen. Fällig ab dem Fälligkeitstag; rückständig erst nach
//   der Schonfrist, also wenn Stichtag > Fälligkeit + Schonfrist (Tage). Forderungen mit 0 € gelten als bezahlt.
// - Saldo = gezählte Zahlungen + Gutschriften − Forderungen bis zum Stichtag-Monat (erledigte Abrechnungen samt
//   ihren Zahlungen ausgenommen); negativ = der Mieter schuldet, positiv = Guthaben. Darin stecken auch noch nicht
//   fällige Forderungen (`nichtFaelligCent`).
// - Rückstand = Summe der offenen Beträge rückständiger Forderungen; „seit“ = Fälligkeit der ältesten davon. Ist der
//   Mietetopf negativ (mehr erstattet als gutgeschrieben), zählt der Fehlbetrag nur zum Saldo, nicht zum Rückstand
//   (Entscheidung des Eigentümers).
//
// Beispiel: Miete 1.000 € fällig am 06.01.2026, 1.000 € fällig am 04.02.2026; gezahlt 1.500 € am 05.01. → Januar
// bezahlt, Februar teilweise (500 € offen), Saldo −500 €; rückständig ab dem 12.02. (Schonfrist 7 Tage): 500 € seit
// 04.02.

import { TAG_MS } from "@/lib/datum";
import type { Forderung, Gutschrift } from "./forderungen";
import { sortiereForderungen } from "./forderungen";

export interface Zahlung {
  datum: Date;
  /** positiv = vom Mieter, negativ = Erstattung an den Mieter */
  betragCent: number;
  /** Buchung der Kategorie Nebenkostenabrechnung (Abrechnungstopf) */
  abrechnung?: boolean;
}

export type Zustand = "bezahlt" | "teilweise" | "offen";

export interface Posten extends Forderung {
  gezahltCent: number;
  offenCent: number;
  zustand: Zustand;
  faellig: boolean;
  rueckstaendig: boolean;
}

export interface Kontostand {
  posten: Posten[];
  sollCent: number;
  gezahltCent: number;
  gutschriftenCent: number;
  saldoCent: number;
  rueckstandCent: number;
  rueckstandSeit: Date | null;
  /** offen, aber noch nicht fällig */
  nichtFaelligCent: number;
  guthabenCent: number;
  /** Rest im Mietetopf nach der Verteilung (deckt künftige Monate vorab) */
  restGuthabenCent: number;
  /** älteste Forderung mit offenem Betrag (ohne erledigte Abrechnungen) */
  aeltesteOffene: Posten | null;
}

export const SCHONFRIST_VORGABE = 7;

export function istRueckstaendig(faelligAm: Date, stichtag: Date, schonfristTage: number): boolean {
  return stichtag.getTime() > faelligAm.getTime() + schonfristTage * TAG_MS;
}

const begrenze = (x: number, min: number, max: number) => Math.min(Math.max(x, min), max);
const summe = (l: readonly Zahlung[]) => l.reduce((s, z) => s + z.betragCent, 0);

export function verrechne(
  forderungen: readonly Forderung[],
  gutschriften: readonly Gutschrift[],
  zahlungen: readonly Zahlung[],
  p: { stichtag: Date; schonfristTage: number; zahlungenAb?: Date },
): Kontostand {
  const ab = p.zahlungenAb?.getTime() ?? Number.NEGATIVE_INFINITY;
  const gezaehlt = zahlungen.filter((z) => z.datum.getTime() >= ab);
  let abrechnungsTopf = summe(gezaehlt.filter((z) => z.abrechnung));
  let topf = summe(gezaehlt.filter((z) => !z.abrechnung));

  // 1. Ergebnisse der Abrechnungen (Nachzahlung positiv, Guthaben negativ) der Reihe nach aus dem Abrechnungstopf
  type Ergebnis = { forderung: Forderung | null; betrag: number; datum: Date; erledigt: boolean };
  const ergebnisse: Ergebnis[] = [
    ...forderungen.filter((f) => f.art === "ABRECHNUNG").map((f) => ({ forderung: f, betrag: f.betragCent, datum: f.faelligAm, erledigt: f.erledigt ?? false })),
    ...gutschriften.filter((g) => g.art === "ABRECHNUNG").map((g) => ({ forderung: null, betrag: -g.betragCent, datum: g.datum, erledigt: g.erledigt ?? false })),
  ].sort((a, b) => a.datum.getTime() - b.datum.getTime());
  const vorab = new Map<Forderung, number>();
  let erledigtVerbraucht = 0;
  let gutschriftenCent = gutschriften.filter((g) => g.art !== "ABRECHNUNG").reduce((s, g) => s + g.betragCent, 0);
  topf += gutschriftenCent;
  for (const e of ergebnisse) {
    const gedeckt = e.betrag >= 0 ? begrenze(abrechnungsTopf, 0, e.betrag) : begrenze(abrechnungsTopf, e.betrag, 0);
    abrechnungsTopf -= gedeckt;
    if (e.erledigt) {
      erledigtVerbraucht += gedeckt;
    } else if (e.forderung) {
      vorab.set(e.forderung, gedeckt);
    } else {
      // versendetes Guthaben: Gutschrift, abzüglich der schon gebuchten Erstattung (gedeckt ≤ 0)
      gutschriftenCent += -e.betrag;
      topf += -e.betrag + gedeckt;
    }
  }
  topf += abrechnungsTopf;

  // 2. Mietetopf auf Monats- und Übertragsforderungen, älteste zuerst
  const posten: Posten[] = sortiereForderungen(forderungen).map((f) => {
    let gedeckt: number;
    if (f.art === "ABRECHNUNG") {
      gedeckt = f.erledigt ? f.betragCent : (vorab.get(f) ?? 0);
    } else {
      gedeckt = Math.max(0, Math.min(f.betragCent, topf));
      topf -= gedeckt;
    }
    const offen = f.betragCent - gedeckt;
    return {
      ...f,
      gezahltCent: gedeckt,
      offenCent: offen,
      zustand: offen === 0 ? "bezahlt" : gedeckt > 0 ? "teilweise" : "offen",
      faellig: p.stichtag.getTime() >= f.faelligAm.getTime(),
      rueckstaendig: offen > 0 && istRueckstaendig(f.faelligAm, p.stichtag, p.schonfristTage),
    };
  });
  const zaehlend = posten.filter((x) => !x.erledigt);
  const sollCent = zaehlend.reduce((s, x) => s + x.betragCent, 0);
  const gezahltCent = summe(gezaehlt) - erledigtVerbraucht;
  const saldoCent = gezahltCent + gutschriftenCent - sollCent;
  const rueckstaendige = zaehlend.filter((x) => x.rueckstaendig);
  return {
    posten,
    sollCent,
    gezahltCent,
    gutschriftenCent,
    saldoCent,
    rueckstandCent: rueckstaendige.reduce((s, x) => s + x.offenCent, 0),
    rueckstandSeit: rueckstaendige[0]?.faelligAm ?? null,
    nichtFaelligCent: zaehlend.filter((x) => !x.faellig).reduce((s, x) => s + x.offenCent, 0),
    guthabenCent: Math.max(0, saldoCent),
    restGuthabenCent: Math.max(0, topf),
    aeltesteOffene: zaehlend.find((x) => x.offenCent > 0) ?? null,
  };
}
