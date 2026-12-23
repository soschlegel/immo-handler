// „Konto geführt ab“ beim Nachtragen alter Mietverhältnisse (Paket „einstieg2“). Reine Funktionen auf Kalendertagen
// (00:00 UTC). Die Rechnung selbst (Monate davor entfallen, Anfangsstand als Forderung bzw. Gutschrift, Zahlungen vor
// dem Startpunkt zählen nicht) steht in `forderungen.ts` und `konto.ts`; hier stehen nur die Regeln für Rückfrage,
// Vorgabe und gespeicherten Wert.
//
// Regeln:
// 1. Rückfrage: Liegt der Mietbeginn mehr als einen Kalendermonat zurück (vor dem Ersten des Vormonats), fragt das
//    Anlegen-Formular „Mietkonto führen ab …“. Ein Beginn im Vormonat fragt nicht: Dessen Miete gehört bei einem neuen
//    Mietverhältnis meist ins Konto (sonst ginge sie mit der Vorgabe still verloren). Beispiel heute 23.12.2026: Beginn
//    31.10.2026 oder früher → Rückfrage; Beginn 01.11.2026 oder später → keine.
// 2. Vorgabe der Rückfrage: der Erste des laufenden Monats (heute 23.12.2026 → 01.12.2026); Alternative „ab
//    Mietbeginn“ (alles zählt).
// 3. Gespeichert wird der Monatserste des Datums (ein Startpunkt mitten im Monat zählt den ganzen Monat). Liegt er im
//    Monat des Mietbeginns oder davor, gilt „ab Mietbeginn“ (gespeichert: leer); ein Anfangsstand entfällt dann.
//    Beispiel Beginn 15.03.2024, Startpunkt 10.12.2026 → 01.12.2026; Startpunkt 20.03.2024 → leer.
// 4. Anfangsstand: positiv = Rückstand zum Startpunkt, negativ = Guthaben; nur mit Startpunkt.
//
// Nebenkostenabrechnung und Steuer rechnen aus Buchungen und sind davon nicht berührt.

import { monatsErster } from "./stufen";

/** Erster des Vormonats. */
export function ersterDesVormonats(heute: Date): Date {
  return new Date(Date.UTC(heute.getUTCFullYear(), heute.getUTCMonth() - 1, 1));
}

/** Regel 1: Fragt das Anlegen-Formular nach dem Startpunkt des Mietkontos? */
export function kontoAbFrageNoetig(beginn: Date, heute: Date): boolean {
  return beginn.getTime() < ersterDesVormonats(heute).getTime();
}

/** Regel 2: Vorgabe der Rückfrage. */
export function kontoAbVorgabe(heute: Date): Date {
  return monatsErster(heute);
}

/** Regel 3: gespeicherter Startpunkt (Monatserster) oder null für „ab Mietbeginn“. */
export function kontoAbFuerSpeichern(beginn: Date, kontoAb: Date | null): Date | null {
  if (!kontoAb) return null;
  const ab = monatsErster(kontoAb);
  return ab.getTime() <= monatsErster(beginn).getTime() ? null : ab;
}

/** Regeln 3 und 4: Startpunkt und Anfangsstand, wie sie gespeichert werden. */
export function kontoStartFuerSpeichern(beginn: Date, kontoAb: Date | null, anfangssaldoCent: number): { kontoAb: Date | null; anfangssaldoCent: number } {
  const ab = kontoAbFuerSpeichern(beginn, kontoAb);
  return { kontoAb: ab, anfangssaldoCent: ab ? anfangssaldoCent : 0 };
}
