// Gewerke der Handwerker und Versorger (Paket „kontakte“) und die Reihenfolge, in der der Schadensdialog Kontakte anbietet.
// Reine Daten und Funktionen (Server und Browser).
//
// Schadenskategorie → passende Gewerke:
//
//   Kategorie       Gewerke
//   -------------   ---------------------------------------------------------------
//   WASSER          Sanitär/Heizung
//   HEIZUNG         Sanitär/Heizung, Schornsteinfeger
//   ELEKTRO         Elektro
//   FENSTER_TUEREN  Schreiner/Fenster, Schlüsseldienst
//   SCHIMMEL        Maler, Sanitär/Heizung (Ursache Feuchte), Dach
//   GERAET          Hausgeräte, Elektro
//   AUSSEN          Dach, Garten/Winterdienst
//   SONSTIGES       keines – dann zählen nur Ort und „bevorzugt“
//
// Reihenfolge der Angebote (Entscheidung des Eigentümers):
//   1. am Objekt, bevorzugt und mit passendem Gewerk
//   2. übrige am Objekt
//   3. allgemeine Kontakte (für alle Objekte), die nicht zusätzlich an diesem Objekt stehen
// Innerhalb von 2 und 3 stehen passende vor nicht passenden, bevorzugte vor den übrigen, dann Handwerker, Hausmeister und
// Versorger vor den anderen Rollen, zuletzt der Name.

import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { vergleicheText } from "@/lib/listen";
import type { SchadenKategorie } from "@/lib/schaeden/arten";

/** Reihenfolge wie im Enum `Gewerk` des Schemas. */
export const GEWERKE = [
  "SANITAER_HEIZUNG",
  "ELEKTRO",
  "MALER",
  "SCHREINER_FENSTER",
  "DACH",
  "SCHLUESSELDIENST",
  "GARTEN_WINTERDIENST",
  "REINIGUNG",
  "SCHORNSTEINFEGER",
  "HAUSGERAETE",
  "SONSTIGES",
] as const;
export type Gewerk = (typeof GEWERKE)[number];

export const GEWERK_BEZEICHNUNG: Record<Gewerk, string> = {
  SANITAER_HEIZUNG: "Sanitär/Heizung",
  ELEKTRO: "Elektro",
  MALER: "Maler",
  SCHREINER_FENSTER: "Schreiner/Fenster",
  DACH: "Dach",
  SCHLUESSELDIENST: "Schlüsseldienst",
  GARTEN_WINTERDIENST: "Garten/Winterdienst",
  REINIGUNG: "Reinigung",
  SCHORNSTEINFEGER: "Schornsteinfeger",
  HAUSGERAETE: "Hausgeräte",
  SONSTIGES: "Sonstiges",
};

/** Rollen mit Gewerk und „bevorzugt“. */
export const ROLLEN_MIT_GEWERK = ["HANDWERKER", "VERSORGER"] as const;

export function hatGewerke(rolle: string): boolean {
  return (ROLLEN_MIT_GEWERK as readonly string[]).includes(rolle);
}

/** „Elektro, Dach“ in fester Reihenfolge; ohne Gewerk leer. */
export function gewerkeText(gewerke: readonly string[]): string {
  return GEWERKE.filter((g) => gewerke.includes(g))
    .map((g) => GEWERK_BEZEICHNUNG[g])
    .join(", ");
}

const PASSEND: Record<SchadenKategorie, readonly Gewerk[]> = {
  WASSER: ["SANITAER_HEIZUNG"],
  HEIZUNG: ["SANITAER_HEIZUNG", "SCHORNSTEINFEGER"],
  ELEKTRO: ["ELEKTRO"],
  FENSTER_TUEREN: ["SCHREINER_FENSTER", "SCHLUESSELDIENST"],
  SCHIMMEL: ["MALER", "SANITAER_HEIZUNG", "DACH"],
  GERAET: ["HAUSGERAETE", "ELEKTRO"],
  AUSSEN: ["DACH", "GARTEN_WINTERDIENST"],
  SONSTIGES: [],
};

export function gewerkPasst(kategorie: SchadenKategorie, gewerke: readonly string[]): boolean {
  return PASSEND[kategorie].some((g) => gewerke.includes(g));
}

export interface HandwerkerAngebot {
  id: string;
  name: string;
  firma: string | null;
  rolle: string;
  gewerke: string[];
  bevorzugt: boolean;
  /** dem Objekt des Schadens zugeordnet; sonst allgemein (oder der bisherige Handwerker, der dort nicht mehr steht) */
  amObjekt: boolean;
}

const ROLLEN_ZUERST = ["HANDWERKER", "HAUSMEISTER", "VERSORGER"];

/** Kopie in der Reihenfolge aus dem Dateikopf. */
export function sortiereHandwerker<T extends HandwerkerAngebot>(liste: readonly T[], kategorie: SchadenKategorie): T[] {
  const rang = (k: T): number[] => {
    const passt = gewerkPasst(kategorie, k.gewerke);
    const gruppe = !k.amObjekt ? 2 : passt && k.bevorzugt ? 0 : 1;
    const rolle = ROLLEN_ZUERST.indexOf(k.rolle);
    return [gruppe, passt ? 0 : 1, k.bevorzugt ? 0 : 1, rolle < 0 ? ROLLEN_ZUERST.length : rolle];
  };
  return liste
    .map((k) => ({ k, r: rang(k) }))
    .sort((a, b) => {
      for (let i = 0; i < a.r.length; i++) if (a.r[i] !== b.r[i]) return a.r[i]! - b.r[i]!;
      return vergleicheText(a.k.firma || kontaktAnzeigeName(a.k), b.k.firma || kontaktAnzeigeName(b.k)) || (a.k.id < b.k.id ? -1 : 1);
    })
    .map((x) => x.k);
}
