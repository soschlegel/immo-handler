// Aufgaben: Status, Priorität und die Regeln „überfällig“ und „bald fällig“ (Paket „Aufgaben und Verträge“).
// Stichtag ist der Berliner Kalendertag (`heute()` aus datum.ts). Reine Funktionen (Server und Browser).

import { plusTage } from "./datum";

export const AUFGABEN_STATUS = ["OFFEN", "IN_ARBEIT", "WARTET", "ERLEDIGT"] as const;
export type AufgabenStatus = (typeof AUFGABEN_STATUS)[number];

/** Aufsteigend; angezeigt wird meist absteigend (dringendste zuerst). */
export const AUFGABEN_PRIORITAETEN = ["NIEDRIG", "MITTEL", "HOCH", "DRINGEND"] as const;
export type AufgabenPrioritaet = (typeof AUFGABEN_PRIORITAETEN)[number];

export const STATUS_BEZEICHNUNG: Record<AufgabenStatus, string> = {
  OFFEN: "Offen",
  IN_ARBEIT: "In Arbeit",
  WARTET: "Wartet",
  ERLEDIGT: "Erledigt",
};

export const PRIORITAET_BEZEICHNUNG: Record<AufgabenPrioritaet, string> = {
  NIEDRIG: "Niedrig",
  MITTEL: "Mittel",
  HOCH: "Hoch",
  DRINGEND: "Dringend",
};

/** Tage, in denen eine Aufgabe als „bald fällig“ gilt (heute bis einschließlich heute + 7). */
export const BALD_FAELLIG_TAGE = 7;

export function istAufgabenStatus(wert: unknown): wert is AufgabenStatus {
  return typeof wert === "string" && (AUFGABEN_STATUS as readonly string[]).includes(wert);
}

export function istAufgabenPrioritaet(wert: unknown): wert is AufgabenPrioritaet {
  return typeof wert === "string" && (AUFGABEN_PRIORITAETEN as readonly string[]).includes(wert);
}

interface Faelligkeit {
  status: AufgabenStatus;
  faelligAm: Date | null;
}

/** Überfällig: nicht erledigt und das Fälligkeitsdatum liegt vor heute. */
export function istUeberfaellig(a: Faelligkeit, heute: Date): boolean {
  return a.status !== "ERLEDIGT" && a.faelligAm !== null && a.faelligAm.getTime() < heute.getTime();
}

/** Bald fällig: nicht erledigt und fällig heute oder in den nächsten 7 Tagen. */
export function istBaldFaellig(a: Faelligkeit, heute: Date): boolean {
  if (a.status === "ERLEDIGT" || a.faelligAm === null) return false;
  const t = a.faelligAm.getTime();
  return t >= heute.getTime() && t <= plusTage(heute, BALD_FAELLIG_TAGE).getTime();
}

/**
 * `erledigtAm` nach einem Statuswechsel: beim Wechsel auf ERLEDIGT der Stichtag, beim Zurücksetzen leer;
 * bleibt der Status ERLEDIGT, bleibt das Datum.
 */
export function erledigtAmNach(alt: { status: AufgabenStatus; erledigtAm: Date | null }, neu: AufgabenStatus, heute: Date): Date | null {
  if (neu !== "ERLEDIGT") return null;
  return alt.status === "ERLEDIGT" && alt.erledigtAm ? alt.erledigtAm : heute;
}
