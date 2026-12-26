// Reiter am Wohnobjekt (Seite /wohnobjekte/[id], Paket „objektseite“) und wohin alte Adressen führen. Im Bestand:
// Übersicht | Einheiten | Dokumente | Geld | Vorgänge (`?reiter=`), dazu die eigenen Seiten Zustand, Kaufrechner …
// Kaufkandidaten und verworfene Objekte haben wenig Einträge und schon sechs Reiter: Dort bleibt alles auf der Übersicht
// (`gefaltet`), dieselben Adressen springen zum Abschnitt. Reine Funktionen, auch für Links.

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
  verbrauchserfassung: "geld",
  buchungen: "geld",
  vertraege: "geld",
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

const istAbschnitt = (wert: string): wert is ObjektAbschnitt => Object.hasOwn(OBJEKT_ABSCHNITTE, wert);

/** Abschnitt zu einem Anker (mit oder ohne „#“), auch zu einem früheren; null: gehört zu keinem oder zur Übersicht. */
export function abschnittZuAnker(anker: string): ObjektAbschnitt | null {
  const a = anker.replace(/^#/, "");
  for (const name of [a, a.split("-")[0]]) {
    if (istAbschnitt(name)) return name;
    if (Object.hasOwn(FRUEHERE_ANKER, name)) return FRUEHERE_ANKER[name];
  }
  return null;
}

/** Abschnitt zu einem Formular der Adresse („zaehlerstand-neu.<id>“, „buchung:<id>“). */
export function abschnittZuFormular(name: string): ObjektAbschnitt | null {
  const art = name.replace(/[:.].*$/, "").replace(/-neu$/, "");
  return Object.hasOwn(FORMULAR_ABSCHNITT, art) ? FORMULAR_ABSCHNITT[art] : null;
}

export interface ObjektReiterWahl {
  reiter: ObjektBereich;
  /** Sprung nach der Weiterleitung */
  abschnitt: ObjektAbschnitt | null;
  umleiten: boolean;
}

/**
 * Welcher Reiter offen ist. `gefaltet`: alles steht auf der Übersicht. `eintraege`: Einträge am Objekt lesbar; wer nur einzelne
 * Einheiten sieht, hat Übersicht und Einheiten.
 */
export function waehleObjektReiter(roh: string | string[] | undefined, o: { gefaltet: boolean; eintraege: boolean; formular?: string | string[] }): ObjektReiterWahl {
  const wert = Array.isArray(roh) ? roh[0] : roh;
  const formular = Array.isArray(o.formular) ? o.formular[0] : o.formular;
  const bleibt: ObjektReiterWahl = { reiter: "uebersicht", abschnitt: null, umleiten: false };
  const reiter = OBJEKT_REITER.find((r) => r === wert);
  if (!wert && formular && !o.gefaltet) {
    const abschnitt = abschnittZuFormular(formular);
    return abschnitt ? waehleObjektReiter(OBJEKT_ABSCHNITTE[abschnitt], { ...o, formular: undefined }).reiter === "uebersicht" ? bleibt : { reiter: OBJEKT_ABSCHNITTE[abschnitt], abschnitt, umleiten: true } : bleibt;
  }
  if (!reiter || reiter === "uebersicht") return bleibt;
  if (o.gefaltet) return { reiter: "uebersicht", abschnitt: ERSTER_ABSCHNITT[reiter], umleiten: true };
  if (!o.eintraege && reiter !== "einheiten") return { reiter: "uebersicht", abschnitt: null, umleiten: true };
  return { reiter, abschnitt: null, umleiten: false };
}

const ERSTER_ABSCHNITT: Record<Exclude<ObjektBereich, "uebersicht">, ObjektAbschnitt> = { einheiten: "einheiten", dokumente: "dokumente", geld: "buchungen", vorgaenge: "schaeden" };

/** Adresse eines Reiters am Wohnobjekt, auf Wunsch mit Sprung zum Abschnitt. */
export function objektReiterHref(wohnobjektId: string, reiter: ObjektBereich): string {
  return reiter === "uebersicht" ? `/wohnobjekte/${wohnobjektId}` : `/wohnobjekte/${wohnobjektId}?reiter=${reiter}`;
}
export function objektAbschnittHref(wohnobjektId: string, abschnitt: ObjektAbschnitt): string {
  return `${objektReiterHref(wohnobjektId, OBJEKT_ABSCHNITTE[abschnitt])}#${abschnitt}`;
}
