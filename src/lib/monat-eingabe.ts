// Eingabe eines Kalendermonats in zwei Feldern (Monat wählen, Jahr tippen), weil `<input type="month">` in Firefox und Safari am Rechner nur ein
// Textfeld ist. Der Wert bleibt „JJJJ-MM“ oder null. Reine Funktionen zu src/components/ui/monatsfeld.tsx.

export const MONATSNAMEN = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** Was in den beiden Feldern steht: Monat „01“ bis „12“ oder leer, Jahr wie getippt. */
export interface MonatsText {
  monat: string;
  jahr: string;
}

/** „JJJJ-MM“ → Inhalt der Felder; leer bei null. */
export function monatsText(wert: string | null): MonatsText {
  const m = /^(\d{4})-(\d{2})$/.exec(wert ?? "");
  return m ? { monat: m[2], jahr: m[1] } : { monat: "", jahr: "" };
}

/** Inhalt der Felder → „JJJJ-MM“; null, solange Monat oder Jahr (1900 bis 2199) fehlt. */
export function leseMonat({ monat, jahr }: MonatsText): string | null {
  const j = jahr.trim();
  return /^(0[1-9]|1[0-2])$/.test(monat) && /^(19|20|21)\d{2}$/.test(j) ? `${j}-${monat}` : null;
}

/** Was noch fehlt, solange nur ein Teil angegeben ist; null bei leeren oder vollständigen Feldern. */
export function monatFehlt(text: MonatsText): "monat" | "jahr" | null {
  if (leseMonat(text) || (!text.monat && !text.jahr.trim())) return null;
  return text.monat ? "jahr" : "monat";
}
