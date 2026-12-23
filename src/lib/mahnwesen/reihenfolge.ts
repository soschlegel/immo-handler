// Reihenfolge von Zahlungserinnerung und Mahnung (Paket „schreiben“): wann eine Mahnung erzeugt werden darf und welche
// Daten sie nennt. Reine Funktionen, Kalendertage um 00:00 UTC. Ergänzt Regel 3 in ./regeln.ts.
//
// Rechtsstand (nachgelesen am 23.12.2026 auf gesetze-im-internet.de, § 286 Abs. 1 und Abs. 2 Nr. 1 BGB): Verzug durch
// eine Mahnung nach Fälligkeit; keine Mahnung nötig, wenn für die Leistung eine Zeit nach dem Kalender bestimmt ist.
// Die Regel hier ist keine Rechtsfolge, sondern hält die Schreiben in sich stimmig.
//
// Regeln:
// 1. Bezug einer Mahnung ist die jüngste nicht erledigte Zahlungserinnerung, die am Datum der Mahnung schon
//    vorlag (Datum der Erinnerung ≤ Datum der Mahnung). Gibt es keine, wird die Mahnung abgelehnt.
// 2. Läuft die Frist dieser Erinnerung am Datum der Mahnung noch (Datum ≤ Frist der Erinnerung), wird die Mahnung nur
//    nach ausdrücklicher Bestätigung erzeugt; ohne Bestätigung gibt es eine Meldung mit dem ersten Tag nach der Frist.
// 3. Die Frist der Mahnung endet immer nach der Frist der Erinnerung; sonst Feldfehler mit der kleinsten passenden
//    Zahl von Tagen.
// 4. Der „Stand“ im Schreiben ist der Tag, zu dem das Mietkonto gerechnet ist: das Datum des Schreibens, höchstens
//    heute (ein vordatiertes Schreiben nennt keinen Stand in der Zukunft).
//
// Beispiel: Erinnerung vom 23.12.2026 mit Frist 02.01.2027. Mahnung am 23.12.2026 → nur mit Bestätigung, und 7 Tage
// (30.12.2026) sind zu kurz: mindestens 11 Tage (03.01.2027). Mahnung am 05.01.2027 mit 7 Tagen → Frist 12.01.2027.

import { formatiereDatum, plusTage, TAG_MS } from "@/lib/datum";
import type { MahnArt } from "./regeln";

export interface VerlaufsEintrag {
  art: MahnArt;
  datum: Date;
  fristBis: Date;
  erledigtAm: Date | null;
}

export type MahnPruefung =
  | { ok: false; meldung: string; feld?: "fristTage" | "datum" | "trotzFrist" }
  | { ok: true; erinnerung: VerlaufsEintrag; fristBis: Date; fristLaeuft: boolean };

export const MELDUNG_ERST_ERINNERUNG = "Eine Mahnung folgt auf eine Zahlungserinnerung. Bitte zuerst eine Zahlungserinnerung erstellen.";

/** Regel 1: Bezugs-Erinnerung zum Datum der Mahnung. */
export function bezugsErinnerung(verlauf: readonly VerlaufsEintrag[], datum: Date): VerlaufsEintrag | null {
  return (
    [...verlauf]
      .filter((v) => v.art === "ERINNERUNG" && v.erledigtAm === null && v.datum.getTime() <= datum.getTime())
      .sort((a, b) => b.datum.getTime() - a.datum.getTime())[0] ?? null
  );
}

/** Text für die Oberfläche: Die Frist der Erinnerung läuft noch. */
export function fristLaeuftText(e: Pick<VerlaufsEintrag, "datum" | "fristBis">): string {
  return `Die Frist der Zahlungserinnerung vom ${formatiereDatum(e.datum)} läuft noch bis ${formatiereDatum(e.fristBis)}. Eine Mahnung ist erst ab dem ${formatiereDatum(plusTage(e.fristBis, 1))} stimmig.`;
}

/** Kleinste Zahl von Tagen ab `datum`, mit der die Frist nach `fristBis` endet. */
export function mindestTage(datum: Date, fristBis: Date): number {
  return Math.max(1, Math.round((fristBis.getTime() - datum.getTime()) / TAG_MS) + 1);
}

/** Regeln 1–3 für eine Mahnung am Tag `datum` mit Frist `fristTage`. */
export function pruefeMahnung(verlauf: readonly VerlaufsEintrag[], datum: Date, fristTage: number, trotzFrist: boolean): MahnPruefung {
  const erinnerung = bezugsErinnerung(verlauf, datum);
  if (!erinnerung) {
    const spaeter = verlauf.find((v) => v.art === "ERINNERUNG" && v.erledigtAm === null);
    return spaeter
      ? { ok: false, feld: "datum", meldung: `Das Datum der Mahnung liegt vor der Zahlungserinnerung vom ${formatiereDatum(spaeter.datum)}.` }
      : { ok: false, meldung: MELDUNG_ERST_ERINNERUNG };
  }
  const fristLaeuft = datum.getTime() <= erinnerung.fristBis.getTime();
  if (fristLaeuft && !trotzFrist) {
    return { ok: false, feld: "trotzFrist", meldung: `${fristLaeuftText(erinnerung)} Wenn Sie trotzdem jetzt mahnen wollen, bestätigen Sie das bitte ausdrücklich.` };
  }
  const fristBis = plusTage(datum, fristTage);
  if (fristBis.getTime() <= erinnerung.fristBis.getTime()) {
    const mindest = mindestTage(datum, erinnerung.fristBis);
    return {
      ok: false,
      feld: "fristTage",
      meldung: `Die Frist der Mahnung muss nach der Frist der Zahlungserinnerung (${formatiereDatum(erinnerung.fristBis)}) enden: mindestens ${mindest} Tage.`,
    };
  }
  return { ok: true, erinnerung, fristBis, fristLaeuft };
}

/** Regel 4. */
export function standAm(datum: Date, heute: Date): Date {
  return datum.getTime() < heute.getTime() ? datum : heute;
}

/** Hinweis vor einer neuen Zahlungserinnerung, wenn schon eine Mahnung offen ist (nur Hinweis, kein Verbot). */
export function erinnerungNachMahnungHinweis(verlauf: readonly VerlaufsEintrag[]): string | null {
  const m = verlauf.find((v) => v.art === "MAHNUNG" && v.erledigtAm === null);
  return m ? `Es gibt schon eine offene Mahnung vom ${formatiereDatum(m.datum)}. Eine neue Zahlungserinnerung danach ist ungewöhnlich; meist folgt eine weitere Mahnung.` : null;
}
