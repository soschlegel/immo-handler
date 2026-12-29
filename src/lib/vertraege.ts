// Verträge: Kategorien, Kündigungstermin, nächstes Ende bei automatischer Verlängerung und „handeln bis“
// (Paket „Aufgaben und Verträge“). Stichtag ist der Berliner Kalendertag (`heute()` aus datum.ts). Reine Funktionen.

import { plusTage } from "./datum";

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

export interface VertragsStand {
  /** Ende, zu dem der Vertrag (noch) gekündigt werden kann; bei Verlängerung das nächste Ende. */
  naechstesEnde: Date | null;
  /** Spätester Kündigungstermin für `naechstesEnde` (nur mit Frist). */
  kuendigungBis: Date | null;
  /** Kündigungstermin heute oder in den nächsten 90 Tagen. */
  handeln: boolean;
  /** Ohne Verlängerung und Ende vor heute. */
  beendet: boolean;
}

/**
 * Stand eines Vertrags am Stichtag. Mit automatischer Verlängerung gilt das erste Ende (Ende + k × Verlängerung),
 * dessen Kündigungstermin (ohne Frist: das Ende selbst) noch nicht verstrichen ist; jedes Ende wird vom
 * ursprünglichen Ende aus gerechnet, damit sich Monatsenden nicht verschieben.
 */
export function vertragsStand(v: VertragsLaufzeit, heute: Date): VertragsStand {
  if (!v.ende) return { naechstesEnde: null, kuendigungBis: null, handeln: false, beendet: false };
  let ende = v.ende;
  if (v.verlaengerungMonate && v.verlaengerungMonate > 0) {
    const frist = (e: Date) => kuendigungsTermin(e, v.kuendigungsfristMonate) ?? e;
    for (let k = 1; frist(ende).getTime() < heute.getTime() && k <= 1200; k++) {
      ende = plusMonate(v.ende, k * v.verlaengerungMonate);
    }
  }
  const kuendigungBis = kuendigungsTermin(ende, v.kuendigungsfristMonate);
  const handeln =
    kuendigungBis !== null &&
    kuendigungBis.getTime() >= heute.getTime() &&
    kuendigungBis.getTime() <= plusTage(heute, HANDELN_TAGE).getTime();
  const beendet = !v.verlaengerungMonate && ende.getTime() < heute.getTime();
  return { naechstesEnde: ende, kuendigungBis, handeln, beendet };
}
