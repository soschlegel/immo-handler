// Seite /mieter: eine Zeile je Mietverhältnis („Mieter A hat von–bis in Wohnung B gewohnt“). Filter Status
// (Standard „aktuell“), Wohnobjekt und Name; Sortierung nach Mieter, Wohnung oder Beginn. Reine Funktionen.

import { auswahl, leseSortierung, namenNachNachname, parameter, sortiere, suchform, type Sortierung, type Suchparameter } from "./listen";
import { mietStatus, type MietStatus } from "./zeitraum";

export const MIETER_SPALTEN = ["mieter", "wohnung", "beginn"] as const;
export type MieterSpalte = (typeof MIETER_SPALTEN)[number];
export const MIETER_STATUS_FILTER = ["aktuell", "frueher", "kuenftig", "alle"] as const;
export type MieterStatusFilter = (typeof MIETER_STATUS_FILTER)[number];

export const MIETER_STANDARD_SORTIERUNG: Sortierung<MieterSpalte> = { spalte: "mieter", richtung: "auf" };
export const MIETER_STANDARD_STATUS: MieterStatusFilter = "aktuell";
/** Paket „mietkonto“: Filter nach dem Mietkonto */
export const MIETER_KONTO_FILTER = ["alle", "rueckstand"] as const;
export type MieterKontoFilter = (typeof MIETER_KONTO_FILTER)[number];

export interface MieterListenParameter {
  status: MieterStatusFilter;
  /** Id eines Wohnobjekts oder "" (alle) */
  objekt: string;
  /** Teil eines Mieternamens oder "" */
  name: string;
  sortierung: Sortierung<MieterSpalte>;
  /** „rueckstand“: nur Mietverhältnisse mit Rückstand nach der Schonfrist */
  konto: MieterKontoFilter;
}

export function leseMieterParameter(s: Suchparameter): MieterListenParameter {
  return {
    status: auswahl(parameter(s, "status"), MIETER_STATUS_FILTER, MIETER_STANDARD_STATUS),
    objekt: parameter(s, "objekt"),
    name: parameter(s, "name", 100),
    sortierung: leseSortierung(parameter(s, "sort"), MIETER_SPALTEN, MIETER_STANDARD_SORTIERUNG),
    konto: auswahl(parameter(s, "konto"), MIETER_KONTO_FILTER, "alle"),
  };
}

export interface MietverhaeltnisZeile {
  id: string;
  beginn: Date;
  ende: Date | null;
  wohnung: { id: string; bezeichnung: string; wohnobjekt: { id: string; name: string } };
  mieter: { name: string }[];
}

export type MieterListenEintrag<T extends MietverhaeltnisZeile> = T & { status: MietStatus };

/**
 * Status je Zeile zum Stichtag, dann Filter und Sortierung. Gleichstand: die übrigen Spalten aufsteigend,
 * dann Reihenfolge der Eingabe (stabil).
 */
export function mietverhaeltnisseFuerListe<T extends MietverhaeltnisZeile>(
  liste: readonly T[],
  p: MieterListenParameter,
  heute: Date,
): MieterListenEintrag<T>[] {
  const suche = suchform(p.name);
  const gefiltert = liste
    .map((mv) => ({ ...mv, status: mietStatus(mv, heute) }))
    .filter(
      (mv) =>
        (p.status === "alle" || mv.status === p.status) &&
        (!p.objekt || mv.wohnung.wohnobjekt.id === p.objekt) &&
        (!suche || mv.mieter.some((m) => suchform(m.name).includes(suche))),
    );
  const wohnung = (mv: T) => `${mv.wohnung.wohnobjekt.name} · ${mv.wohnung.bezeichnung}`;
  // Sortiert wird nach dem Nachnamen (letztes Wort des Namens), angezeigt wird der Name wie erfasst.
  const namen = (mv: T) => namenNachNachname(mv.mieter.map((m) => m.name));
  const schluessel = (mv: MieterListenEintrag<T>): (string | number | null)[] => {
    switch (p.sortierung.spalte) {
      case "mieter":
        return [namen(mv), wohnung(mv), mv.beginn.getTime()];
      case "wohnung":
        return [wohnung(mv), mv.beginn.getTime(), namen(mv)];
      case "beginn":
        return [mv.beginn.getTime(), wohnung(mv), namen(mv)];
    }
  };
  return sortiere(gefiltert, schluessel, p.sortierung.richtung);
}

/** Anzahl je Status (für die Beschriftung der Filter), unabhängig vom Statusfilter. */
export function zaehleStatus(liste: readonly MietverhaeltnisZeile[], heute: Date): Record<MietStatus, number> {
  const zahl: Record<MietStatus, number> = { aktuell: 0, frueher: 0, kuenftig: 0 };
  for (const mv of liste) zahl[mietStatus(mv, heute)]++;
  return zahl;
}
