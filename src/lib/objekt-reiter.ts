// Reiter am Wohnobjekt (Seite /wohnobjekte/[id], Paket „objektseite“) und wohin alte Adressen führen. Im Bestand:
// Übersicht | Einheiten | Dokumente | Geld | Vorgänge (`?reiter=`), dazu die eigenen Seiten Zustand, Kaufrechner …
// Kaufkandidaten und verworfene Objekte haben wenig Einträge und schon sechs Reiter: Dort bleibt alles auf der Übersicht
// (`gefaltet`), dieselben Adressen springen zum Abschnitt. Reine Funktionen, auch für Links.

import { detailReiter } from "./detail-reiter";

export const OBJEKT_REITER = [
  // Ein Reiter je Zeile. Ids nie umbenennen (AGENTS.md, „Reiter-Ids nie umbenennen“).
  "uebersicht",
  "einheiten",
  "dokumente",
  "geld",
  "vorgaenge",
] as const;
export type ObjektBereich = (typeof OBJEKT_REITER)[number];

/** Abschnitte mit Anker (`#zaehler`) und ihr Reiter. */
export const OBJEKT_ABSCHNITTE = {
  einheiten: "einheiten",
  zaehler: "einheiten",
  dokumente: "dokumente",
  buchungen: "geld",
  vertraege: "geld",
  // nach den Buchungen: Der erste Abschnitt eines Reiters ist das Sprungziel ohne Anker (Kaufkandidat)
  verbrauchserfassung: "geld",
  schaeden: "vorgaenge",
  aufgaben: "vorgaenge",
  emails: "vorgaenge",
} as const satisfies Record<string, ObjektBereich>;
export type ObjektAbschnitt = keyof typeof OBJEKT_ABSCHNITTE;

/** Anker der Objektseite bis 0.2.96 (Überschriften, teils mit angehängter Id: „vertraege-<id>“). */
const FRUEHERE_ANKER: Record<string, ObjektAbschnitt> = {
  "wohnungen-titel": "einheiten",
  darlehen: "buchungen",
  abschreibung: "buchungen",
  wirtschaftsgueter: "buchungen",
};

/** Formulare im Detailfeld (`?formular=buchung:<id>`) und der Abschnitt, in dem ihr Knopf steht; die übrigen stehen auf der Übersicht. */
const FORMULAR_ABSCHNITT: Record<string, ObjektAbschnitt> = {
  zaehler: "zaehler",
  zaehlerstand: "zaehler",
  dokument: "dokumente",
  "titel-vorschlaege": "dokumente",
  verbrauchserfassung: "verbrauchserfassung",
  "verbrauchserfassung-aufgabe": "verbrauchserfassung",
  buchung: "buchungen",
  darlehen: "buchungen",
  abschreibung: "buchungen",
  wirtschaftsgut: "buchungen",
  vertrag: "vertraege",
  schaden: "schaeden",
  aufgabe: "aufgaben",
};

/** Mechanik wie am Mietverhältnis (`detail-reiter.ts`). */
export const OBJEKT_SEITE = detailReiter<ObjektBereich, ObjektAbschnitt>({
  pfad: "/wohnobjekte",
  reiter: OBJEKT_REITER,
  abschnitte: OBJEKT_ABSCHNITTE,
  fruehereAnker: FRUEHERE_ANKER,
  formulare: FORMULAR_ABSCHNITT,
});

export const { abschnittZuAnker, abschnittZuFormular } = OBJEKT_SEITE;

/**
 * Welcher Reiter offen ist. `gefaltet`: alles steht auf der Übersicht. `eintraege`: Einträge am Objekt lesbar; wer nur einzelne
 * Einheiten sieht, hat Übersicht und Einheiten.
 */
export function waehleObjektReiter(roh: string | string[] | undefined, o: { gefaltet: boolean; eintraege: boolean; formular?: string | string[] }) {
  return OBJEKT_SEITE.waehle(roh, { gefaltet: o.gefaltet, formular: o.formular, nur: o.eintraege ? undefined : ["uebersicht", "einheiten"] });
}

/** Adresse eines Reiters am Wohnobjekt bzw. mit Sprung zum Abschnitt. */
export const objektReiterHref = OBJEKT_SEITE.reiterHref;
export const objektAbschnittHref = OBJEKT_SEITE.abschnittHref;
