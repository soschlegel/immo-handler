// Gekürzte Dokumentenliste (Paket „objektseite“): Je Abschnitt bzw. Jahr stehen die neuesten Einträge offen, der Rest klappt
// auf. Bei langen Listen schickt der Server nur diese Vorschau mit den Zahlen; der Browser lädt die ganze Liste nach, sobald
// jemand aufklappt, sucht oder filtert. Reine Funktionen; Zahlen in `src/lib/kurzliste.ts`.

import type { Abschnitt } from "./abschnitt";
import type { DokumentEintrag } from "./eintrag";
import type { Fassungen } from "./fassungen";
import { gliedere, jahreIn, type ListenFilter } from "./liste";
import { SCHRITT, SICHTBAR } from "@/lib/kurzliste";

export interface KurzeGruppe<T> {
  /** null: ohne Jahresüberschrift */
  jahr: number | null;
  /** Dokumente samt älteren Fassungen */
  anzahl: number;
  /** Zeilen der Gruppe (Fassungen zusammengefasst); `eintraege` kann kürzer sein */
  zeilen: number;
  eintraege: Fassungen<T>[];
}
export interface KurzerAbschnitt<T> {
  abschnitt: Abschnitt;
  anzahl: number;
  gruppen: KurzeGruppe<T>[];
}
export interface ListenVorschau<T> {
  gesamt: number;
  jahre: number[];
  /** Es gibt für Mieter freigegebene Dokumente (Filter) */
  freigegebene: boolean;
  /** Dokumente, deren Titel nach Dateiname aussieht */
  technischeTitel: number;
  abschnitte: KurzerAbschnitt<T>[];
}

/** Gliederung mit höchstens `grenze` Einträgen je offener Gruppe; ein zugeklapptes Jahr kommt ohne Einträge. */
export function gliedereKurz<T extends DokumentEintrag>(dokumente: readonly T[], grenze = Infinity): KurzerAbschnitt<T>[] {
  return gliedere(dokumente).map((a) => ({
    ...a,
    gruppen: a.gruppen.map((g, nr) => ({ ...g, zeilen: g.eintraege.length, eintraege: grenze === Infinity ? g.eintraege : g.eintraege.slice(0, nr === 0 ? grenze : 0) })),
  }));
}

export function listenVorschau<T extends DokumentEintrag & { titelVorschlag: unknown }>(dokumente: readonly T[], grenze = SICHTBAR): ListenVorschau<T> {
  return {
    gesamt: dokumente.length,
    jahre: jahreIn(dokumente),
    freigegebene: dokumente.some((d) => d.fuerMieter),
    technischeTitel: dokumente.filter((d) => d.titelVorschlag !== null).length,
    abschnitte: gliedereKurz(dokumente, grenze),
  };
}

/** Offen stehende Einträge je Gruppe: beim Suchen alle Treffer, mit Filter ein ganzer Schritt, sonst die ersten. */
export function grenzeFuer(f: ListenFilter, gefiltert: boolean): number {
  if (f.suche.trim() !== "") return Infinity;
  return gefiltert ? SCHRITT : SICHTBAR;
}
