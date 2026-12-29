// Verträge: Kategorien, Kündigungstermin, nächstes Ende bei automatischer Verlängerung und „handeln bis“
// (Paket „Aufgaben und Verträge“). Stichtag ist der Berliner Kalendertag (`heute()` aus datum.ts). Reine Funktionen.
//
// Ob ein Kündigungstermin Handlungsbedarf ist, entscheidet nur `vertragsStand(…).handeln` (Paket „weiterlaufen“); Marke, Filter, Hinweise, Startseite,
// REST und MCP fragen dort. Kein Handlungsbedarf trotz nahem Termin:
// - dauerhaft: „Soll weiterlaufen“ (`sollWeiterlaufen`).
// - je Termin: „Diesmal nicht kündigen“ (`nichtKuendigenTermin`), nur solange der gerechnete Kündigungstermin genau dieser Tag ist. Nach der Verlängerung
//   oder einer geänderten Laufzeit gilt ein anderer Termin, und der Vertrag meldet sich wieder.

import { formatiereDatum, plusTage } from "./datum";

export const VERTRAGS_KATEGORIEN = ["VERSICHERUNG", "VERWALTUNG", "VERSORGUNG", "WARTUNG", "TELEKOMMUNIKATION", "SONSTIGE"] as const;
/**
 * Name der Seite, des Reiters und der Suchgruppe (Paket „wegweiser“; bis 0.2.119 „Verträge“): So ist klar, dass hier nicht die Mietverträge
 * stehen. Die Adresse `/vertraege` und die Namen in REST/MCP bleiben.
 */
export const VERTRAEGE_TITEL = "Versorger & Wartung";

export type VertragsKategorie = (typeof VERTRAGS_KATEGORIEN)[number];

export const VERTRAGS_KATEGORIE_BEZEICHNUNG: Record<VertragsKategorie, string> = {
  VERSICHERUNG: "Versicherung",
  VERWALTUNG: "Verwaltung",
  VERSORGUNG: "Versorgung",
  WARTUNG: "Wartung",
  TELEKOMMUNIKATION: "Telekommunikation",
  SONSTIGE: "Sonstiges",
};

/** Zeitraum, in dem ein Kündigungstermin als Handlungsbedarf gilt (heute bis einschließlich heute + 90 Tage). */
export const HANDELN_TAGE = 90;

export function istVertragsKategorie(wert: unknown): wert is VertragsKategorie {
  return typeof wert === "string" && (VERTRAGS_KATEGORIEN as readonly string[]).includes(wert);
}

function tageImMonat(jahr: number, monat: number): number {
  return new Date(Date.UTC(jahr, monat + 1, 0)).getUTCDate();
}

/**
 * Datum plus (oder minus) n Monate. Monatsenden bleiben Monatsenden (30.06. − 3 Monate = 31.03.,
 * 28.02.2027 + 12 Monate = 29.02.2028); sonst derselbe Tag, gekürzt auf das Ende kürzerer Monate (31.01. + 1 = 28.02.).
 */
export function plusMonate(d: Date, n: number): Date {
  const jahr = d.getUTCFullYear();
  const monat = d.getUTCMonth();
  const tag = d.getUTCDate();
  const monatsende = tag === tageImMonat(jahr, monat);
  const ziel = new Date(Date.UTC(jahr, monat + n, 1));
  const zj = ziel.getUTCFullYear();
  const zm = ziel.getUTCMonth();
  const letzter = tageImMonat(zj, zm);
  return new Date(Date.UTC(zj, zm, monatsende ? letzter : Math.min(tag, letzter)));
}

/** Spätester Kündigungstermin: Ende minus Kündigungsfrist. Null ohne Ende oder ohne Frist. */
export function kuendigungsTermin(ende: Date | null, fristMonate: number | null): Date | null {
  if (!ende || fristMonate === null) return null;
  return plusMonate(ende, -fristMonate);
}

export interface VertragsLaufzeit {
  ende: Date | null;
  kuendigungsfristMonate: number | null;
  verlaengerungMonate: number | null;
}

/** Pflichtfelder, damit keine Abfrage sie vergisst: Ein fehlendes Feld gälte still als „nicht entschieden“. */
export interface VertragsEntscheidungen {
  sollWeiterlaufen: boolean;
  nichtKuendigenTermin: Date | null;
}

export interface VertragsStand {
  /** Ende, zu dem der Vertrag (noch) gekündigt werden kann; bei Verlängerung das nächste Ende. */
  naechstesEnde: Date | null;
  /** Spätester Kündigungstermin für `naechstesEnde` (nur mit Frist). */
  kuendigungBis: Date | null;
  /** Kündigungstermin heute oder in den nächsten 90 Tagen und keine Entscheidung dagegen. */
  handeln: boolean;
  /** Entscheidung gegen die Kündigung, die gerade gilt: „dauerhaft“ (soll weiterlaufen) oder „termin“ (nur zu `kuendigungBis`). */
  entscheidung: "dauerhaft" | "termin" | null;
  /** Ohne Verlängerung und Ende vor heute. */
  beendet: boolean;
}

/** Fehlertext, wenn „Diesmal nicht kündigen“ nicht für den geltenden Kündigungstermin gewählt ist; null: in Ordnung (auch leer = aufheben). */
export function terminFehler(v: VertragsLaufzeit, termin: Date | null | undefined, heute: Date): string | null {
  if (!termin) return null;
  const { kuendigungBis } = vertragsStand({ ...v, sollWeiterlaufen: false, nichtKuendigenTermin: null }, heute);
  if (!kuendigungBis || kuendigungBis.getTime() < heute.getTime()) return "Zu diesem Vertrag gibt es keinen offenen Kündigungstermin.";
  return kuendigungBis.getTime() === termin.getTime() ? null : `Das geht nur für den geltenden Kündigungstermin (${formatiereDatum(kuendigungBis)}).`;
}

/**
 * Stand eines Vertrags am Stichtag. Mit automatischer Verlängerung gilt das erste Ende (Ende + k × Verlängerung),
 * dessen Kündigungstermin (ohne Frist: das Ende selbst) noch nicht verstrichen ist; jedes Ende wird vom
 * ursprünglichen Ende aus gerechnet, damit sich Monatsenden nicht verschieben.
 */
export function vertragsStand(v: VertragsLaufzeit & VertragsEntscheidungen, heute: Date): VertragsStand {
  if (!v.ende) return { naechstesEnde: null, kuendigungBis: null, handeln: false, entscheidung: v.sollWeiterlaufen ? "dauerhaft" : null, beendet: false };
  let ende = v.ende;
  if (v.verlaengerungMonate && v.verlaengerungMonate > 0) {
    const frist = (e: Date) => kuendigungsTermin(e, v.kuendigungsfristMonate) ?? e;
    for (let k = 1; frist(ende).getTime() < heute.getTime() && k <= 1200; k++) {
      ende = plusMonate(v.ende, k * v.verlaengerungMonate);
    }
  }
  const kuendigungBis = kuendigungsTermin(ende, v.kuendigungsfristMonate);
  const offen = kuendigungBis !== null && kuendigungBis.getTime() >= heute.getTime();
  const entscheidung = v.sollWeiterlaufen ? "dauerhaft" : offen && v.nichtKuendigenTermin?.getTime() === kuendigungBis.getTime() ? "termin" : null;
  const handeln = offen && entscheidung === null && kuendigungBis.getTime() <= plusTage(heute, HANDELN_TAGE).getTime();
  const beendet = !v.verlaengerungMonate && ende.getTime() < heute.getTime();
  return { naechstesEnde: ende, kuendigungBis, handeln, entscheidung, beendet };
}
