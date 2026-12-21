// Jahr eines Eintrags der Jahresmappe („Belege nach Jahr“). Reine Funktionen.
//
// Regeln (Paket „belege“):
// 1. Buchung → Jahr des Buchungsdatums.
// 2. Abrechnung → ihr Abrechnungsjahr (`jahr`), auch wenn der Zeitraum über den Jahreswechsel reicht (z. B.
//    Wirtschaftsjahr 1.7.–30.6.); fehlt es, das Jahr des Zeitraum-Endes.
// 3. Dokument einer Abrechnung → das Abrechnungsjahr.
// 4. Dokument als Beleg einer Buchung → die Jahre seiner Buchungen (Abflussprinzip: die Rechnung vom Dezember,
//    bezahlt im Januar, gehört in die Mappe des Januar-Jahres). Ein Dokument einer Abrechnung, das zugleich Beleg
//    ist, erscheint in beiden Jahren.
// 5. Sonstiges Dokument → Jahr des Belegdatums (`datum`); fehlt es, das Jahr des Hochladens (Berliner Kalendertag),
//    dann als „ohne Belegdatum“ gekennzeichnet.

import { heute } from "@/lib/datum";

export type JahresQuelle = "buchung" | "abrechnung" | "belegdatum" | "hochgeladen";

export interface DokumentJahrAngaben {
  /** Belegdatum (@db.Date, 00:00 UTC) */
  datum: Date | null;
  /** Zeitpunkt des Hochladens */
  erstelltAm: Date;
  /** Abrechnungsjahr, wenn das Dokument an einer Abrechnung hängt */
  abrechnungJahr?: number | null;
  /** Daten der Buchungen, deren Beleg das Dokument ist */
  buchungsDaten?: Date[];
}

export interface DokumentJahr {
  /** aufsteigend, ohne Doppelte */
  jahre: number[];
  /** wonach das Jahr bestimmt wurde (bei Abrechnung und Beleg zugleich: „abrechnung“) */
  quelle: JahresQuelle;
  /** Datum für Sortierung und Dateinamen: Belegdatum, sonst Tag des Hochladens */
  datum: Date;
  ohneBelegdatum: boolean;
}

/** Jahr eines Datums ohne Uhrzeit (@db.Date). */
export function jahrVon(datum: Date): number {
  return datum.getUTCFullYear();
}

/** Abrechnungsjahr; ersatzweise das Jahr des Zeitraum-Endes. */
export function abrechnungsJahr(a: { jahr?: number | null; zeitraumBis: Date }): number {
  return a.jahr ?? jahrVon(a.zeitraumBis);
}

/** Jahre, in deren Mappe ein Dokument gehört (Regeln 3–5). */
export function dokumentJahr(d: DokumentJahrAngaben): DokumentJahr {
  const datum = d.datum ?? heute(d.erstelltAm);
  const ohneBelegdatum = d.datum === null;
  const buchungsJahre = (d.buchungsDaten ?? []).map(jahrVon);
  const sortiert = (jahre: number[]) => [...new Set(jahre)].sort((a, b) => a - b);
  if (d.abrechnungJahr != null) {
    return { jahre: sortiert([d.abrechnungJahr, ...buchungsJahre]), quelle: "abrechnung", datum, ohneBelegdatum };
  }
  if (buchungsJahre.length > 0) return { jahre: sortiert(buchungsJahre), quelle: "buchung", datum, ohneBelegdatum };
  return { jahre: [jahrVon(datum)], quelle: ohneBelegdatum ? "hochgeladen" : "belegdatum", datum, ohneBelegdatum };
}
