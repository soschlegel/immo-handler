// Blättern für Listen von REST und MCP (Arten mit `blaettern`): Filter `offset` und `anzahl`, Antwort als Seite
// mit Gesamtanzahl, Wert für die nächste Seite und einem Hinweis, wenn es mehr gibt. Nichts wird still
// abgeschnitten. Die Dienste sortieren stabil (Id als letzter Schlüssel), damit zwischen Seiten nichts verloren geht.

import { EingabeFehler } from "@/server/access/fehler";
import type { Blatt } from "@/server/dienste/blatt";
import type { Filter, FilterDef } from "./arten";

/** Höchstzahl je Seite (und Standard, wie die frühere feste Grenze). */
export const SEITE_MAX = 200;

export const SEITEN_FILTER: FilterDef[] = [
  { name: "offset", typ: "zahl", beschreibung: "Ab diesem Eintrag (0 = Anfang). Für die nächste Seite den Wert aus weiter übernehmen." },
  { name: "anzahl", typ: "zahl", beschreibung: `Einträge je Seite (1–${SEITE_MAX}, Standard ${SEITE_MAX}).` },
];

/** Beschreibung der Antwortform (MCP-Werkzeug, docs/api.md). */
export const SEITEN_BESCHREIBUNG =
  "Liefert eine Seite: eintraege, gesamt (alle Treffer des Filters), offset, anzahl, weiter (offset der nächsten Seite oder null) und hinweis, wenn es mehr gibt.";

export interface SeitenWahl {
  offset: number;
  anzahl: number;
}

export interface Seite<T> {
  eintraege: T[];
  gesamt: number;
  offset: number;
  anzahl: number;
  /** offset der nächsten Seite; null, wenn dies die letzte ist */
  weiter: number | null;
  /** Hinweis für Menschen und Modelle, wenn nicht alles in dieser Antwort steht; sonst null */
  hinweis: string | null;
}

/** offset/anzahl aus den Filtern (REST liefert Zahlen ≥ 0, MCP ganze Zahlen ≥ 0). */
export function leseSeitenWahl(f: Filter): SeitenWahl {
  const offset = typeof f.offset === "number" ? f.offset : 0;
  const anzahl = typeof f.anzahl === "number" ? f.anzahl : SEITE_MAX;
  if (anzahl < 1 || anzahl > SEITE_MAX) {
    const meldung = `Bitte eine Anzahl von 1 bis ${SEITE_MAX} angeben.`;
    throw new EingabeFehler({ anzahl: meldung }, meldung);
  }
  return { offset, anzahl };
}

/** Seite mit `weiter` und Hinweis; `wort` in der Mehrzahl, z. B. „Dokumente“. */
export function alsSeite<T>(eintraege: T[], gesamt: number, w: SeitenWahl, wort: string): Seite<T> {
  const ende = w.offset + eintraege.length;
  const weiter = ende < gesamt ? ende : null;
  let hinweis: string | null = null;
  if (weiter !== null) {
    hinweis =
      `Nicht vollständig: ${eintraege.length ? `${w.offset + 1}–${ende}` : "keine"} von ${gesamt} ${wort}. ` +
      `Weitere mit offset=${weiter} abrufen oder den Filter enger fassen.`;
  } else if (w.offset > 0 && eintraege.length === 0 && gesamt > 0) {
    hinweis = `offset ${w.offset} liegt hinter dem Ende: es gibt ${gesamt} ${wort}. Mit offset=0 beginnen.`;
  }
  return { eintraege, gesamt, offset: w.offset, anzahl: w.anzahl, weiter, hinweis };
}

/** Seite aus einem Dienst mit Blatt (blatt.ts): in der Datenbank gezählt und geblättert, mit derselben Bedingung. */
export async function seiteAusDienst<T, U>(f: Filter, wort: string, lade: (blatt: Blatt) => Promise<T[]>, abbilden: (x: T) => U): Promise<Seite<U>> {
  const wahl = leseSeitenWahl(f);
  const blatt: Blatt = { ...wahl };
  const liste = await lade(blatt);
  return alsSeite(liste.map(abbilden), blatt.gesamt ?? liste.length, wahl, wort);
}

/**
 * Seite aus einer vollständigen Liste: nur, wo der Dienst nicht in der Datenbank blättern kann (Sortierung oder
 * Verbrauch im Speicher, z. B. Kontakte und Zählerstände je Ort) oder hier nicht geändert wird (Wohnobjekte).
 */
export function seiteAusListe<T, U>(f: Filter, wort: string, alle: T[], abbilden: (x: T) => U): Seite<U> {
  const wahl = leseSeitenWahl(f);
  return alsSeite(alle.slice(wahl.offset, wahl.offset + wahl.anzahl).map(abbilden), alle.length, wahl, wort);
}

/** offset/anzahl für Listen mit Seitennummer: anzahl wie überall, offset nur, wenn angegeben (sonst gilt seite). */
export function leseSeitenNummerWahl(f: Filter): { proSeite: number; offset?: number } {
  const wahl = leseSeitenWahl(f);
  return { proSeite: wahl.anzahl, ...(typeof f.offset === "number" ? { offset: wahl.offset } : {}) };
}

/** Antwort für Listen mit Seitennummer (Buchungen, Aufgaben, Verträge): einheitliche Seite, dazu seite und seiten. */
export function seiteMitNummer<T>(
  l: { eintraege: T[]; gesamt: number; seite: number; seiten: number; ab: number; proSeite: number },
  wort: string,
): Seite<T> & { seite: number; seiten: number } {
  return { ...alsSeite(l.eintraege, l.gesamt, { offset: l.ab, anzahl: l.proSeite }, wort), seite: l.seite, seiten: l.seiten };
}
