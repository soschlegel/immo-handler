// Kürzen langer Listen neben anderen Karten (Paket „breitbild2“, Entscheidung des Eigentümers: „Erste Buchungen anzeigen,
// Rest nach Ausklappen“; Paket „objektseite“: gilt für alle Listen der Detailseiten). Wie viele Einträge offen stehen,
// steht nur hier. Reine Funktionen; die Oberfläche sind `KurzTabelle`, `KurzListe` und die Dokumentenliste.

/** So viele Einträge einer Liste stehen auf einer Detailseite offen da. */
export const SICHTBAR = 5;
/** Hauptliste einer Seite oder eines Reiters (Einheiten am Objekt, Interessenten der Neuvermietung …). */
export const SICHTBAR_HAUPTLISTE = 12;
/** Liste in einer von mehreren gleichen Karten (Stände je Zähler). */
export const SICHTBAR_IN_KARTE = 3;
/** So viele der neuesten Buchungen stehen an Objekt und Einheit offen da. */
export const SICHTBARE_BUCHUNGEN = 8;
/** So viele weitere Einträge klappen je Schritt auf. */
export const SCHRITT = 25;
/** Ab so vielen Einträgen schickt der Server nur den sichtbaren Teil mit; der Rest lädt beim Ausklappen nach. */
export const NACHLADEN_AB = 50;

/** Aufteilung einer Liste in offen stehende und eingeklappte Einträge; ohne Grenze steht alles offen. */
export function kuerze(anzahl: number, grenze?: number): { sichtbar: number; weitere: number } {
  const sichtbar = grenze === undefined ? anzahl : Math.min(anzahl, grenze);
  return { sichtbar, weitere: anzahl - sichtbar };
}

export function klappText(weitere: number, offen: boolean): string {
  return offen ? "Weniger anzeigen" : `Weitere ${weitere} anzeigen`;
}

export interface KlappStand {
  /** offen stehende Einträge */
  sichtbar: number;
  /** noch eingeklappt */
  rest: number;
  /** Text des Knopfs, der weiterklappt; ohne Rest klappt derselbe Knopf wieder zu. */
  knopf: string;
  /** eigener Knopf „Weniger anzeigen“, solange der andere noch weiterklappt */
  zuklappen: boolean;
}

/** Stand nach `schritte` Klicks: zuerst `grenze` Einträge, dann je Klick `SCHRITT` weitere. */
export function klappStand(anzahl: number, grenze: number, schritte: number): KlappStand {
  const { sichtbar, weitere: rest } = kuerze(anzahl, grenze + schritte * SCHRITT);
  const knopf = rest > SCHRITT ? `Weitere ${SCHRITT} von ${rest} anzeigen` : klappText(rest, rest === 0);
  return { sichtbar, rest, knopf, zuklappen: schritte > 0 && rest > 0 };
}
