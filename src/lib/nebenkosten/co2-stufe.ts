// Stufe der CO2-Kosten aus dem Anteil des Vermieters (Paket „schreiben2“). Reine Funktion.
//
// Stand: Anlage zu §§ 5 bis 7 CO2KostAufG (Wohngebäude), nachgelesen am 24.12.2026 auf gesetze-im-internet.de: zehn Stufen nach
// Kilogramm CO2 je m² und Jahr; Anteil des Vermieters 0, 10, 20, 30, 40, 50, 60, 70, 80, 95 Prozent. Die Einstufung gehört in die
// Abrechnung (§ 7 CO2KostAufG).
//
// Regeln:
// 1. Entspricht der Prozentsatz genau einer Stufe, ist das ein Vorschlag im Dialog des Schreibens. Der Anwender prüft ihn mit der
//    Abrechnung des Messdienstes: Bei halbiertem Anteil (§ 9 CO2KostAufG) stimmt der Rückschluss nicht.
// 2. Sonst kein Vorschlag; ohne Stufe nennt das Schreiben keine.
//
// Beispiel: 30 % → Stufe 4; 15 % → keine.

const VERMIETER_PROZENT = [0, 10, 20, 30, 40, 50, 60, 70, 80, 95] as const;
export const CO2_STUFEN = VERMIETER_PROZENT.length;

export function co2Stufe(prozent: string | number | null | undefined): number | null {
  if (prozent === null || prozent === undefined || prozent === "") return null;
  const i = VERMIETER_PROZENT.findIndex((p) => p === Number(prozent));
  return i < 0 ? null : i + 1;
}
