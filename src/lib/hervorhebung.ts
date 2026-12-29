// Welche Knöpfe zum Stand passen und deshalb hervorgehoben sind (Paket „wegweiser“). Reine Funktionen; die Knöpfe selbst bleiben immer da,
// nur ihr Aussehen ändert sich.

import { plusTage } from "@/lib/datum";
import type { UebergabeArt } from "@/lib/uebergabe";

interface Zeitraum {
  beginn: Date;
  ende: Date | null;
}

/** So viele Tage vor Einzug bzw. Auszug ist das Protokoll der nächste Schritt (Vorbereitung, Vorbesichtigung). */
export const UEBERGABE_VORLAUF_TAGE = 60;
/** So lange danach lässt es sich noch sinnvoll nachholen. */
export const UEBERGABE_NACHLAUF_TAGE = 30;

/** „Neuvermietung beginnen“: nur, wenn niemand ohne Enddatum in der Einheit wohnt oder schon für später eingetragen ist. */
export function neuvermietungPasst(nutzungen: readonly Pick<Zeitraum, "ende">[]): boolean {
  return nutzungen.every((n) => n.ende !== null);
}

/**
 * „Protokoll aufnehmen“: Einzug vom Anlegen bis kurz nach Mietbeginn, Auszug kurz vor bis kurz nach Mietende. Überschneidet sich beides (sehr
 * kurze Mietzeit), gilt vor dem Mietbeginn der Einzug, danach der Auszug.
 */
export function protokollPasst(art: UebergabeArt, { beginn, ende }: Zeitraum, heute: Date): boolean {
  const auszug = ende !== null && heute >= plusTage(ende, -UEBERGABE_VORLAUF_TAGE) && heute <= plusTage(ende, UEBERGABE_NACHLAUF_TAGE) && heute >= beginn;
  if (art === "AUSZUG") return auszug;
  return !auszug && heute <= plusTage(beginn, UEBERGABE_NACHLAUF_TAGE);
}

/** „Mietzahlung erfassen“: ab Mietbeginn, nach dem Ende nur noch, solange etwas offen ist (`saldoCent` negativ = Mieter schuldet). */
export function mietzahlungPasst({ beginn, ende }: Zeitraum, saldoCent: number, heute: Date): boolean {
  if (heute < beginn) return false;
  return ende === null || heute <= ende || saldoCent < 0;
}
