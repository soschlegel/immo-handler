// Texte des Mietkontos für Oberfläche und Mieterbereich (Paket „mietkonto“). Reine Funktionen, keine Client-Datei.

import type { AbzeichenTon } from "@/components/ui/abzeichen";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { monatText } from "@/lib/mietkonto/stufen";

export interface PostenAnzeige {
  art: "MIETE" | "ABRECHNUNG" | "ANFANG";
  jahr?: number | null;
  monat0?: number | null;
  abrechnungsJahr?: number | null;
  zustand: "bezahlt" | "teilweise" | "offen";
  faellig: boolean;
  rueckstaendig: boolean;
  /** Abrechnung mit Status „erledigt“: gilt als ausgeglichen */
  erledigt?: boolean | null;
}

export function postenTitel(p: PostenAnzeige): string {
  if (p.art === "MIETE" && p.jahr != null && p.monat0 != null) return monatText(p.jahr, p.monat0);
  if (p.art === "ABRECHNUNG") return `Nebenkostenabrechnung ${p.abrechnungsJahr ?? ""}`.trim();
  return "Übertrag aus der Zeit davor";
}

/** Zustand als Abzeichen: bezahlt, teilweise, offen, noch nicht fällig, rückständig. */
export function zustandAnzeige(p: PostenAnzeige): { text: string; ton: AbzeichenTon } {
  if (p.erledigt) return { text: "erledigt", ton: "erfolg" };
  if (p.zustand === "bezahlt") return { text: "bezahlt", ton: "erfolg" };
  if (p.rueckstaendig) return { text: p.zustand === "teilweise" ? "Rest rückständig" : "rückständig", ton: "fehler" };
  if (!p.faellig) return { text: p.zustand === "teilweise" ? "teilweise, noch nicht fällig" : "noch nicht fällig", ton: "neutral" };
  return { text: p.zustand === "teilweise" ? "teilweise bezahlt" : "offen", ton: "warnung" };
}

/** Saldo in Worten: „Rückstand 500,00 € seit 04.02.2026“, „ausgeglichen“, „Guthaben 30,00 €“. */
export function saldoAnzeige(k: { saldoCent: number; rueckstandCent: number; rueckstandSeit: Date | null; nichtFaelligCent: number }): {
  text: string;
  ton: AbzeichenTon;
} {
  if (k.rueckstandCent > 0) return { text: `Rückstand ${euroText(k.rueckstandCent)} seit ${formatiereDatum(k.rueckstandSeit)}`, ton: "fehler" };
  if (k.saldoCent > 0) return { text: `Guthaben ${euroText(k.saldoCent)}`, ton: "erfolg" };
  if (k.saldoCent === 0) return { text: "ausgeglichen", ton: "erfolg" };
  if (k.nichtFaelligCent >= -k.saldoCent) return { text: `${euroText(-k.saldoCent)} noch nicht fällig`, ton: "neutral" };
  return { text: `offen ${euroText(-k.saldoCent)}`, ton: "warnung" };
}

/**
 * Paket „einstieg2“: erklärender Satz zum Startpunkt des Mietkontos („Konto geführt ab“), gleich für Verwaltung und
 * Mieterbereich. Leer ohne Startpunkt (dann zählt alles ab Mietbeginn).
 */
export function kontoAbSatz(kontoAb: Date | null): string {
  if (!kontoAb) return "";
  return `Das Mietkonto wird hier ab dem ${formatiereDatum(kontoAb)} geführt; Monate davor gelten als ausgeglichen und erscheinen nicht.`;
}
