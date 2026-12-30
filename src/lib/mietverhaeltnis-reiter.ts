// Reiter am Mietverhältnis (Seite /mietverhaeltnisse/[id], Paket „mietreiter“) und wohin frühere Adressen führen. Namen und Reihenfolge:
// `reiter.ts`. Bis 0.2.99 stand alles auf einer Seite. Mechanik wie am Wohnobjekt (`detail-reiter.ts`). Reine Funktionen, auch für Links.

import { detailReiter } from "./detail-reiter";
import { formularName } from "./formular/adresse";
import { FRUEHERE_REITER, reiterVon, UMGEZOGEN, type ReiterVon } from "./reiter";

export type MvBereich = ReiterVon<"mietverhaeltnis">;
export const MV_REITER = reiterVon("mietverhaeltnis");

/** Abschnitte mit Anker (`#kaution`) und ihr Reiter. */
export const MV_ABSCHNITTE = {
  mietkonto: "geld",
  mahnungen: "geld",
  miete: "geld",
  mietanpassung: "geld",
  kaution: "geld",
  bankverbindung: "geld",
  mietvertrag: "vertrag",
  kuendigung: "vertrag",
  uebergaben: "vertrag",
  wohnungsgeber: "vertrag",
  abrechnungen: "geld",
  dokumente: "dokumente",
  emails: "dokumente",
  gesendet: "dokumente",
  "an-der-wohnung": "dokumente",
  schaeden: "vorgaenge",
  aufgaben: "vorgaenge",
} as const satisfies Record<string, MvBereich>;
export type MvAbschnitt = keyof typeof MV_ABSCHNITTE;

/** Anker bis 0.2.99, die anders beginnen als ihr Abschnitt; „mietkonto-titel“, „kaution-titel“ usw. erkennt der Kern am Anfang. */
const FRUEHERE_ANKER: Record<string, MvAbschnitt> = {
  aufhebung: "kuendigung",
};

/** Einzelne Einträge (`#aufgabe-<id>`). */
const EINTRAGS_ANKER: Record<string, MvAbschnitt> = {
  aufgabe: "aufgaben",
};

/**
 * Formulare im Detailfeld (`?formular=mietstufe:<id>`) und ihr Abschnitt; die übrigen (weitere Kontakte) stehen auf der Übersicht.
 * „Mietzahlung erfassen“ fehlt hier mit Absicht: Der Knopf steht im Kopf jedes Reiters, Speichern soll den offenen nicht wechseln.
 */
export const MV_FORMULARE: Record<string, MvAbschnitt> = {
  mietstufe: "miete",
  kautionsbewegung: "kaution",
  kuendigung: "kuendigung",
  "auszug-aufgaben": "kuendigung",
  vorgangsdokument: "kuendigung",
  vertragsexemplar: "mietvertrag",
  vertragsanlage: "mietvertrag",
  vertragsdokument: "mietvertrag",
  wohnungsgeber: "wohnungsgeber",
  auszugsbestaetigung: "wohnungsgeber",
  dokument: "dokumente",
  "titel-vorschlaege": "dokumente",
  schaden: "schaeden",
  aufgabe: "aufgaben",
};

export const MV_SEITE = detailReiter<MvBereich, MvAbschnitt>({
  pfad: "/mietverhaeltnisse",
  reiter: MV_REITER,
  abschnitte: MV_ABSCHNITTE,
  fruehereAnker: FRUEHERE_ANKER,
  eintragsAnker: EINTRAGS_ANKER,
  fruehereReiter: FRUEHERE_REITER.mietverhaeltnis,
  umgezogen: UMGEZOGEN.mietverhaeltnis,
  formulare: MV_FORMULARE,
});

/** Adresse eines Reiters am Mietverhältnis bzw. mit Sprung zum Abschnitt. */
export const mvReiterHref = MV_SEITE.reiterHref;
export const mvAbschnittHref = MV_SEITE.abschnittHref;

/** „Mietzahlung erfassen“ gleich offen, dahinter das Mietkonto (Paket „feinschliff“). */
export const mietzahlungHref = (id: string): string => MV_SEITE.formularHref(id, "geld", formularName("mietzahlung"));
