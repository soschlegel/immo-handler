// Aufteilung beschrifteter Werte (`Datenliste`, Paket „verdichten“): Was passt am Handy neben ein anderes Feld, was braucht die ganze
// Breite, und welche Felder sind leer und werden in einer Zeile gesammelt. Reine Funktionen über die übergebenen Werte.

import type { ReactNode } from "react";

export interface DatenEintrag {
  titel: string;
  wert: ReactNode;
  /** Von Natur aus langer Wert (Anschrift, Namen): eigene Zeile. Kurzer Text steht am Handy trotzdem neben dem nächsten. */
  breit?: boolean;
  /** Längerer Freitext (z. B. Notiz): steht getrennt unter der Liste, eingeklappt mit einer Zeile Vorschau; leer entfällt er. */
  aufklappbar?: boolean;
  /** Adresse, an der man den Wert nachträgt (Formularseite mit `feldAnker`); nur angeben, wenn die Person ändern darf */
  eintragen?: string | false;
}

/** So viele Zeichen passen bei 390 px in eine halbe Karte. */
export const KURZ_ZEICHEN = 20;

export function istLeer(wert: ReactNode): boolean {
  return wert === null || wert === undefined || wert === "" || typeof wert === "boolean";
}

/** Länge des Textes in einem Wert, auch in verschachtelten Elementen; Text, den erst eine Komponente erzeugt, zählt nicht. */
export function textLaenge(wert: ReactNode): number {
  if (typeof wert === "string" || typeof wert === "number") return String(wert).length;
  if (Array.isArray(wert)) return wert.reduce<number>((summe, w: ReactNode) => summe + textLaenge(w), 0);
  if (wert && typeof wert === "object" && "props" in wert) return textLaenge((wert.props as { children?: ReactNode }).children);
  return 0;
}

/** Braucht der Wert am Handy die ganze Breite? Reiner Text nach Länge und Zeilen, alles andere auch nach `breit`. */
export function brauchtBreite({ wert, breit }: Pick<DatenEintrag, "wert" | "breit">): boolean {
  if (typeof wert === "string" || typeof wert === "number") return textLaenge(wert) > KURZ_ZEICHEN || String(wert).includes("\n");
  return Boolean(breit) || textLaenge(wert) > KURZ_ZEICHEN;
}

/** Gefüllte Werte, leere Felder (für „Noch nicht eingetragen: …“) und Freitexte. */
export function teileEintraege(eintraege: readonly DatenEintrag[]): { werte: DatenEintrag[]; leere: DatenEintrag[]; texte: DatenEintrag[] } {
  const felder = eintraege.filter((e) => !e.aufklappbar);
  return {
    werte: felder.filter((e) => !istLeer(e.wert)),
    leere: felder.filter((e) => istLeer(e.wert)),
    texte: eintraege.filter((e) => e.aufklappbar && !istLeer(e.wert)),
  };
}

/** „Noch nicht eingetragen“, wenn man etwas davon nachtragen kann; sonst neutral, z. B. eine E-Mail ohne Kopie. */
export function leerSatz(leere: readonly DatenEintrag[]): string {
  return leere.some((e) => e.eintragen) ? "Noch nicht eingetragen" : "Ohne Angabe";
}
