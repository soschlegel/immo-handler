// Rechenregeln der Erinnerungen (Paket „erinnerungen“, Entscheidungen des Eigentümers vom 22.12.2026). Reine
// Funktionen ohne Datenbank; Kalendertage als Date um 00:00 UTC (wie `heute()`), gelesen nur mit getUTC….
//
// Zeit: maßgeblich ist die deutsche Zeit (Europe/Berlin), auch für Wochentag und Stunde (`berlinZeit`).
//
// Fenster je Anlass (Tage relativ zum Stichtag des Anlasses; ein Hinweis besteht, solange heute im Fenster liegt):
// - Aufgabe: ab dem Fälligkeitstag, solange sie nicht erledigt ist (fällig → überfällig ohne neue Mitteilung).
//   Beispiel: fällig 20.12., heute 22.12. → Hinweis „überfällig“.
// - Vertrag: Kündigungstermin (src/lib/vertraege.ts) in den nächsten `vorlauf` Tagen (Vorgabe 30, einstellbar 1–90),
//   bis zum Termin. Beispiel: Kündigung bis 15.01., Vorlauf 30 → ab 16.12.
// - Zinsbindung: ab 365 Tage vor dem Ende bis zum Ende (wie der Hinweis unter Finanzen › Darlehen).
// - Energieausweis: ab 90 Tage vor „gültig bis“ und danach, bis ein gültiger Ausweis eingetragen ist (nötig bei Neuvermietung und Verkauf).
// - Befristetes Mietverhältnis: ab 90 Tage vor dem Ende bis zum Ende.
// - Nebenkostenabrechnung: Stufen 90, 30 und 7 Tage vor der Frist (`nebenkostenStufe`), je Stufe ein neuer Hinweis.
// - Mietrückstand: solange das Mietkonto nach der Schonfrist im Rückstand ist; danach einmal „ausgeglichen“.
// - Wochenübersicht: montags ab 7 Uhr, einmal je Kalenderwoche (ISO 8601) und Person.
// Gruppen der Seite „Was steht an“: überfällig (Stichtag vor heute), diese Woche (heute bis Sonntag), später.
// Ruhezeit: von `von` Uhr bis `bis` Uhr (über Mitternacht, Vorgabe 21–7) keine Mitteilungen am Gerät, außer für Anlässe in
// `DURCHBRICHT_RUHEZEIT` (./anlaesse.ts: Notfall, den ein Mieter meldet).
// Tägliche Wiederholung (`TAEGLICH_WIEDERHOLT`): ab dem nächsten Kalendertag, ab 7 Uhr, außerhalb der Ruhezeit und
// mindestens 8 Stunden nach der letzten Mitteilung. Beispiel (Ruhezeit 21–7): gemeldet Di 22:00 → sofort, dann Mi 7:00, Do 7:00 …;
// ohne Ruhezeit ebenso (nicht um Mitternacht).

import { TAG_MS } from "@/lib/datum";

const BERLIN = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});
const WOCHENTAGE: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export interface BerlinZeit {
  /** Kalendertag um 00:00 UTC */
  tag: Date;
  stunde: number;
  minute: number;
  /** 1 = Montag … 7 = Sonntag */
  wochentag: number;
}

export function berlinZeit(jetzt: Date): BerlinZeit {
  const t = Object.fromEntries(BERLIN.formatToParts(jetzt).map((p) => [p.type, p.value]));
  return {
    tag: new Date(Date.UTC(Number(t.year), Number(t.month) - 1, Number(t.day))),
    stunde: Number(t.hour),
    minute: Number(t.minute),
    wochentag: WOCHENTAGE[t.weekday] ?? 1,
  };
}

/** Tage von `heute` bis `datum` (negativ, wenn vorbei). */
export function tageBis(datum: Date, heute: Date): number {
  return Math.round((datum.getTime() - heute.getTime()) / TAG_MS);
}

/** true, wenn heute im Fenster [Stichtag − vorTage, Stichtag + nachTage] liegt. */
export function imFenster(datum: Date, heute: Date, vorTage: number, nachTage = 0): boolean {
  const d = tageBis(datum, heute);
  return d <= vorTage && d >= -nachTage;
}

/** Sonntag der Woche von `heute` (Wochen beginnen montags). */
export function wochenEnde(heute: Date): Date {
  const wt = heute.getUTCDay() === 0 ? 7 : heute.getUTCDay();
  return new Date(heute.getTime() + (7 - wt) * TAG_MS);
}

export type Gruppe = "ueberfaellig" | "woche" | "spaeter";

export function gruppeVon(datum: Date, heute: Date): Gruppe {
  if (datum.getTime() < heute.getTime()) return "ueberfaellig";
  if (datum.getTime() <= wochenEnde(heute).getTime()) return "woche";
  return "spaeter";
}

/** ISO-Kalenderwoche, z. B. „2026-W52“ (Jahr der Woche, nicht des Tages). */
export function isoWoche(tag: Date): string {
  const wt = tag.getUTCDay() === 0 ? 7 : tag.getUTCDay();
  const donnerstag = new Date(tag.getTime() + (4 - wt) * TAG_MS);
  const jahr = donnerstag.getUTCFullYear();
  const nr = Math.floor((donnerstag.getTime() - Date.UTC(jahr, 0, 1)) / TAG_MS / 7) + 1;
  return `${jahr}-W${String(nr).padStart(2, "0")}`;
}

/** Schlüssel der Wochenübersicht, wenn sie fällig ist (montags ab 7 Uhr deutscher Zeit), sonst null. */
export function wochenuebersichtFaellig(jetzt: Date): string | null {
  const z = berlinZeit(jetzt);
  if (z.wochentag !== 1 || z.stunde < 7) return null;
  return isoWoche(z.tag);
}

/** Stufe der Erinnerung an die Abrechnungsfrist (90, 30, 7 Tage vorher) oder null außerhalb. */
export function nebenkostenStufe(tageBisFrist: number): 90 | 30 | 7 | null {
  if (tageBisFrist < 0 || tageBisFrist > 90) return null;
  if (tageBisFrist <= 7) return 7;
  if (tageBisFrist <= 30) return 30;
  return 90;
}

export const WIEDERHOLUNG_ABSTAND_MS = 8 * 60 * 60 * 1000;

/** Ist die nächste tägliche Wiederholung fällig? `zuletzt`: letzte Mitteilung bzw. Entstehen des Hinweises. */
export function wiederholungFaellig(zuletzt: Date, jetzt: Date, ruhe: { von: number; bis: number }): boolean {
  const z = berlinZeit(jetzt);
  if (z.stunde < 7 || inRuhezeit(z.stunde, ruhe.von, ruhe.bis)) return false;
  return jetzt.getTime() - zuletzt.getTime() >= WIEDERHOLUNG_ABSTAND_MS && berlinZeit(zuletzt).tag.getTime() < z.tag.getTime();
}

/** Ruhezeit von `von` bis `bis` Uhr (ganze Stunden 0–23); von = bis heißt: keine Ruhezeit. */
export function inRuhezeit(stunde: number, von: number, bis: number): boolean {
  if (von === bis) return false;
  return von < bis ? stunde >= von && stunde < bis : stunde >= von || stunde < bis;
}
