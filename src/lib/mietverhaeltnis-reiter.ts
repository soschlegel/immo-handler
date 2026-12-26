// Reiter am Mietverhältnis (Seite /mietverhaeltnisse/[id], Paket „mietreiter“) und wohin frühere Adressen führen: Übersicht | Geld |
// Vertrag | Abrechnungen | Dokumente & Post | Vorgänge (`?reiter=`). Bis 0.2.99 stand alles auf einer Seite. Mechanik wie am Wohnobjekt
// (`detail-reiter.ts`). Reine Funktionen, auch für Links.

import { detailReiter } from "./detail-reiter";

export const MV_REITER = [
  // Ein Reiter je Zeile. Ids nie umbenennen (AGENTS.md, „Reiter-Ids nie umbenennen“).
  "uebersicht",
  "geld",
  "vertrag",
  "abrechnungen",
  "dokumente",
  "vorgaenge",
] as const;
export type MvBereich = (typeof MV_REITER)[number];

export const MV_REITER_TITEL: Record<MvBereich, string> = {
  uebersicht: "Übersicht",
  geld: "Geld",
  vertrag: "Vertrag",
  abrechnungen: "Abrechnungen",
  dokumente: "Dokumente & Post",
  vorgaenge: "Vorgänge",
};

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
  abrechnungen: "abrechnungen",
  dokumente: "dokumente",
  emails: "dokumente",
  gesendet: "dokumente",
  schaeden: "vorgaenge",
  aufgaben: "vorgaenge",
} as const satisfies Record<string, MvBereich>;
export type MvAbschnitt = keyof typeof MV_ABSCHNITTE;

/** Anker bis 0.2.99, die anders beginnen als ihr Abschnitt; „mietkonto-titel“, „kaution-titel“ usw. erkennt der Kern am Anfang. */
const FRUEHERE_ANKER: Record<string, MvAbschnitt> = {
  aufhebung: "kuendigung",
};

/** Formulare im Detailfeld (`?formular=mietstufe:<id>`) und ihr Abschnitt; die übrigen (weitere Kontakte) stehen auf der Übersicht. */
export const MV_FORMULARE: Record<string, MvAbschnitt> = {
  mietstufe: "miete",
  kautionsbewegung: "kaution",
  kuendigung: "kuendigung",
  "auszug-aufgaben": "kuendigung",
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
  formulare: MV_FORMULARE,
});

/** Adresse eines Reiters am Mietverhältnis bzw. mit Sprung zum Abschnitt. */
export const mvReiterHref = MV_SEITE.reiterHref;
export const mvAbschnittHref = MV_SEITE.abschnittHref;
