// Zugeklapptes im Ausdruck (Paket „druck“). Die Regel in globals.css zeigt den Inhalt über `::details-content`; Browser ohne diese Funktion
// drucken nur, was wirklich offen ist. Darum öffnet `DruckVorbereitung` vor dem Druck alle Aufklapper und stellt danach den alten Stand her.

type Aufklapper = { open: boolean };

/**
 * Öffnet alle geschlossenen `<details>`, die gedruckt werden: Was `data-nicht-drucken` trägt oder darin steht, bleibt zu (Hilfe: nur die
 * offenen Abschnitte bzw. Treffer drucken). Der Rückgabewert schließt genau diese wieder.
 */
export function oeffneFuerDruck(wurzel: { querySelectorAll(auswahl: string): Iterable<unknown> }): () => void {
  const geschlossen = [...wurzel.querySelectorAll("details:not([open], [data-nicht-drucken], [data-nicht-drucken] *)")] as Aufklapper[];
  for (const d of geschlossen) d.open = true;
  return () => {
    for (const d of geschlossen) d.open = false;
  };
}

/** Text unter einer Liste, von der nur ein Teil gedruckt wird; `undefined`, wenn nichts fehlt. */
export function nichtGedruckt(anzahl: number, einzahl = "weiterer Eintrag", mehrzahl = "weitere Einträge"): string | undefined {
  return anzahl > 0 ? `${anzahl} ${anzahl === 1 ? einzahl : mehrzahl} nicht gedruckt` : undefined;
}
