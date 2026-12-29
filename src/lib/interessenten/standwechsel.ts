// Standwechsel in einem Zug (Paket „gefuehrt“): Scheitert eine Aktion nur am Stand des Interessenten, bietet die Oberfläche den Wechsel gleich mit
// an – mit Rückfrage, die sagt, was der neue Stand bedeutet. Gewechselt wird nur mit dem Klick eines Menschen, über denselben Dienst wie „Stand und
// Notiz“ (`hebeStandAn` in src/server/dienste/interessenten.ts); welche Fragen wann zulässig sind, steht weiter in ./regeln.ts. Reine Funktionen.

import { STAND_TEXT, type InteressentPhase, type InteressentStand } from "./arten";
import { istBeendet, phaseErlaubt } from "./regeln";

/** Zeitpunkte, die einen Stand voraussetzen, und dieser Stand */
const VERLANGT = { ANMIETUNG: "WILL_ANMIETEN", ENTSCHEIDUNG: "AUSGEWAEHLT" } as const satisfies Partial<Record<InteressentPhase, InteressentStand>>;
export type ZielStand = (typeof VERLANGT)[keyof typeof VERLANGT];

export const istZielStand = (wert: unknown): wert is ZielStand => wert === "WILL_ANMIETEN" || wert === "AUSGEWAEHLT";

/** Stand, auf den für diesen Zeitpunkt zu wechseln wäre; null = nicht nötig oder (nach dem Ende des Vorgangs) nicht möglich. */
export function noetigerStand(phase: InteressentPhase, stand: InteressentStand): ZielStand | null {
  return phase === "BESICHTIGUNG" || istBeendet(stand) || phaseErlaubt(phase, stand) ? null : VERLANGT[phase];
}

/** Ist der Stand für diesen Wechsel schon erreicht? „ausgewählt“ schließt „will anmieten“ ein. */
export const standErreicht = (stand: InteressentStand, ziel: ZielStand): boolean => stand === ziel || (ziel === "WILL_ANMIETEN" && stand === "AUSGEWAEHLT");

const BEDEUTUNG: Record<ZielStand, string> = {
  WILL_ANMIETEN: "Das heißt: Die Person hat Ihnen gesagt, dass sie die Wohnung mieten will. Erst dann sind Selbstauskunft, Mietangebot und die Frage nach einem Amt zulässig.",
  AUSGEWAEHLT: "Das heißt: Die Person will die Wohnung mieten, und Sie haben sich für sie entschieden. Erst dann sind Nachweise und Vertragsdaten zulässig. Die übrigen Interessenten bleiben, wie sie sind.",
};

/** Satz an einer Aktion, die den Stand mitwechselt */
export const STAND_VORAUS: Record<ZielStand, string> = {
  WILL_ANMIETEN: "Erst zulässig, wenn die Person die Wohnung mieten will. Beim Erzeugen fragt die App, ob der Stand auf „will anmieten“ wechseln soll.",
  AUSGEWAEHLT: "Erst zulässig, wenn Sie sich für die Person entschieden haben. Beim Erzeugen fragt die App, ob der Stand auf „ausgewählt“ wechseln soll.",
};

/** Text der Rückfrage: von wo nach wo und was das bedeutet. */
export const standwechselText = (von: InteressentStand, ziel: ZielStand): string => `Der Stand wechselt von „${STAND_TEXT[von]}“ auf „${STAND_TEXT[ziel]}“. ${BEDEUTUNG[ziel]}`;
