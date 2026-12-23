// Zeitpunkt der Kautionsabrechnung (Paket „schreiben“): Das Schreiben beschreibt nichts als geschehen, was am Datum
// des Schreibens noch nicht geschehen ist. Reine Funktionen auf Kalendertagen (00:00 UTC).
//
// Regeln:
// 1. „Vor dem Auszug“: Am Datum des Schreibens ist weder die Mietsache zurückgegeben (abgeschlossenes
//    Auszugsprotokoll mit Datum ≤ Datum des Schreibens) noch das Mietverhältnis beendet (Ende < Datum). Dann erzeugt der
//    Dienst das Schreiben nur nach ausdrücklicher Bestätigung; die Oberfläche weist vorher darauf hin. Begründung: Die
//    Abrechnung legt Bewegungen an und setzt „abgerechnet“ – sie ist im Bestand endgültig, ein bloß „vorläufig“
//    überschriebenes PDF passte nicht dazu.
// 2. Zeitform: Rückgabe nach dem Datum → „ist für den … vorgesehen“; Rückzahlung vor dem Datum → „haben … überwiesen“,
//    am Datum → „überweisen … heute“, danach → „überweisen … am …“. Ende ≤ Datum → „hat geendet“, sonst „endet“.
// 3. Vor dem Auszug nennt das Schreiben, dass Ansprüche aus dem Zustand bei der Rückgabe vorbehalten bleiben.
//
// Beispiel: Ende und Übergabe 31.12.2026, Schreiben 23.12.2026 → vor dem Auszug; „endet am 31.12.2026; die Rückgabe der
// Mietsache ist für den 31.12.2026 vorgesehen“.

export const MELDUNG_VOR_AUSZUG =
  "Die Mietsache ist am Datum des Schreibens noch nicht zurückgegeben und das Mietverhältnis läuft noch. Schäden, die sich erst bei der Rückgabe zeigen, kann diese Abrechnung nicht berücksichtigen. Wenn Sie trotzdem jetzt abrechnen wollen, bestätigen Sie das bitte ausdrücklich.";

/** Regel 1. */
export function vorDemAuszug(p: { datum: Date; ende: Date | null; rueckgabe: Date | null }): boolean {
  if (p.rueckgabe && p.rueckgabe.getTime() <= p.datum.getTime()) return false;
  if (p.ende && p.ende.getTime() < p.datum.getTime()) return false;
  return true;
}

export type Zeitform = "vergangen" | "heute" | "kuenftig";

/** Zeitform eines Ereignisses am Tag `tag`, gesehen vom Datum des Schreibens (Regel 2). */
export function zeitform(tag: Date, datum: Date): Zeitform {
  return tag.getTime() < datum.getTime() ? "vergangen" : tag.getTime() === datum.getTime() ? "heute" : "kuenftig";
}
