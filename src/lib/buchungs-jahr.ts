// Jahr der Buchungsliste unter Buchungen (/finanzen, Paket „navigation“, Entscheidung des Eigentümers): Ohne Angabe
// startet die Liste im laufenden Jahr statt über alle Jahre. „alle“ bleibt wählbar (`jahr=alle`). Wer mit einem
// anderen Filter kommt (z. B. „Alle 37 unter Buchungen“ von der Einheit mit `ort=`), sieht wie bisher alle Jahre.

export const ALLE_JAHRE = "alle";

/** Weitere Filter der Liste; ist einer gesetzt, gilt ohne Jahr „alle Jahre“. */
const ANDERE_FILTER = ["ort", "art", "kategorie", "steuerrelevant", "beleg"] as const;

/**
 * Gewählter Wert des Jahresfilters: eine Jahreszahl als Text, `""` für alle Jahre. `roh` sind die Suchparameter der
 * Seite (gekürzt); `heute` bestimmt das laufende Jahr.
 */
export function buchungsJahr(roh: Record<string, string>, heute: Date): string {
  const jahr = roh.jahr ?? "";
  if (jahr === ALLE_JAHRE) return "";
  if (jahr) return jahr;
  if ("jahr" in roh) return "";
  if (ANDERE_FILTER.some((n) => roh[n])) return "";
  return String(heute.getUTCFullYear());
}

/** Wert für das Auswahlfeld (mit „alle“ als eigenem Wert, damit die Wahl nicht wieder zum laufenden Jahr wird). */
export function jahrAuswahlWert(jahr: string): string {
  return jahr || ALLE_JAHRE;
}
