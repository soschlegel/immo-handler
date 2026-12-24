// Abschnitte einer Formularseite (Paket „detailfeld“). Reine Funktion.

/** Teilt Felder an jedem `abschnitt` in Gruppen; Felder vor dem ersten Abschnitt bleiben ohne Titel. */
export function abschnitteAus<T extends { abschnitt?: string }>(felder: T[]): { titel?: string; felder: T[] }[] {
  const gruppen: { titel?: string; felder: T[] }[] = [];
  for (const f of felder) {
    const letzte = gruppen.at(-1);
    if (!letzte || (f.abschnitt && f.abschnitt !== letzte.titel)) gruppen.push({ titel: f.abschnitt, felder: [f] });
    else letzte.felder.push(f);
  }
  return gruppen;
}
