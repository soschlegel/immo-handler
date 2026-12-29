// Dateiname eines Nachweises: Die App vergibt ihn aus Art und Nummer, nie der Absender. Ohne sharp, damit auch der Worker ihn bilden kann.

import { UNTERLAGE_TEXT, type UnterlageArt } from "./arten";

/** „Einkommensnachweis-2.pdf“ */
export function unterlageName(art: UnterlageArt, nr: number, mimeTyp: string): string {
  return `${UNTERLAGE_TEXT[art].replace(/\s+/g, "-")}-${nr}.${mimeTyp === "application/pdf" ? "pdf" : "jpg"}`;
}
