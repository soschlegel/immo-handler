// Gemeinsames Schema der Reiter an Wohnobjekt, Einheit und Mietverhältnis (Paket „reiter“): dieselben Namen in derselben Reihenfolge. Alle drei
// Leisten entstehen aus dieser Liste; was in welchem Reiter steht, sagen die Tabellen in `objekt-reiter.ts`, `einheit-reiter.ts` und
// `mietverhaeltnis-reiter.ts` (Mechanik: `detail-reiter.ts`). Reine Daten und Funktionen.
//
// Die Ordnung: Übersicht · worum es an dieser Seite geht (Einheiten, Vermietung, Vertrag) · Geld · Dokumente & Post · Vorgänge · Weiteres.
// Einzige Ausnahme: „Kauf“ steht bei Einheiten von Kaufkandidaten direkt hinter der Übersicht (`sichtbareEinheitReiter`).
// Abrechnungen stehen überall unter „Geld“, Aufgaben, Schäden und Versorger & Wartung überall unter „Vorgänge“, Zähler für sich.

export type ReiterSeite = "wohnobjekt" | "wohnung" | "mietverhaeltnis";

interface ReiterEintrag {
  id: string;
  titel: string;
  /** so heißt er sichtbar am Handy; vorgelesen wird immer der ganze Titel, der deshalb damit beginnt */
  kurz?: string;
  seiten: readonly ReiterSeite[];
  /** eigene Seite (`/wohnobjekte/[id]/zustand`) statt `?reiter=` */
  eigeneSeite?: true;
}

/** Ein Reiter je Zeile, in der Reihenfolge aller Leisten. Ids nie umbenennen (AGENTS.md); fällt einer weg, kommt er in `FRUEHERE_REITER`. */
export const REITER_SCHEMA = [
  { id: "uebersicht", titel: "Übersicht", seiten: ["wohnobjekt", "wohnung", "mietverhaeltnis"] },
  { id: "einheiten", titel: "Einheiten", seiten: ["wohnobjekt"] },
  { id: "vermietung", titel: "Vermietung", seiten: ["wohnung"] },
  { id: "vertrag", titel: "Vertrag", seiten: ["mietverhaeltnis"] },
  { id: "geld", titel: "Geld", seiten: ["wohnobjekt", "wohnung", "mietverhaeltnis"] },
  { id: "dokumente", titel: "Dokumente & Post", kurz: "Dokumente", seiten: ["wohnobjekt", "wohnung", "mietverhaeltnis"] },
  { id: "vorgaenge", titel: "Vorgänge", seiten: ["wohnobjekt", "wohnung", "mietverhaeltnis"] },
  { id: "zaehler", titel: "Zähler", seiten: ["wohnobjekt", "wohnung"] },
  { id: "expose", titel: "Exposé", seiten: ["wohnung"] },
  { id: "kauf", titel: "Kauf", seiten: ["wohnung"] },
  { id: "rechner", titel: "Kaufrechner", seiten: ["wohnobjekt"], eigeneSeite: true },
  { id: "vorschlaege", titel: "Vorschläge", seiten: ["wohnobjekt"], eigeneSeite: true },
  { id: "zustand", titel: "Zustand", seiten: ["wohnobjekt"], eigeneSeite: true },
  { id: "besichtigung", titel: "Besichtigung", seiten: ["wohnobjekt"], eigeneSeite: true },
  { id: "unterlagen", titel: "Unterlagen", seiten: ["wohnobjekt"], eigeneSeite: true },
] as const satisfies readonly ReiterEintrag[];

type Eintrag = (typeof REITER_SCHEMA)[number];
export type ReiterId = Eintrag["id"];
type AnSeite<E, S extends ReiterSeite> = E extends { seiten: readonly (infer X)[] } ? (S extends X ? E : never) : never;

/** Reiter einer Seite, die in `?reiter=` stehen */
export type ReiterVon<S extends ReiterSeite> = Exclude<AnSeite<Eintrag, S>, { eigeneSeite: true }>["id"];
/** Reiter des Wohnobjekts mit eigener Seite */
export type EigeneSeite = Extract<Eintrag, { eigeneSeite: true }>["id"];

const alle: readonly ReiterEintrag[] = REITER_SCHEMA;

/** Reiter einer Seite in der gemeinsamen Reihenfolge, ohne die mit eigener Seite; der erste ist die Übersicht. */
export function reiterVon<S extends ReiterSeite>(seite: S): readonly ReiterVon<S>[] {
  return alle.filter((r) => r.seiten.includes(seite) && !r.eigeneSeite).map((r) => r.id as ReiterVon<S>);
}

/** Reiter des Wohnobjekts mit eigener Seite; sie stehen hinter allen anderen. */
export const EIGENE_SEITEN: readonly EigeneSeite[] = alle.filter((r) => r.eigeneSeite).map((r) => r.id as EigeneSeite);

/** Beschriftung für die Leiste, `kurz` nur, wenn der Name am Handy kürzer ist. */
export function reiterText(id: ReiterId): { text: string; kurz?: string } {
  const { titel, kurz } = alle.find((r) => r.id === id)!;
  return { text: titel, kurz };
}

/**
 * Netz für Lesezeichen und alte E-Mails, die einzige Stelle mit früheren Reiter-Ids (`?reiter=…`): neuer Reiter und Abschnitt, zu dem
 * gesprungen wird. Verweise in der App nennen immer die neuen Ids (Test `reiter-adressen.test.ts`).
 */
export const FRUEHERE_REITER = {
  wohnobjekt: {},
  wohnung: {
    // bis 0.2.126
    ueberblick: { reiter: "uebersicht" },
    mietverhaeltnisse: { reiter: "vermietung" },
    finanzen: { reiter: "geld" },
    // bis 0.2.62
    abrechnungen: { reiter: "geld", abschnitt: "abrechnungen" },
    aufgaben: { reiter: "vorgaenge", abschnitt: "aufgaben" },
    emails: { reiter: "dokumente", abschnitt: "emails" },
  },
  mietverhaeltnis: {
    // bis 0.2.126
    abrechnungen: { reiter: "geld", abschnitt: "abrechnungen" },
  },
} as const satisfies { [S in ReiterSeite]: Readonly<Record<string, { reiter: ReiterVon<S>; abschnitt?: string }>> };

/**
 * Abschnitte, die in einen anderen Reiter gewandert sind, obwohl es ihren früheren noch gibt. Anker (`?reiter=geld#vertraege`) führt
 * `AlterAnker` im Browser weiter, Formulare (`?reiter=geld&formular=vertrag:<id>`) der Server.
 */
export const UMGEZOGEN = {
  wohnobjekt: { einheiten: ["zaehler"], geld: ["vertraege"], vorgaenge: ["emails"] },
  wohnung: { dokumente: ["zaehler"] },
  mietverhaeltnis: {},
} as const satisfies { [S in ReiterSeite]: Partial<Record<ReiterVon<S>, readonly string[]>> };
