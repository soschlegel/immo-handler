// Kürzen langer Listen neben anderen Karten (Paket „breitbild2“, Entscheidung des Eigentümers: „Erste Buchungen anzeigen,
// Rest nach Ausklappen“). Reine Funktionen; die Oberfläche ist `src/components/ui/klapp-tabelle.tsx`.

/** So viele der neuesten Buchungen stehen an Objekt und Einheit offen da; mit ihnen ist die Liste etwa so lang wie der Steckbrief. */
export const SICHTBARE_BUCHUNGEN = 8;

/** Aufteilung einer Liste in offen stehende und eingeklappte Einträge; ohne Grenze steht alles offen. */
export function kuerze(anzahl: number, grenze?: number): { sichtbar: number; weitere: number } {
  const sichtbar = grenze === undefined ? anzahl : Math.min(anzahl, grenze);
  return { sichtbar, weitere: anzahl - sichtbar };
}

export function klappText(weitere: number, offen: boolean): string {
  return offen ? "Weniger anzeigen" : `Weitere ${weitere} anzeigen`;
}
