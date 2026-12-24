// Für Eingaben ohne eigenes Feld-Ereignis (Knöpfe, die Zeilen hinzufügen, verschieben oder entfernen; Paket „detailfeld“):
// meldet dem umgebenden Formular eine Änderung, damit der Schutz ungespeicherter Eingaben sie kennt.

export function meldeAenderung(el: Element | null | undefined): void {
  el?.dispatchEvent(new Event("input", { bubbles: true }));
}
