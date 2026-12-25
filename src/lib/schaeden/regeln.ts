// Regeln der Schäden (Paket „schaeden“). Reine Funktionen.
//
// 1. Offen ist jeder Status außer „erledigt“ und „abgelehnt / kein Mangel“. `abgeschlossenAm` ist der Tag des Abschlusses;
//    beim Wiederöffnen wird es leer, beim Wechsel zwischen beiden Abschlüssen bleibt es.
// 2. Zeitfenster eines Termins: „von“ und „bis“ als HH:MM, nur mit Tag, „bis“ nicht ohne „von“ und nach „von“.
//    Beispiel: 08:00–10:00 → „zwischen 08:00 und 10:00 Uhr“; nur 08:00 → „ab 08:00 Uhr“; ohne → nur der Tag.
// 3. Meldungen aus dem Mieterbereich: Titel, Beschreibung, Raum, Meldetag und Mietverhältnis gehören dem Mieter und bleiben,
//    wie er sie geschrieben hat. Dringlichkeit und Kategorie darf die Verwaltung anders einordnen.
// 4. Kosten eines Schadens: Summe der verknüpften Ausgaben, aller verknüpften Einnahmen und der Rest. Als erhaltene Erstattung der
//    Versicherung zählen nur Einnahmen mit der Angabe VERSICHERUNG, nie Schadensersatz des Mieters; Einnahmen ohne Angabe
//    (vor „nacharbeit6“ oder ohne Auswahl verknüpft) stehen für sich und werden nicht geraten.

import { formatiereDatum } from "@/lib/datum";
import { ABGESCHLOSSEN, type EinnahmeRolle, type SchadenMelder, type SchadenStatus } from "./arten";

export function istAbgeschlossen(status: SchadenStatus): boolean {
  return (ABGESCHLOSSEN as readonly SchadenStatus[]).includes(status);
}

/** Regel 1. */
export function abgeschlossenAmNach(alt: { status: SchadenStatus; abgeschlossenAm: Date | null }, neu: SchadenStatus, heute: Date): Date | null {
  if (!istAbgeschlossen(neu)) return null;
  return istAbgeschlossen(alt.status) && alt.abgeschlossenAm ? alt.abgeschlossenAm : heute;
}

export const UHRZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Regel 2: Fehler je Feld (leer = in Ordnung). */
export function zeitfensterFehler(t: { terminAm: Date | null; terminVon: string | null; terminBis: string | null }): Record<string, string> {
  if (!t.terminAm && (t.terminVon || t.terminBis)) return { terminAm: "Bitte auch den Tag des Termins angeben." };
  if (t.terminBis && !t.terminVon) return { terminVon: "Bitte auch den Beginn des Zeitfensters angeben." };
  if (t.terminVon && t.terminBis && t.terminBis <= t.terminVon) return { terminBis: "Das Ende liegt nicht nach dem Beginn." };
  return {};
}

/** „zwischen 08:00 und 10:00 Uhr“ / „ab 08:00 Uhr“ / leer. */
export function zeitfensterText(t: { terminVon: string | null; terminBis: string | null }): string {
  if (t.terminVon && t.terminBis) return `zwischen ${t.terminVon} und ${t.terminBis} Uhr`;
  return t.terminVon ? `ab ${t.terminVon} Uhr` : "";
}

/** „14.01.2027, zwischen 08:00 und 10:00 Uhr“; leer ohne Termin. */
export function terminText(t: { terminAm: Date | null; terminVon: string | null; terminBis: string | null }): string {
  if (!t.terminAm) return "";
  return [formatiereDatum(t.terminAm), zeitfensterText(t)].filter(Boolean).join(", ");
}

/** Regel 3. */
export function istMietermeldung(s: { gemeldetVon: SchadenMelder }): boolean {
  return s.gemeldetVon === "MIETERBEREICH";
}

export interface SchadenKosten {
  ausgabenCent: number;
  einnahmenCent: number;
  /** Ausgaben minus Einnahmen */
  restCent: number;
  /** davon Erstattung der Versicherung */
  erstattungVersicherungCent: number;
  /** Einnahmen ohne Angabe, woher sie kommen */
  einnahmenOhneAngabeCent: number;
}

/** Regel 4. */
export function schadenKosten(buchungen: readonly { art: "EINNAHME" | "AUSGABE"; betragCent: number; schadenRolle: EinnahmeRolle | null }[]): SchadenKosten {
  let ausgabenCent = 0;
  let einnahmenCent = 0;
  let erstattungVersicherungCent = 0;
  let einnahmenOhneAngabeCent = 0;
  for (const b of buchungen) {
    if (b.art === "AUSGABE") {
      ausgabenCent += b.betragCent;
      continue;
    }
    einnahmenCent += b.betragCent;
    if (b.schadenRolle === "VERSICHERUNG") erstattungVersicherungCent += b.betragCent;
    if (b.schadenRolle === null) einnahmenOhneAngabeCent += b.betragCent;
  }
  return { ausgabenCent, einnahmenCent, restCent: ausgabenCent - einnahmenCent, erstattungVersicherungCent, einnahmenOhneAngabeCent };
}
