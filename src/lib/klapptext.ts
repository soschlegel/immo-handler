/**
 * Ist der Text im gekürzten Zustand abgeschnitten? Ein Pixel Spielraum, weil Browser
 * Höhen bei Zoom und Teilpixeln runden (sonst erschiene der Knopf bei passenden Texten).
 */
export function istGekuerzt(scrollHoehe: number, sichtbareHoehe: number): boolean {
  return scrollHoehe - sichtbareHoehe > 1;
}

/** So kurze Texte ohne Umbruch füllen auch in der schmalsten Spalte keine drei Zeilen; sie werden nicht gemessen. */
export function passtImmer(text: string): boolean {
  return text.length <= 30 && !text.includes("\n");
}

/** Knopf zeigen: wenn der Text abgeschnitten ist oder gerade aufgeklappt (zum Zuklappen). */
export function knopfZeigen(gekuerzt: boolean, offen: boolean): boolean {
  return offen || gekuerzt;
}

export function knopfText(offen: boolean): string {
  return offen ? "weniger" : "mehr anzeigen";
}
