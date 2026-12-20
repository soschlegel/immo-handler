// Seite /wohnungen (Einheiten): Filter (Wohnobjekt, Art, Nutzung), Sortierung und Summen über alle Einheiten.
// Reine Funktionen.

import { EINHEIT_ARTEN, type EinheitArt, type Nutzung } from "./nutzung";
import { auswahl, leseSortierung, namenNachNachname, parameter, sortiere, type Sortierung, type Suchparameter } from "./listen";

export const WOHNUNG_SPALTEN = ["objekt", "bezeichnung", "flaeche", "mieter"] as const;
export type WohnungSpalte = (typeof WOHNUNG_SPALTEN)[number];
/** Nutzung zum Stichtag (`nutzungAm`); „leer“ = weder vermietet noch selbst genutzt. */
export const BELEGUNGEN = ["alle", "vermietet", "selbst", "leer"] as const;
export type Belegung = (typeof BELEGUNGEN)[number];

export const WOHNUNG_STANDARD_SORTIERUNG: Sortierung<WohnungSpalte> = { spalte: "objekt", richtung: "auf" };

export interface WohnungsListenParameter {
  /** Id eines Wohnobjekts oder "" (alle) */
  objekt: string;
  /** Art der Einheit oder "" (alle) */
  art: EinheitArt | "";
  belegung: Belegung;
  sortierung: Sortierung<WohnungSpalte>;
}

export function leseWohnungsParameter(s: Suchparameter): WohnungsListenParameter {
  return {
    objekt: parameter(s, "objekt"),
    art: auswahl(parameter(s, "art"), ["", ...EINHEIT_ARTEN] as const, ""),
    belegung: auswahl(parameter(s, "belegung"), BELEGUNGEN, "alle"),
    sortierung: leseSortierung(parameter(s, "sort"), WOHNUNG_SPALTEN, WOHNUNG_STANDARD_SORTIERUNG),
  };
}

export interface WohnungsZeile {
  id: string;
  art: EinheitArt;
  bezeichnung: string;
  lage: string | null;
  wohnflaecheQm: number | null;
  wohnobjekt: { id: string; name: string };
  nutzung: Nutzung;
  /** Beginn der laufenden Selbstnutzung */
  selbstSeit: Date | null;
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
      (!p.art || w.art === p.art) &&
      (p.belegung === "alle" || p.belegung === w.nutzung),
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
  selbst: number;
  leer: number;
  /** Summe der erfassten Wohnflächen (auf zwei Stellen gerundet) und Anzahl Wohnungen ohne Angabe */
  flaecheQm: number;
  ohneFlaeche: number;
}

export function wohnungsSummen(liste: readonly WohnungsZeile[]): WohnungsSummen {
  const zahl = (n: Nutzung) => liste.filter((w) => w.nutzung === n).length;
  const flaeche = liste.reduce((s, w) => s + (w.wohnflaecheQm ?? 0), 0);
  return {
    anzahl: liste.length,
    vermietet: zahl("vermietet"),
    selbst: zahl("selbst"),
    leer: zahl("leer"),
    flaecheQm: Math.round(flaeche * 100) / 100,
    ohneFlaeche: liste.filter((w) => w.wohnflaecheQm === null).length,
  };
}
