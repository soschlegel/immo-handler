// Vorgang einer E-Mail oder eines Dokuments (Paket „vorgang“): zusätzlich zum Ort höchstens einer von Schaden, Aufgabe, Neuvermietung,
// Interessent, Kündigung. Reine Funktionen und Texte. Eine Abrechnung ist kein zusätzlicher Vorgang, sondern selbst der Ort (`dokument-ort.ts`);
// an ihrer Seite und in Filtern zählt sie trotzdem wie ein Vorgang (`BezugArt`).
//
// Was zusammenpasst (`passtZumOrt`): dasselbe Wohnobjekt, und Einheit bzw. Mietverhältnis widersprechen sich nicht. Fehlt eine Stufe auf einer
// Seite (Eintrag am Objekt, Schaden in der Einheit – oder umgekehrt), passt es: „derselbe Ort oder darüber oder darunter“. Das Mietverhältnis
// zählt nur bei der Kündigung; Schaden, Aufgabe und Neuvermietung gehören zu Objekt oder Einheit, auch wenn sie ein Mietverhältnis nennen.

import { aufgabeHref } from "@/lib/aufgabe-adresse";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";

export const VORGANG_ARTEN = ["schaden", "aufgabe", "neuvermietung", "interessent", "kuendigung"] as const;
export type VorgangArt = (typeof VORGANG_ARTEN)[number];

export interface Vorgang {
  art: VorgangArt;
  id: string;
}

/** Vorgang oder Abrechnung: wonach sich filtern lässt und was einen Abschnitt „E-Mails und Dokumente“ hat. */
export type BezugArt = VorgangArt | "abrechnung";
export interface Bezug {
  art: BezugArt;
  id: string;
}
export const BEZUG_ARTEN = [...VORGANG_ARTEN, "abrechnung"] as const satisfies readonly BezugArt[];

export const VORGANG_FELD = {
  schaden: "schadenId",
  aufgabe: "aufgabeId",
  neuvermietung: "neuvermietungId",
  interessent: "interessentId",
  kuendigung: "kuendigungId",
} as const satisfies Record<VorgangArt, string>;

export type VorgangFelder = Record<(typeof VORGANG_FELD)[VorgangArt], string | null>;

export const VORGANG_TEXT: Record<VorgangArt, { einzahl: string; mehrzahl: string; diesen: string; am: string }> = {
  schaden: { einzahl: "Schaden", mehrzahl: "Schäden", diesen: "Diesen Schaden", am: "am Schaden" },
  aufgabe: { einzahl: "Aufgabe", mehrzahl: "Aufgaben", diesen: "Diese Aufgabe", am: "an der Aufgabe" },
  neuvermietung: { einzahl: "Neuvermietung", mehrzahl: "Neuvermietungen", diesen: "Diese Neuvermietung", am: "an der Neuvermietung" },
  interessent: { einzahl: "Interessent", mehrzahl: "Interessenten", diesen: "Diesen Interessenten", am: "am Interessenten" },
  kuendigung: { einzahl: "Kündigung", mehrzahl: "Kündigungen", diesen: "Diese Kündigung", am: "an der Kündigung" },
};

export const OHNE_VORGANG: VorgangFelder = { schadenId: null, aufgabeId: null, neuvermietungId: null, interessentId: null, kuendigungId: null };
/** Prisma-Auswahl der Spalten */
export const VORGANG_SPALTEN = { schadenId: true, aufgabeId: true, neuvermietungId: true, interessentId: true, kuendigungId: true } as const;

export function vorgangFelder(v: Vorgang | null): VorgangFelder {
  return v ? { ...OHNE_VORGANG, [VORGANG_FELD[v.art]]: v.id } : { ...OHNE_VORGANG };
}

export function vorgangVon(x: Partial<VorgangFelder>): Vorgang | null {
  for (const art of VORGANG_ARTEN) {
    const id = x[VORGANG_FELD[art]];
    if (id) return { art, id };
  }
  return null;
}

/** „schaden:abc“ – Wert für Formular, REST und MCP */
export const vorgangSchluessel = (v: Bezug): string => `${v.art}:${v.id}`;

export const gleicherVorgang = (a: Vorgang | null, b: Vorgang | null): boolean => a?.art === b?.art && a?.id === b?.id;

function lese<A extends string>(arten: readonly A[], wert: unknown): { art: A; id: string } | null {
  if (typeof wert !== "string") return null;
  const [art, id, ...rest] = wert.trim().split(":");
  if (rest.length > 0 || !(arten as readonly string[]).includes(art) || !/^[A-Za-z0-9_-]{1,50}$/.test(id ?? "")) return null;
  return { art: art as A, id };
}
export const leseVorgang = (wert: unknown): Vorgang | null => lese(VORGANG_ARTEN, wert);
export const leseBezug = (wert: unknown): Bezug | null => lese(BEZUG_ARTEN, wert);

export function vorgangHref(v: Vorgang, mietverhaeltnisId?: string | null): string {
  switch (v.art) {
    case "schaden":
      return `/schaeden/${v.id}`;
    case "aufgabe":
      return aufgabeHref(v.id);
    case "neuvermietung":
      return `/neuvermietungen/${v.id}`;
    case "interessent":
      return `/interessenten/${v.id}`;
    case "kuendigung":
      return mietverhaeltnisId ? mvAbschnittHref(mietverhaeltnisId, "kuendigung") : "/mieter";
  }
}

/** Wo etwas liegt: Wohnobjekt immer, Einheit und Mietverhältnis soweit bekannt. */
export interface Lage {
  wohnobjektId: string;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
}

export function passtZumOrt(eintrag: Lage, vorgang: Lage): boolean {
  if (eintrag.wohnobjektId !== vorgang.wohnobjektId) return false;
  if (eintrag.wohnungId && vorgang.wohnungId && eintrag.wohnungId !== vorgang.wohnungId) return false;
  return !eintrag.mietverhaeltnisId || !vorgang.mietverhaeltnisId || eintrag.mietverhaeltnisId === vorgang.mietverhaeltnisId;
}

/** Ein Vorgang, wie ihn Listen, Auswahl und Schnittstellen nennen; nur für Vorgänge im Bereich der Person. */
export interface VorgangAngabe extends Vorgang {
  titel: string;
  /** Stand in einem Wort, z. B. „Beauftragt“ */
  stand: string;
  offen: boolean;
  href: string;
}

/** „Schaden: Heizung tropft“; Neuvermietung und Kündigung nennen sich im Titel selbst. */
export function vorgangText(v: Pick<VorgangAngabe, "art" | "titel">): string {
  const { einzahl } = VORGANG_TEXT[v.art];
  return v.titel.startsWith(einzahl) ? v.titel : `${einzahl}: ${v.titel}`;
}
