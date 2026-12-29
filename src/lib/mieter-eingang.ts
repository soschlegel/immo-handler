// Zwei Eingänge aus einem Repository: die volle App und der schlanke Eingang für Mieter und Interessenten (eingang/, docs/entwurf.md
// „Zweiter Eingang“). Der Wert wird beim Bauen eingesetzt (next.config.ts, eingang/next.config.ts) und lässt sich im fertigen Image nicht
// umstellen. Was der schlanke Eingang nicht enthält, regelt der Build; hier geht es nur um das, was beide Eingänge gemeinsam nutzen.

/** true im schlanken Eingang: nur Mieter-Konten und Links für Interessenten. */
export function istEingangFuerMieter(): boolean {
  return process.env.EINGANG === "oeffentlich";
}
