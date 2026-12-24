// Stufe eines Formulars nach der Richtlinie „keine großen Popups“ (Paket „detailfeld“, Entwurf Abschnitt 6 „Popup,
// Detailfeld, eigene Seite“). Reine Funktion, damit die Regel an einer Stelle steht:
// - kurz: Bestätigungen, Löschen, Formulare bis fünf Felder → Popup
// - mittel: ein Eintrag mit mehr Feldern → Detailfeld rechts neben dem Seiteninhalt (schmal: ganze Fläche)
// - gross: mehrere Abschnitte, Tabellen, Vorschau, mehrere Schritte → eigene Seite (`FormularSeite`)
// Es zählt der größte Zustand: auch Felder, die nur unter einer Bedingung erscheinen (`nurWenn`).

export type Stufe = "kurz" | "mittel" | "gross";

/** Bis zu so vielen Feldern bleibt ein Formular ein Popup. */
export const KURZ_BIS_FELDER = 5;

export function formularStufe(o: {
  /** Felder im größten Zustand (bedingte Felder mitgezählt) */
  felder: number;
  /** eigene Abschnitte, Zeilen zum Hinzufügen, Tabellen, Vorschau oder mehrere Schritte */
  abschnitte?: boolean;
  /** Einträge einer Liste, deren Geschwister schon im Detailfeld stehen, oder Formulare mit langen Hinweisen */
  mindestens?: "mittel";
}): Stufe {
  if (o.abschnitte) return "gross";
  return o.felder > KURZ_BIS_FELDER || o.mindestens === "mittel" ? "mittel" : "kurz";
}
