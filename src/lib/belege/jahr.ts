// Jahr eines Eintrags der Jahresmappe („Belege nach Jahr“). Reine Funktionen.
//
// Zwei Sichten (Paket „sichten“, Wunsch des Eigentümers: „angefallen“ und „steuerlich“ getrennt):
//
// Sicht „steuerlich“ (Zu- und Abflussprinzip; Vorgabe der Seite):
// 1. Buchung → Jahr des Buchungsdatums (Zahlung).
// 2. Beleg einer Buchung → die Jahre seiner Buchungen (Rechnung vom Dezember, bezahlt im Januar → Mappe des
//    Januar-Jahres; ein Beleg mit Zahlungen in zwei Jahren steht in beiden).
// 3. Abrechnung → ihr Abrechnungsjahr (als Nachweis), zusätzlich jedes Jahr, in dem eine Buchung bezahlt wurde,
//    deren Beleg ein Dokument dieser Abrechnung ist (z. B. Nachzahlung im März des Folgejahres). Dokumente einer
//    Abrechnung → Abrechnungsjahr und die Jahre ihrer eigenen Buchungen.
// 4. Dokument ohne Buchung (auch eine Rechnung ohne erfasste Zahlung) → Jahr des Belegdatums; fehlt es, das Jahr des
//    Hochladens (Berliner Kalendertag), dann „ohne Belegdatum“. Den Vermerk „keine Zahlung erfasst“ setzt mappe.ts.
//
// Sicht „angefallen“ (wirtschaftliche Zugehörigkeit; Zahlungen bestimmen das Jahr nicht – jeder Eintrag steht in
// genau einem Jahr):
// 1. Dokument einer Abrechnung → Abrechnungsjahr.
// 2. Sonstiges Dokument → Jahr des Belegdatums; ohne Belegdatum das Jahr seiner frühesten Buchung, sonst das Jahr
//    des Hochladens (beides als „ohne Belegdatum“ gekennzeichnet).
// 3. Abrechnung → Abrechnungsjahr.
// 4. Buchung mit Beleg → Jahr des Belegs (Abrechnungsjahr, wenn der Beleg zu einer Abrechnung gehört, sonst
//    Belegdatum). Ohne Beleg oder mit einem Beleg ohne Belegdatum → Jahr des Buchungsdatums („nach Zahlungsdatum“).
//
// Gemeinsam: Abrechnungsjahr ist das Feld `jahr`, auch wenn der Zeitraum über den Jahreswechsel reicht; fehlt es,
// das Jahr des Zeitraum-Endes.

import { heute } from "@/lib/datum";

export const SICHTEN = ["steuerlich", "angefallen"] as const;
export type Sicht = (typeof SICHTEN)[number];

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
  /** aufsteigend, ohne Doppelte; in der Sicht „angefallen“ genau ein Jahr */
  jahre: number[];
  /** wonach das Jahr bestimmt wurde (bei Abrechnung und Beleg zugleich: „abrechnung“) */
  quelle: JahresQuelle;
  /** Datum für Sortierung und Dateinamen: Belegdatum, sonst Tag des Hochladens */
  datum: Date;
  ohneBelegdatum: boolean;
}

/** Wonach das Jahr einer Buchung bestimmt wurde. */
export type BuchungJahrNach = "zahlung" | "beleg" | "abrechnung";

export interface BuchungJahrAngaben {
  /** Buchungsdatum (Zahlung) */
  datum: Date;
  beleg: { datum: Date | null; abrechnungJahr: number | null } | null;
}

/** Jahr eines Datums ohne Uhrzeit (@db.Date). */
export function jahrVon(datum: Date): number {
  return datum.getUTCFullYear();
}

/** Abrechnungsjahr; ersatzweise das Jahr des Zeitraum-Endes. */
export function abrechnungsJahr(a: { jahr?: number | null; zeitraumBis: Date }): number {
  return a.jahr ?? jahrVon(a.zeitraumBis);
}

/**
 * Das eine Jahr, das ein Titel nennt („Nebenkostenabrechnung_2024“ → 2024); Tagesdaten zählen nicht. Null ohne Jahr oder bei
 * mehreren („2023/2024“). Nur für die Einordnung in Listen (Paket „dokumente2“), nie für die Jahresmappe.
 */
export function jahrAusTitel(titel: string): number | null {
  const ohneTage = titel.replace(/\d{1,2}[._-]\d{1,2}[._-]\d{4}|\d{4}[._-]\d{2}[._-]\d{2}/g, " ");
  const jahre = new Set(ohneTage.match(/(?<!\d)(19[89]\d|20\d\d)(?!\d)/g) ?? []);
  return jahre.size === 1 ? Number([...jahre][0]) : null;
}

const sortiert = (jahre: number[]) => [...new Set(jahre)].sort((a, b) => a - b);

/** Jahre, in deren Mappe ein Dokument in der gewählten Sicht gehört. */
export function dokumentJahr(d: DokumentJahrAngaben, sicht: Sicht): DokumentJahr {
  const datum = d.datum ?? heute(d.erstelltAm);
  const ohneBelegdatum = d.datum === null;
  const buchungsJahre = sortiert((d.buchungsDaten ?? []).map(jahrVon));
  if (sicht === "angefallen") {
    if (d.abrechnungJahr != null) return { jahre: [d.abrechnungJahr], quelle: "abrechnung", datum, ohneBelegdatum };
    if (!ohneBelegdatum) return { jahre: [jahrVon(datum)], quelle: "belegdatum", datum, ohneBelegdatum };
    if (buchungsJahre.length > 0) return { jahre: [buchungsJahre[0]], quelle: "buchung", datum, ohneBelegdatum };
    return { jahre: [jahrVon(datum)], quelle: "hochgeladen", datum, ohneBelegdatum };
  }
  if (d.abrechnungJahr != null) {
    return { jahre: sortiert([d.abrechnungJahr, ...buchungsJahre]), quelle: "abrechnung", datum, ohneBelegdatum };
  }
  if (buchungsJahre.length > 0) return { jahre: buchungsJahre, quelle: "buchung", datum, ohneBelegdatum };
  return { jahre: [jahrVon(datum)], quelle: ohneBelegdatum ? "hochgeladen" : "belegdatum", datum, ohneBelegdatum };
}

/** Jahr einer Buchung in der gewählten Sicht (immer genau eines). */
export function buchungJahr(b: BuchungJahrAngaben, sicht: Sicht): { jahr: number; nach: BuchungJahrNach } {
  if (sicht === "angefallen" && b.beleg) {
    if (b.beleg.abrechnungJahr != null) return { jahr: b.beleg.abrechnungJahr, nach: "abrechnung" };
    if (b.beleg.datum) return { jahr: jahrVon(b.beleg.datum), nach: "beleg" };
  }
  return { jahr: jahrVon(b.datum), nach: "zahlung" };
}

/** Jahre einer Abrechnung: Abrechnungsjahr, in der Sicht „steuerlich“ zusätzlich die Jahre ihrer Zahlungen. */
export function abrechnungJahre(a: { jahr: number; zahlungen: { datum: Date }[] }, sicht: Sicht): number[] {
  if (sicht === "angefallen") return [a.jahr];
  return sortiert([a.jahr, ...a.zahlungen.map((z) => jahrVon(z.datum))]);
}
