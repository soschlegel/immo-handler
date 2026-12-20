// Seite /wohnungen: Filter (Wohnobjekt, vermietet/leer), Sortierung und Summen über alle Wohnungen. Reine Funktionen.

import { auswahl, leseSortierung, namenNachNachname, parameter, sortiere, type Sortierung, type Suchparameter } from "./listen";

export const WOHNUNG_SPALTEN = ["objekt", "bezeichnung", "flaeche", "mieter"] as const;
export type WohnungSpalte = (typeof WOHNUNG_SPALTEN)[number];
export const BELEGUNGEN = ["alle", "vermietet", "leer"] as const;
export type Belegung = (typeof BELEGUNGEN)[number];

export const WOHNUNG_STANDARD_SORTIERUNG: Sortierung<WohnungSpalte> = { spalte: "objekt", richtung: "auf" };

export interface WohnungsListenParameter {
  /** Id eines Wohnobjekts oder "" (alle) */
  objekt: string;
  belegung: Belegung;
  sortierung: Sortierung<WohnungSpalte>;
}

export function leseWohnungsParameter(s: Suchparameter): WohnungsListenParameter {
  return {
    objekt: parameter(s, "objekt"),
    belegung: auswahl(parameter(s, "belegung"), BELEGUNGEN, "alle"),
    sortierung: leseSortierung(parameter(s, "sort"), WOHNUNG_SPALTEN, WOHNUNG_STANDARD_SORTIERUNG),
  };
}

export interface WohnungsZeile {
  id: string;
  bezeichnung: string;
  lage: string | null;
  wohnflaecheQm: number | null;
  wohnobjekt: { id: string; name: string };
  /** laufendes Mietverhältnis */
  aktuell: { id: string; mieter: string[] } | null;
  /** nächstes künftiges Mietverhältnis (Beginn nach heute) */
  naechstes: { id: string; beginn: Date; mieter: string[] } | null;
}

/** Filtert und sortiert; bei Gleichstand nach Wohnobjekt und Bezeichnung (stabil). */
export function wohnungenFuerListe<T extends WohnungsZeile>(liste: readonly T[], p: WohnungsListenParameter): T[] {
  const gefiltert = liste.filter(
    (w) =>
      (!p.objekt || w.wohnobjekt.id === p.objekt) &&
      (p.belegung === "alle" || (p.belegung === "vermietet") === (w.aktuell !== null)),
  );
  const schluessel = (w: T): (string | number | null)[] => {
    const grund = [w.wohnobjekt.name, w.bezeichnung];
    switch (p.sortierung.spalte) {
      case "objekt":
        return grund;
      case "bezeichnung":
        return [w.bezeichnung, w.wohnobjekt.name];
      case "flaeche":
        return [w.wohnflaecheQm, ...grund];
      case "mieter":
        return [w.aktuell ? namenNachNachname(w.aktuell.mieter) : null, ...grund];
    }
  };
  return sortiere(gefiltert, schluessel, p.sortierung.richtung);
}

export interface WohnungsSummen {
  anzahl: number;
  vermietet: number;
  leer: number;
  /** Summe der erfassten Wohnflächen (auf zwei Stellen gerundet) und Anzahl Wohnungen ohne Angabe */
  flaecheQm: number;
  ohneFlaeche: number;
}

export function wohnungsSummen(liste: readonly WohnungsZeile[]): WohnungsSummen {
  const vermietet = liste.filter((w) => w.aktuell).length;
  const flaeche = liste.reduce((s, w) => s + (w.wohnflaecheQm ?? 0), 0);
  return {
    anzahl: liste.length,
    vermietet,
    leer: liste.length - vermietet,
    flaecheQm: Math.round(flaeche * 100) / 100,
    ohneFlaeche: liste.filter((w) => w.wohnflaecheQm === null).length,
  };
}
