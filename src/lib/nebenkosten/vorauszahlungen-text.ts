// Zusatz zu den Vorauszahlungen im Schreiben (Paket „schreiben2“): „10 × 120,00 €“. Reine Funktion.
//
// Regeln:
// 1. Nur beim Soll laut Mietvereinbarung und nur, wenn die Mietzeit aus ganzen Monaten besteht, in der ganzen Mietzeit dieselbe
//    Vorauszahlung gilt und Monate × Betrag genau die abgezogene Summe ergibt.
// 2. Sonst beim Soll „laut Vereinbarung“, bei tatsächlich gezahlten Vorauszahlungen „gezahlt“, beim eigenen Betrag nichts.
//
// Beispiel: 01.03.–31.12.2025, 120,00 € im Monat → „10 × 120,00 €“.

import { euroText } from "@/lib/geld";
import { stufeAm, type Stufe } from "@/lib/mietkonto/stufen";
import type { Zeitraum } from "./zeit";

export function vorauszahlungenText(grundlage: string | null, summeCent: number | null, mietzeit: Zeitraum, stufen: readonly Stufe[]): string | null {
  if (grundlage === "GEZAHLT") return "gezahlt";
  if (grundlage !== "SOLL") return null;
  const { von, bis } = mietzeit;
  const letzterTag = new Date(Date.UTC(bis.getUTCFullYear(), bis.getUTCMonth() + 1, 0)).getUTCDate();
  const monat = stufeAm([...stufen], von)?.nebenkostenVorauszahlungCent ?? null;
  const gleichbleibend = !stufen.some((x) => x.gueltigAb.getTime() > von.getTime() && x.gueltigAb.getTime() <= bis.getTime() && (x.nebenkostenVorauszahlungCent ?? 0) !== (monat ?? 0));
  const monate = (bis.getUTCFullYear() - von.getUTCFullYear()) * 12 + bis.getUTCMonth() - von.getUTCMonth() + 1;
  if (monat && gleichbleibend && von.getUTCDate() === 1 && bis.getUTCDate() === letzterTag && monate * monat === summeCent) return `${monate} × ${euroText(monat)}`;
  return "laut Vereinbarung";
}
