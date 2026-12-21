/** Zeilen, auf die lange Freitexte in Listen gekürzt werden. */
export const KLAPPTEXT_ZEILEN = 3;

/**
 * Ist der Text im gekürzten Zustand abgeschnitten? Ein Pixel Spielraum, weil Browser
 * Höhen bei Zoom und Teilpixeln runden (sonst erschiene der Knopf bei passenden Texten).
 */
export function istGekuerzt(scrollHoehe: number, sichtbareHoehe: number): boolean {
  return scrollHoehe - sichtbareHoehe > 1;
}

/** Knopf zeigen: wenn der Text abgeschnitten ist oder gerade aufgeklappt (zum Zuklappen). */
export function knopfZeigen(gekuerzt: boolean, offen: boolean): boolean {
  return offen || gekuerzt;
}

export function knopfText(offen: boolean): string {
  return offen ? "weniger" : "mehr anzeigen";
}
