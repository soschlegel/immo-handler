/** Verbindet Klassennamen und lässt leere Werte weg. */
export function cn(...klassen: (string | false | null | undefined)[]): string {
  return klassen.filter(Boolean).join(" ");
}
