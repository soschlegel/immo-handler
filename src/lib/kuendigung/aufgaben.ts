// Vorgeschlagene Aufgaben zum Auszug (Paket „kuendigung“). Reine Funktionen auf Kalendertagen (00:00 UTC).
//
// Regeln:
// 1. Vorgeschlagen werden sieben Schritte, sobald das Mietende feststeht (bestätigte Kündigung oder unterschriebener
//    Aufhebungsvertrag mit übernommenem Ende). Jeder ist abwählbar, die Fälligkeit änderbar.
// 2. Fälligkeiten sind Vorgaben der App, keine gesetzlichen Fristen, und liegen nie vor heute. Nebenkosten: 30. Juni des
//    Folgejahres, also vor Ablauf der zwölf Monate des § 556 Abs. 3 BGB bei Abrechnung nach Kalenderjahr.
// 3. Doppelt: Ein Schritt gilt als schon angelegt, wenn es dazu am selben Mietverhältnis (bzw. an der Einheit, `ort`
//    „einheit“) eine Aufgabe aus demselben Vorgang gibt oder eine noch nicht erledigte aus einem anderen (z. B. aus einer
//    zurückgenommenen Kündigung). Erledigte aus einem früheren Vorgang sperren nicht.
//
// Beispiel: Mietende 31.05.2027, heute 05.03.2027 → Termin vereinbaren 03.05., Protokoll und Zähler 31.05., Kaution
// 31.08., Nebenkosten 30.06.2028, Exposé 05.04., Nachmieter 03.05.2027.

import { plusTage } from "@/lib/datum";

export const AUSZUG_SCHRITTE = ["TERMIN", "PROTOKOLL", "ZAEHLER", "KAUTION", "NEBENKOSTEN", "EXPOSE", "NACHMIETER"] as const;
export type AuszugSchritt = (typeof AUSZUG_SCHRITTE)[number];

export const SCHRITT_TEXT: Record<AuszugSchritt, { titel: string; beschreibung: string; ort: "mietverhaeltnis" | "einheit" }> = {
  TERMIN: { titel: "Übergabetermin vereinbaren", beschreibung: "Termin für die Rückgabe mit den Mietern abstimmen.", ort: "mietverhaeltnis" },
  PROTOKOLL: { titel: "Übergabeprotokoll (Auszug) aufnehmen", beschreibung: "Am Mietverhältnis unter „Übergaben“: Zustand, Schlüssel, Zählerstände, Unterschriften.", ort: "mietverhaeltnis" },
  ZAEHLER: { titel: "Zähler ablesen", beschreibung: "Stände am Tag der Rückgabe erfassen, auch für Strom und Gas beim Versorger melden.", ort: "mietverhaeltnis" },
  KAUTION: { titel: "Kaution abrechnen", beschreibung: "Am Mietverhältnis unter „Kaution“, nach Rückgabe der Mietsache.", ort: "mietverhaeltnis" },
  NEBENKOSTEN: { titel: "Nebenkosten für die Mietzeit abrechnen", beschreibung: "Nebenkostenabrechnung für das Jahr des Auszugs, gerechnet auf die Mietzeit.", ort: "mietverhaeltnis" },
  EXPOSE: { titel: "Neuvermietung vorbereiten (Exposé)", beschreibung: "An der Einheit im Reiter „Exposé“: Angaben, Fotos, Energieausweis.", ort: "einheit" },
  NACHMIETER: { titel: "Nachmieter bzw. Anschluss klären", beschreibung: "Neues Mietverhältnis, Renovierung oder Eigennutzung nach dem Auszug planen.", ort: "einheit" },
};

const spaeter = (d: Date, heute: Date) => (d.getTime() < heute.getTime() ? heute : d);

/** Drei Monate später, höchstens der letzte Tag des Zielmonats. */
function plusDreiMonate(d: Date): Date {
  const letzter = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 4, 0));
  return new Date(Math.min(letzter.getTime(), Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3, d.getUTCDate())));
}

/** Regel 2: vorbelegte Fälligkeit je Schritt. */
export function faelligkeiten(ende: Date, heute: Date): Record<AuszugSchritt, Date> {
  return {
    TERMIN: spaeter(plusTage(ende, -28), heute),
    PROTOKOLL: spaeter(ende, heute),
    ZAEHLER: spaeter(ende, heute),
    KAUTION: spaeter(plusDreiMonate(ende), heute),
    NEBENKOSTEN: spaeter(new Date(Date.UTC(ende.getUTCFullYear() + 1, 5, 30)), heute),
    EXPOSE: spaeter(plusTage(ende, -56), heute),
    NACHMIETER: spaeter(plusTage(ende, -28), heute),
  };
}

export interface VorhandeneAufgabe {
  id: string;
  schritt: string | null;
  erledigt: boolean;
  /** aus demselben Vorgang (Kündigung bzw. Aufhebungsvertrag) */
  eigene: boolean;
}

/** Regel 3: die Aufgabe, die einen Schritt schon abdeckt, sonst null. */
export function schonAngelegt(schritt: AuszugSchritt, vorhanden: readonly VorhandeneAufgabe[]): VorhandeneAufgabe | null {
  return vorhanden.find((a) => a.schritt === schritt && (a.eigene || !a.erledigt)) ?? null;
}
