// Volltextsuche (Paket „Suche und Schnittstellen 2“): Aufbereitung der Eingabe, Zerlegen der Textauszüge,
// Rangfolge und Gruppierung. Reine Funktionen, auch im Browser nutzbar.

export const MIN_LAENGE = 2;
export const MAX_LAENGE = 200;
/** Höchstzahl der Wörter für den Präfix-/Teilwort-Vergleich (Stammdaten). */
export const MAX_WOERTER = 10;

/**
 * Markierungen für Treffer im Auszug (`ts_headline`): Zeichen aus dem privaten Unicode-Bereich, die aus dem
 * Quelltext vorher entfernt werden. Der Auszug wird nie als HTML ausgegeben, sondern in Abschnitte zerlegt.
 */
export const MARKE_START = "";
export const MARKE_ENDE = "";

export type Aufbereitet =
  | { ok: true; text: string; woerter: string[] }
  | { ok: false; grund: "leer" | "kurz" | "lang"; meldung: string };

export const MELDUNG_KURZ = `Bitte mindestens ${MIN_LAENGE} Zeichen eingeben.`;
export const MELDUNG_LANG = `Bitte höchstens ${MAX_LAENGE} Zeichen eingeben.`;

/**
 * Bereitet die Eingabe auf: Steuerzeichen und mehrfache Leerzeichen weg, Länge prüfen. `text` geht unverändert an
 * `websearch_to_tsquery` (verträgt jede Eingabe), `woerter` an den Teilwort-Vergleich der Stammdaten (ohne
 * Anführungszeichen, ohne führendes Minus, ohne „or“).
 */
export function bereiteSuchanfrageAuf(roh: unknown): Aufbereitet {
  const text = typeof roh === "string" ? roh.normalize("NFC").replace(/[\p{Cc}\p{Cf}\uE000-\uF8FF]/gu, " ").replace(/\s+/g, " ").trim() : "";
  if (text.length === 0) return { ok: false, grund: "leer", meldung: MELDUNG_KURZ };
  if (text.length > MAX_LAENGE) return { ok: false, grund: "lang", meldung: MELDUNG_LANG };
  if (text.length < MIN_LAENGE) return { ok: false, grund: "kurz", meldung: MELDUNG_KURZ };
  const woerter: string[] = [];
  for (const teil of text.split(" ")) {
    const wort = teil.replace(/"/g, "").replace(/^[-+]+/, "");
    if (!wort || /^or$/i.test(wort) || woerter.includes(wort.toLowerCase())) continue;
    woerter.push(wort.toLowerCase());
    if (woerter.length >= MAX_WOERTER) break;
  }
  return { ok: true, text, woerter };
}

/** Wort für `ILIKE '%…%'`: `\`, `%` und `_` maskieren. */
export function likeMuster(wort: string): string {
  return `%${wort.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Ein Abschnitt des Auszugs; `treffer` = hervorheben. */
export interface Abschnitt {
  text: string;
  treffer: boolean;
}

/**
 * Zerlegt einen Auszug mit Markierungen in Abschnitte. Unpaarige Markierungen werden ignoriert, Leerraum
 * zusammengefasst, benachbarte gleichartige Abschnitte verbunden. Null, wenn nichts übrig bleibt.
 */
export function zerlegeAuszug(roh: string | null | undefined): Abschnitt[] | null {
  if (!roh) return null;
  const abschnitte: Abschnitt[] = [];
  let treffer = false;
  let puffer = "";
  const abschliessen = () => {
    const text = puffer.replace(/\s+/g, " ");
    puffer = "";
    if (!text) return;
    const letzter = abschnitte.at(-1);
    if (letzter && letzter.treffer === treffer) letzter.text += text;
    else abschnitte.push({ text, treffer });
  };
  for (const zeichen of roh) {
    if (zeichen === MARKE_START || zeichen === MARKE_ENDE) {
      abschliessen();
      treffer = zeichen === MARKE_START;
    } else puffer += zeichen;
  }
  abschliessen();
  if (abschnitte.length > 0) {
    abschnitte[0].text = abschnitte[0].text.trimStart();
    abschnitte[abschnitte.length - 1].text = abschnitte[abschnitte.length - 1].text.trimEnd();
  }
  const ergebnis = abschnitte.filter((a) => a.text.length > 0);
  return ergebnis.length > 0 ? ergebnis : null;
}

/** Klartext eines Auszugs (ohne Hervorhebung). */
export function auszugText(a: Abschnitt[] | null): string {
  return a ? a.map((x) => x.text).join("") : "";
}

/** Minimale Form eines Treffers für Rangfolge und Gruppierung. */
export interface RangTreffer {
  id: string;
  rang: number;
  /** ISO-Datum oder -Zeitpunkt, null = ohne Datum (zuletzt). */
  datum: string | null;
  /** Wie gut der Name zur Eingabe passt (`namensStufe`, nur Ziele wie Einheiten und Mieter); fehlt = 0. */
  stufe?: number;
  /** Nach allen übrigen Treffern der Quelle einreihen (z. B. erledigte Aufgaben). */
  nachrangig?: boolean;
}

/** Rangfolge innerhalb einer Quelle: nachrangige zuletzt, sonst der besser passende Name, Relevanz absteigend, dann Datum absteigend (ohne Datum zuletzt), dann Id. */
export function vergleicheTreffer(a: RangTreffer, b: RangTreffer): number {
  if (Boolean(a.nachrangig) !== Boolean(b.nachrangig)) return a.nachrangig ? 1 : -1;
  if ((a.stufe ?? 0) !== (b.stufe ?? 0)) return (b.stufe ?? 0) - (a.stufe ?? 0);
  if (b.rang !== a.rang) return b.rang - a.rang;
  if (a.datum !== b.datum) {
    if (a.datum === null) return 1;
    if (b.datum === null) return -1;
    return a.datum < b.datum ? 1 : -1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Sortiert und kürzt auf `anzahl`; `mehr`, wenn es weitere Treffer gibt. */
export function begrenzeTreffer<T extends RangTreffer>(treffer: T[], anzahl: number): { treffer: T[]; mehr: boolean } {
  const sortiert = [...treffer].sort(vergleicheTreffer);
  return { treffer: sortiert.slice(0, anzahl), mehr: sortiert.length > anzahl };
}

export interface Gruppe<T> {
  quelle: string;
  bezeichnung: string;
  treffer: T[];
  mehr: boolean;
}

/** Gruppiert nach Quelle in der Reihenfolge der Quellen-Liste; leere Gruppen fallen weg. */
export function gruppiere<T extends RangTreffer>(
  quellen: readonly { name: string; bezeichnung: string }[],
  ergebnisse: Record<string, T[]>,
  anzahl: number,
): Gruppe<T>[] {
  const gruppen: Gruppe<T>[] = [];
  for (const q of quellen) {
    const roh = ergebnisse[q.name];
    if (!roh || roh.length === 0) continue;
    gruppen.push({ quelle: q.name, bezeichnung: q.bezeichnung, ...begrenzeTreffer(roh, anzahl) });
  }
  return gruppen;
}
