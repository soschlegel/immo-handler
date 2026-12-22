// Vorauszahlungen, Ergebnis, neue Vorauszahlung und Frist der Nebenkostenabrechnung (Paket „nebenkosten“). Reine
// Funktionen in Cent.
//
// Regeln:
// 1. Vorauszahlungen: Soll taggenau aus den Mietstufen (`vorauszahlungenSoll`), daneben die tatsächlich gezahlten
//    (Buchungen „Nebenkosten-Vorauszahlung“ am Mietverhältnis mit Datum in der Mietzeit des Zeitraums). Vorgabe
//    (Entscheidung des Eigentümers, Begründung des Agenten): die gezahlten, wenn das Mietkonto für die ganze Mietzeit
//    im Zeitraum geführt wird (Konto geführt ab leer oder spätestens am ersten Tag) und es dort mindestens eine
//    Mietzahlung gibt – sonst das Soll, weil fehlende Buchungen sonst als „nichts gezahlt“ gälten. Der Anwender kann
//    Soll, gezahlt oder einen eigenen Betrag wählen.
// 2. Ergebnis = Kosten des Mieters − Anteil des Vermieters an den CO2-Kosten − Vorauszahlungen; positiv =
//    Nachzahlung, negativ = Guthaben (`ergebnisVorschlag` in `src/lib/abrechnung.ts`).
// 3. Neue Vorauszahlung (Vorschlag, § 560 Abs. 4 BGB, nachgelesen am 22.12.2026): Kosten des Mieters (nach CO2-Abzug)
//    auf ein volles Jahr hochgerechnet (× Tage des Jahres / Tage der Mietzeit im Zeitraum), davon ein Zwölftel,
//    kaufmännisch auf volle Euro. Nur Vorschlag; eine Mietstufe entsteht erst auf Knopfdruck.
// 4. Frist (§ 556 Abs. 3 BGB, nachgelesen am 22.12.2026): Mitteilung spätestens bis zum Ablauf des zwölften Monats
//    nach Ende des Abrechnungszeitraums (Ende + 1 Jahr, z. B. 31.12.2025 → 31.12.2026). Ampel: grün mehr als 90 Tage,
//    gelb bis 90 Tage, rot ab dem Tag nach der Frist (eine Nachforderung ist dann in der Regel ausgeschlossen).
//    Einwendungen des Mieters bis zum Ablauf des zwölften Monats nach Zugang.
//
// Beispiele: Kosten 1.873,40 € für 275 Tage im Jahr 2025 → 1.873,40 × 365 / 275 = 2.486,51 € → / 12 = 207,21 € →
// Vorschlag 207 €. Zeitraum bis 31.12.2025 → Frist 31.12.2026; am 15.10.2026 gelb (77 Tage).

import { plusJahre, TAG_MS, tageImJahr } from "@/lib/datum";
import { anteilCent } from "./teilen";

export const VORAUSZAHLUNG_GRUNDLAGEN = ["SOLL", "GEZAHLT", "EIGEN"] as const;
export type VorauszahlungGrundlage = (typeof VORAUSZAHLUNG_GRUNDLAGEN)[number];

export const VORAUSZAHLUNG_GRUNDLAGE_TEXT: Record<VorauszahlungGrundlage, string> = {
  SOLL: "laut Mietvereinbarung (Soll)",
  GEZAHLT: "tatsächlich gezahlt",
  EIGEN: "eigener Betrag",
};

export interface VorauszahlungsLage {
  sollCent: number;
  gezahltCent: number;
  /** Konto geführt ab (leer = ab Mietbeginn) */
  kontoAb: Date | null;
  /** erster Tag der Mietzeit im Zeitraum */
  mietzeitVon: Date;
  /** Anzahl der Mietzahlungen (Miete oder Vorauszahlung) in der Mietzeit */
  zahlungen: number;
}

/** Vorgabe (Regel 1) mit Begründung für die Anzeige. */
export function vorauszahlungVorgabe(l: VorauszahlungsLage): { grundlage: "SOLL" | "GEZAHLT"; begruendung: string } {
  const gefuehrt = !l.kontoAb || l.kontoAb.getTime() <= l.mietzeitVon.getTime();
  if (gefuehrt && l.zahlungen > 0) {
    return { grundlage: "GEZAHLT", begruendung: "Das Mietkonto wird für die ganze Mietzeit geführt; abgerechnet wird gegen die tatsächlich gezahlten Vorauszahlungen." };
  }
  return {
    grundlage: "SOLL",
    begruendung: gefuehrt
      ? "Im Mietkonto sind für diese Mietzeit keine Zahlungen gebucht; darum gilt die vereinbarte Vorauszahlung (Soll)."
      : "Das Mietkonto wird erst ab einem späteren Tag geführt; darum gilt die vereinbarte Vorauszahlung (Soll).",
  };
}

export function vorauszahlungNach(grundlage: VorauszahlungGrundlage, l: Pick<VorauszahlungsLage, "sollCent" | "gezahltCent">, eigenCent: number | null): number | null {
  if (grundlage === "SOLL") return l.sollCent;
  if (grundlage === "GEZAHLT") return l.gezahltCent;
  return eigenCent;
}

export interface NeueVorauszahlung {
  /** Monatsbetrag in Cent, auf volle Euro */
  monatCent: number;
  /** hochgerechnete Jahreskosten in Cent */
  jahrCent: number;
  tage: number;
  jahrestage: number;
}

/** Vorschlag der neuen monatlichen Vorauszahlung (Regel 3); null ohne Kosten oder Mietzeit. */
export function neueVorauszahlung(kostenMieterCent: number, mietzeitTage: number, jahr: number): NeueVorauszahlung | null {
  if (mietzeitTage <= 0 || kostenMieterCent <= 0) return null;
  const jahrestage = tageImJahr(jahr);
  const jahrCent = anteilCent(kostenMieterCent, jahrestage, mietzeitTage);
  const monatEuro = anteilCent(jahrCent, 1, 1200);
  return { monatCent: monatEuro * 100, jahrCent, tage: mietzeitTage, jahrestage };
}

export type Ampel = "gruen" | "gelb" | "rot";

export interface Frist {
  frist: Date;
  tageBis: number;
  ampel: Ampel;
}

export const FRIST_GELB_TAGE = 90;

/** Abrechnungsfrist (Regel 4). */
export function abrechnungsFrist(zeitraumBis: Date, heute: Date): Frist {
  const frist = plusJahre(zeitraumBis, 1);
  const tageBis = Math.round((frist.getTime() - heute.getTime()) / TAG_MS);
  return { frist, tageBis, ampel: tageBis < 0 ? "rot" : tageBis <= FRIST_GELB_TAGE ? "gelb" : "gruen" };
}

/** Zeitraum länger als zwölf Monate (§ 556 Abs. 3 BGB: jährlich abrechnen). */
export function zeitraumZuLang(von: Date, bis: Date): boolean {
  return bis.getTime() >= plusJahre(von, 1).getTime();
}
