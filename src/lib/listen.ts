// Gemeinsame Bausteine der Übersichtslisten (Wohnungen, Mieter): Suchparameter lesen, Sortierung mit Richtung
// als ein Parameter („flaeche“ aufsteigend, „-flaeche“ absteigend), deutsche Sortierung, stabil. Reine Funktionen.

export type Suchparameter = Record<string, string | string[] | undefined>;
export type Richtung = "auf" | "ab";

export interface Sortierung<S extends string> {
  spalte: S;
  richtung: Richtung;
}

/** Erster Wert eines Suchparameters, getrimmt und begrenzt; fehlt er, "". */
export function parameter(s: Suchparameter, name: string, max = 100): string {
  const w = s[name];
  const text = Array.isArray(w) ? w[0] : w;
  return typeof text === "string" ? text.trim().slice(0, max) : "";
}

/** Wert aus einer festen Liste; Unbekanntes oder Leeres → Standard. */
export function auswahl<T extends string>(wert: string, erlaubt: readonly T[], standard: T): T {
  return (erlaubt as readonly string[]).includes(wert) ? (wert as T) : standard;
}

/** „spalte“ oder „-spalte“ → Sortierung; Unbekanntes → Standard. */
export function leseSortierung<S extends string>(wert: string, spalten: readonly S[], standard: Sortierung<S>): Sortierung<S> {
  const ab = wert.startsWith("-");
  const spalte = ab ? wert.slice(1) : wert;
  if (!(spalten as readonly string[]).includes(spalte)) return standard;
  return { spalte: spalte as S, richtung: ab ? "ab" : "auf" };
}

export function sortierungText<S extends string>(s: Sortierung<S>): string {
  return s.richtung === "ab" ? `-${s.spalte}` : s.spalte;
}

/** Klick auf eine Spaltenüberschrift: gleiche Spalte → Richtung umkehren, andere Spalte → aufsteigend. */
export function naechsteSortierung<S extends string>(aktuell: Sortierung<S>, spalte: S): Sortierung<S> {
  if (aktuell.spalte !== spalte) return { spalte, richtung: "auf" };
  return { spalte, richtung: aktuell.richtung === "auf" ? "ab" : "auf" };
}

/** Adresse mit Suchparametern; leere Werte und Standardwerte (`standard`) bleiben weg, damit Links kurz bleiben. */
export function listenHref(pfad: string, werte: Record<string, string>, standard: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(werte)) if (v && v !== standard[k]) p.set(k, v);
  const q = p.toString();
  return q ? `${pfad}?${q}` : pfad;
}

const SAMMLER = new Intl.Collator("de", { sensitivity: "base", numeric: true });

/** Deutscher Textvergleich (Umlaute wie Grundbuchstaben, Groß/klein egal, Zahlen numerisch: „W2“ vor „W10“). */
export function vergleicheText(a: string, b: string): number {
  return SAMMLER.compare(a, b);
}

/** Für Textfilter: klein, ohne Akzente/Umlaut-Punkte („Müller“ → „muller“). */
export function suchform(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("de");
}

const FIRMA = /(?:^|\s)(gmbh|mbh|ag|kg|ug|ohg|gbr|se|e\.\s?v\.|e\.\s?k\.|co\.?|stiftung|verein|genossenschaft|eg)(?:\s|$|\.)/i;

/**
 * Sortierschlüssel „Nachname zuerst“ für einen Namen, der in einem Feld erfasst ist: das letzte Wort gilt als
 * Nachname („Dr. Anna-Lena von Hohenberg“ → „Hohenberg Dr. Anna-Lena von“). Steht ein Komma im Namen
 * („Müller, Hans“) oder sieht er nach einer Firma aus („Beispiel GmbH“), bleibt er, wie er ist.
 */
export function nachnameZuerst(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (n.includes(",") || FIRMA.test(n)) return n;
  const i = n.lastIndexOf(" ");
  return i < 0 ? n : `${n.slice(i + 1)} ${n.slice(0, i)}`;
}

/** Sortierschlüssel für mehrere Mieter eines Mietverhältnisses: jeder Name mit dem Nachnamen zuerst. */
export function namenNachNachname(namen: readonly string[]): string {
  return namen.map(nachnameZuerst).join(", ");
}

type Schluessel = string | number | null;

/**
 * Sortiert stabil nach einem oder mehreren Schlüsseln. Der erste Schlüssel folgt der Richtung, die weiteren
 * sind immer aufsteigend (Gleichstand). Leere Werte (null, "") stehen in beiden Richtungen zuletzt.
 */
export function sortiere<T>(liste: readonly T[], schluessel: (x: T) => Schluessel[], richtung: Richtung): T[] {
  const mitIndex = liste.map((x, i) => ({ x, i, k: schluessel(x) }));
  mitIndex.sort((a, b) => {
    for (let n = 0; n < Math.max(a.k.length, b.k.length); n++) {
      const v = vergleicheSchluessel(a.k[n] ?? null, b.k[n] ?? null, n === 0 ? richtung : "auf");
      if (v !== 0) return v;
    }
    return a.i - b.i;
  });
  return mitIndex.map((e) => e.x);
}

function vergleicheSchluessel(a: Schluessel, b: Schluessel, richtung: Richtung): number {
  const leerA = a === null || a === "";
  const leerB = b === null || b === "";
  if (leerA || leerB) return leerA === leerB ? 0 : leerA ? 1 : -1;
  const v = typeof a === "number" && typeof b === "number" ? a - b : vergleicheText(String(a), String(b));
  return richtung === "ab" ? -v : v;
}
