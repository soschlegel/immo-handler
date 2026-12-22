// Verrechnung des Mietkontos (Paket „mietkonto“): Zahlungen gegen Forderungen. Reine Funktionen, Geld in Cent,
// Kalendertage um 00:00 UTC.
//
// Regeln:
// - Ein Saldo je Mietverhältnis. Alle Zahlungen ab Kontobeginn (Einnahmen der Kategorien Miete,
//   Nebenkosten-Vorauszahlung und Nebenkostenabrechnung; Erstattungen an den Mieter, also Ausgaben der Kategorie
//   Nebenkostenabrechnung, zählen negativ) und alle Gutschriften bilden einen Topf. Er wird automatisch auf die
//   Forderungen verteilt, älteste Fälligkeit zuerst – unabhängig vom Zahlungsdatum (eine Zahlung vor Fälligkeit
//   deckt die nächste Forderung; keine Zuordnung von Hand).
// - Je Forderung: bezahlt (nichts offen), teilweise oder offen. Fällig ab dem Fälligkeitstag; rückständig erst nach
//   der Schonfrist, also wenn Stichtag > Fälligkeit + Schonfrist (Tage). Forderungen über 0 € ohne Zahlung sind
//   offen, solche mit 0 € gelten als bezahlt.
// - Saldo = Topf − Summe aller Forderungen bis zum Stichtag-Monat (negativ = der Mieter schuldet, positiv =
//   Guthaben). Darin stecken auch noch nicht fällige Forderungen (z. B. die Miete des laufenden Monats vor dem
//   dritten Werktag); sie stehen getrennt als `nichtFaelligCent`.
// - Rückstand = Summe der offenen Beträge rückständiger Forderungen; „seit“ = Fälligkeit der ältesten davon.
//   Ist der Topf negativ (mehr erstattet als gutgeschrieben), zählt der Fehlbetrag zum Saldo, nicht zum Rückstand.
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
  /** älteste Forderung mit offenem Betrag */
  aeltesteOffene: Posten | null;
}

export const SCHONFRIST_VORGABE = 7;

export function istRueckstaendig(faelligAm: Date, stichtag: Date, schonfristTage: number): boolean {
  return stichtag.getTime() > faelligAm.getTime() + schonfristTage * TAG_MS;
}

export function verrechne(
  forderungen: readonly Forderung[],
  gutschriften: readonly Gutschrift[],
  zahlungen: readonly Zahlung[],
  p: { stichtag: Date; schonfristTage: number; zahlungenAb?: Date },
): Kontostand {
  const ab = p.zahlungenAb?.getTime() ?? Number.NEGATIVE_INFINITY;
  const gezahltCent = zahlungen.filter((z) => z.datum.getTime() >= ab).reduce((s, z) => s + z.betragCent, 0);
  const gutschriftenCent = gutschriften.reduce((s, g) => s + g.betragCent, 0);
  let topf = gezahltCent + gutschriftenCent;
  const posten: Posten[] = sortiereForderungen(forderungen).map((f) => {
    const gedeckt = Math.max(0, Math.min(f.betragCent, topf));
    topf -= gedeckt;
    const offen = f.betragCent - gedeckt;
    const faellig = p.stichtag.getTime() >= f.faelligAm.getTime();
    return {
      ...f,
      gezahltCent: gedeckt,
      offenCent: offen,
      zustand: offen === 0 ? "bezahlt" : gedeckt > 0 ? "teilweise" : "offen",
      faellig,
      rueckstaendig: offen > 0 && istRueckstaendig(f.faelligAm, p.stichtag, p.schonfristTage),
    };
  });
  const sollCent = posten.reduce((s, x) => s + x.betragCent, 0);
  const saldoCent = gezahltCent + gutschriftenCent - sollCent;
  const rueckstaendige = posten.filter((x) => x.rueckstaendig);
  return {
    posten,
    sollCent,
    gezahltCent,
    gutschriftenCent,
    saldoCent,
    rueckstandCent: rueckstaendige.reduce((s, x) => s + x.offenCent, 0),
    rueckstandSeit: rueckstaendige[0]?.faelligAm ?? null,
    nichtFaelligCent: posten.filter((x) => !x.faellig).reduce((s, x) => s + x.offenCent, 0),
    guthabenCent: Math.max(0, saldoCent),
    aeltesteOffene: posten.find((x) => x.offenCent > 0) ?? null,
  };
}
