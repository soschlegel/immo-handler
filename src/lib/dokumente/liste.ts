// Dokumentenliste in Abschnitten (Paket „dokumente2“): filtern, nach Abschnitt und bei Abrechnungen und Rechnungen nach Jahr gliedern, ältere
// Fassungen hinter die neueste stellen. Reine Funktionen; leere Abschnitte und Jahre kommen nicht vor.

import { ABSCHNITTE, abschnittVon, JE_JAHR, listenJahr, type Abschnitt } from "./abschnitt";
import { sucheDokumente } from "./auswahl";
import { neuesteZuerst, type DokumentEintrag } from "./eintrag";
import { gruppiereFassungen, type Fassungen } from "./fassungen";

/** Ab so vielen Dokumenten stehen Suche und Filter über der Liste. */
export const FILTER_AB = 10;

export interface ListenFilter {
  suche: string;
  abschnitt: Abschnitt | "";
  jahr: number | null;
  nurFreigegebene: boolean;
}
export const OHNE_FILTER: ListenFilter = { suche: "", abschnitt: "", jahr: null, nurFreigegebene: false };

export const istGefiltert = (f: ListenFilter) => f.suche.trim() !== "" || f.abschnitt !== "" || f.jahr !== null || f.nurFreigegebene;

export function filtere<T extends DokumentEintrag>(dokumente: readonly T[], f: ListenFilter): T[] {
  return sucheDokumente(dokumente, f.suche).filter(
    (d) => (!f.abschnitt || abschnittVon(d) === f.abschnitt) && (f.jahr === null || listenJahr(d) === f.jahr) && (!f.nurFreigegebene || d.fuerMieter),
  );
}

export interface JahresGruppe<T> {
  /** null: ohne Jahresüberschrift */
  jahr: number | null;
  /** Zahl der Dokumente samt älteren Fassungen */
  anzahl: number;
  eintraege: Fassungen<T>[];
}
export interface AbschnittGruppe<T> {
  abschnitt: Abschnitt;
  anzahl: number;
  gruppen: JahresGruppe<T>[];
}

export function gliedere<T extends DokumentEintrag>(dokumente: readonly T[]): AbschnittGruppe<T>[] {
  const sortiert = [...dokumente].sort(neuesteZuerst);
  return ABSCHNITTE.flatMap((abschnitt) => {
    const liste = sortiert.filter((d) => abschnittVon(d) === abschnitt);
    if (liste.length === 0) return [];
    const jahre: (number | null)[] = JE_JAHR.has(abschnitt) ? [...new Set(liste.map(listenJahr))].sort((a, b) => b - a) : [null];
    return [
      {
        abschnitt,
        anzahl: liste.length,
        gruppen: jahre.map((jahr) => {
          const teil = jahr === null ? liste : liste.filter((d) => listenJahr(d) === jahr);
          return { jahr, anzahl: teil.length, eintraege: gruppiereFassungen(teil) };
        }),
      },
    ];
  });
}

/** Jahre für den Filter, neuestes zuerst. */
export const jahreIn = (dokumente: readonly DokumentEintrag[]) => [...new Set(dokumente.map(listenJahr))].sort((a, b) => b - a);
