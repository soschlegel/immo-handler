// Regeln der Interessenten (Paket „interessenten“). Reine Funktionen auf Kalendertagen (00:00 UTC).
//
// 1. Ein Link gehört zu einem Zeitpunkt (Phase) und lässt sich erst dann erzeugen und öffnen, wenn er erreicht ist: ANMIETUNG ab
//    „will anmieten“, ENTSCHEIDUNG nur bei „ausgewählt“, BESICHTIGUNG bei jedem offenen Stand. Nach dem Ende gilt keiner mehr.
// 2. Löschen ohne Vertrag: spätestens sechs Monate nach Absage bzw. Rückzug. Früher geht jederzeit, später nicht.
//    Beispiel: abgesagt am 31.08.2026 → löschen ab 28.02.2027.
// 3. Löschen nach Vertragsschluss: Antworten zur Prüfung (Einkommen, Insolvenz, Räumungstitel, Zahlungsverhalten …) und alle
//    Nachweise nach vier Wochen (einstellbar, höchstens 26 Wochen).
//    Beim Übernehmen als Mieter gilt das nur noch für nicht übernommene Nachweise. Übernommene hängen am Mietverhältnis und bekommen
//    ein Löschdatum, Vorgabe ein Jahr nach Mietbeginn. Beispiel: Beginn 01.02.2027 → löschen ab 01.02.2028.
// 4. Offen gebliebene: Wer seit sechs Monaten keinen Standwechsel hat, wird ebenso zur Löschung genannt.
// Fristen sind Vormerkungen: Gelöscht wird nur, wenn ein Mensch es bestätigt.

import { plusTage } from "@/lib/datum";
import { BEENDET, LOESCHFRIST_MONATE, OHNE_VERTRAG, PRUEFDATEN_WOCHEN_VORGABE, type InteressentPhase, type InteressentStand } from "./arten";

export const istBeendet = (stand: InteressentStand): boolean => (BEENDET as readonly string[]).includes(stand);
export const istOhneVertrag = (stand: InteressentStand): boolean => (OHNE_VERTRAG as readonly string[]).includes(stand);

/** Regel 1. */
export function phaseErlaubt(phase: InteressentPhase, stand: InteressentStand): boolean {
  if (istBeendet(stand)) return false;
  if (phase === "ANMIETUNG") return stand === "WILL_ANMIETEN" || stand === "AUSGEWAEHLT";
  if (phase === "ENTSCHEIDUNG") return stand === "AUSGEWAEHLT";
  return true;
}

export const PHASE_VORAUSSETZUNG: Record<InteressentPhase, string> = {
  BESICHTIGUNG: "Der Vorgang ist beendet. Einen Link gibt es nur bei einem offenen Stand.",
  ANMIETUNG: "Diese Fragen sind erst zulässig, wenn die Person die Wohnung anmieten will. Bitte zuerst den Stand auf „will anmieten“ setzen.",
  ENTSCHEIDUNG: "Diese Angaben sind erst zulässig, wenn Sie sich für die Person entschieden haben. Bitte zuerst den Stand auf „ausgewählt“ setzen.",
};

/** n Monate später, höchstens der letzte Tag des Zielmonats. */
export function plusMonate(d: Date, n: number): Date {
  const letzter = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0);
  return new Date(Math.min(letzter, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate())));
}

/** Regel 2: letzter zulässiger Tag nach der Absage. */
export const spaetestensLoeschen = (standSeit: Date): Date => plusMonate(standSeit, LOESCHFRIST_MONATE);
/** Regel 3. */
export const pruefdatenFrist = (vertragAm: Date, wochen: number = PRUEFDATEN_WOCHEN_VORGABE): Date => plusTage(vertragAm, wochen * 7);

/** Regel 3: Löschdatum eines übernommenen Nachweises. */
export const nachweisFrist = (mietbeginn: Date): Date => plusMonate(mietbeginn, 12);

/** Vormerkungen nach einem Standwechsel am Tag `heute` (Regeln 2 und 3). */
export function fristenNach(stand: InteressentStand, heute: Date): { loeschenAb: Date | null; pruefdatenLoeschenAb: Date | null } {
  return {
    loeschenAb: istOhneVertrag(stand) ? spaetestensLoeschen(heute) : null,
    pruefdatenLoeschenAb: stand === "VERTRAG" ? pruefdatenFrist(heute) : null,
  };
}

export type LoeschGrund = "ohne-vertrag" | "pruefdaten" | "ohne-bewegung";

/** Was zu löschen ist und ab wann (Regeln 2–4); null = nichts vorgemerkt. */
export function loeschVormerkung(i: { stand: InteressentStand; standSeit: Date; loeschenAb: Date | null; pruefdatenLoeschenAb: Date | null; pruefdatenGeloeschtAm: Date | null }): { grund: LoeschGrund; ab: Date } | null {
  if (istOhneVertrag(i.stand)) return { grund: "ohne-vertrag", ab: i.loeschenAb ?? spaetestensLoeschen(i.standSeit) };
  if (i.stand === "VERTRAG") return i.pruefdatenGeloeschtAm ? null : { grund: "pruefdaten", ab: i.pruefdatenLoeschenAb ?? pruefdatenFrist(i.standSeit) };
  return { grund: "ohne-bewegung", ab: spaetestensLoeschen(i.standSeit) };
}

/** „Mara Muster“ */
export const personName = (p: { vorname: string; name: string }): string => `${p.vorname} ${p.name}`.trim();
export function interessentName(personen: readonly { vorname: string; name: string }[]): string {
  return personen.map(personName).join(", ") || "ohne Namen";
}
