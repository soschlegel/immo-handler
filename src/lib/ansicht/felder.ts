// Formularfelder je Ansicht (Paket „ansicht“). Reine Funktion.
//
// Ein ausgeblendetes Feld verschwindet nur aus der Anzeige: Das Formular schickt den gespeicherten Wert versteckt mit, weil viele Dienste
// alle Felder ersetzen (AGENTS.md). Pflichtfelder und Felder, die andere steuern, bleiben immer sichtbar.

import { zeigt, type Ansicht, type AnsichtBereich } from "./bereiche";

interface Feld {
  name: string;
  typ?: string;
  pflicht?: boolean;
  abschnitt?: string;
  bereich?: AnsichtBereich;
  nurWenn?: { feld: string; werte: string[] };
}

/** Teilt Felder in sichtbare und versteckte. Fällt das erste Feld eines Abschnitts weg, trägt das nächste sichtbare die Überschrift. */
export function teileFelder<T extends Feld>(felder: T[], ansicht: Ansicht): { sichtbar: T[]; versteckt: T[] } {
  const steuernd = new Set(felder.flatMap((f) => (f.nurWenn ? [f.nurWenn.feld] : [])));
  const sichtbar: T[] = [];
  const versteckt: T[] = [];
  let abschnitt: string | undefined;
  for (const f of felder) {
    if (f.abschnitt) abschnitt = f.abschnitt;
    if (f.bereich && !f.pflicht && f.typ !== "datei" && !steuernd.has(f.name) && !zeigt(ansicht, f.bereich)) {
      versteckt.push(f);
      continue;
    }
    sichtbar.push(abschnitt && !f.abschnitt ? { ...f, abschnitt } : f);
    abschnitt = undefined;
  }
  return { sichtbar, versteckt };
}

/** Wert, den ein verstecktes Feld mitschickt: der gespeicherte; ein Schalter schickt wie sonst immer „ja“ oder „nein“. */
export function versteckterWert(f: Pick<Feld, "typ">, wert: string | undefined): string {
  return f.typ === "schalter" ? (wert === "ja" ? "ja" : "nein") : (wert ?? "");
}
