// Nebenkostenabrechnung ohne Kosten (Paket „wegweiser“): Sind 0,00 € angesetzt, ergibt die Rechnung die vollen Vorauszahlungen als Guthaben. Fast
// immer fehlen dann nur die Kosten. Vor dem Schreiben, vor „versendet“ und vor der E-Mail fragt die App deshalb ausdrücklich nach; der Dienst
// verlangt die Bestätigung (src/server/nebenkosten/ohne-kosten.ts). Reine Funktionen.
//
// Regeln:
// 1. Es zählt der umlagefähige Betrag der Abrechnung. Kosten, die sich auf 0 aufheben, zählen auch.
// 2. Leere Kosten sind unbekannt, nicht 0: Wer von einer alten Abrechnung nur die Nachzahlung einträgt, wird nicht gefragt. Steht aber ein
//    Guthaben ohne Kosten da, schon. Das Schreiben nennt leere Kosten als 0,00 €; dort gelten sie als 0 (`imSchreiben`).
// 3. Ohne Ergebnis entsteht weder Schreiben noch Forderung; dann keine Rückfrage.
// 4. Hausgeldabrechnungen sind nicht betroffen.

import { euroText } from "@/lib/geld";

export interface KostenAngaben {
  id: string;
  art: string;
  umlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
}

export function istOhneKosten(a: Pick<KostenAngaben, "art" | "umlagefaehigCent" | "ergebnisCent">): boolean {
  if (a.art !== "NEBENKOSTEN" || a.ergebnisCent === null) return false;
  return a.umlagefaehigCent === null ? a.ergebnisCent < 0 : a.umlagefaehigCent === 0;
}

/** Die Angaben, wie das Schreiben sie nennt: leere Kosten als 0,00 €. */
export const imSchreiben = <T extends { umlagefaehigCent: number | null }>(a: T) => ({ ...a, art: "NEBENKOSTEN", umlagefaehigCent: a.umlagefaehigCent ?? 0 });

/** Folge in Worten, mit Betrag. */
export function ohneKostenText(a: Pick<KostenAngaben, "vorauszahlungenCent" | "ergebnisCent">): string {
  const e = a.ergebnisCent ?? 0;
  const anfang = "In dieser Abrechnung sind 0,00 € Kosten angesetzt.";
  if (e < 0 && a.vorauszahlungenCent === -e) return `${anfang} Der Mieter bekäme alle Vorauszahlungen zurück: Guthaben ${euroText(-e)}.`;
  return `${anfang} ${e < 0 ? `Der Mieter bekäme ein Guthaben von ${euroText(-e)}.` : e > 0 ? `Trotzdem steht eine Nachzahlung von ${euroText(e)} da.` : "Das Ergebnis wäre 0,00 €."}`;
}

export const OHNE_KOSTEN_FELD = "ohneKosten";
export const OHNE_KOSTEN_STAND_FELD = "ohneKostenStand";
export const OHNE_KOSTEN_BESTAETIGUNG = "Ja, so gewollt: ohne Kosten abrechnen";

/** Was in der Rückfrage stand (Abrechnung und Ergebnis). Der Dienst vergleicht es: Eine Bestätigung gilt nur für das gezeigte Ergebnis. */
export function ohneKostenStand(abrechnungen: readonly Pick<KostenAngaben, "id" | "ergebnisCent">[]): string {
  return abrechnungen
    .map((a) => `${a.id}:${a.ergebnisCent}`)
    .sort()
    .join(",");
}
