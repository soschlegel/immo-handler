// Vorgeschlagene Aufgaben zum Auszug (Paket „kuendigung“). Reine Funktionen auf Kalendertagen (00:00 UTC).
//
// Regeln:
// 1. Vorgeschlagen werden acht Schritte, sobald das Mietende feststeht (bestätigte Kündigung oder unterschriebener
//    Aufhebungsvertrag mit übernommenem Ende). Jeder ist abwählbar, die Fälligkeit änderbar;
//    „Auszug bestätigen“ ist freiwillig und deshalb nicht vorausgewählt (`FREIWILLIG`).
// 2. Fälligkeiten sind Vorgaben der App und liegen nie vor heute. Nur „Nebenkosten“ ist eine gesetzliche Frist: bis zum
//    Ablauf des zwölften Monats nach Ende des Abrechnungszeitraums, in dem das Mietende liegt (§ 556 Abs. 3 Satz 2 BGB,
//    nachgelesen am 24.12.2026 unter https://www.gesetze-im-internet.de/bgb/__556.html; `abrechnungsFrist`). Bei Abrechnung
//    nach Kalenderjahr ist das der 31.12. des Folgejahres. Abweichende Zeiträume kennt die App nur aus vorhandenen
//    Abrechnungen und Hauskosten (`endeDesAbrechnungszeitraums`).
// 3. Doppelt: Ein Schritt gilt als schon angelegt, wenn es dazu am selben Mietverhältnis (bzw. an der Einheit, `ort`
//    „einheit“) eine Aufgabe aus demselben Vorgang gibt oder eine noch nicht erledigte aus einem anderen (z. B. aus einer
//    zurückgenommenen Kündigung). Erledigte aus einem früheren Vorgang sperren nicht. Sind die Kündigungen beider Seiten
//    bestätigt, zählen sie zusammen als ein Vorgang.
// 4. Verschiebt eine zweite Kündigung das Mietende nach vorn, ändert die App keine Aufgabe; sie nennt die offenen, die später
//    fällig sind, als es zum geltenden Ende passt (`zuSpaetFaellig`).
//
// Beispiel: Mietende 31.05.2027, heute 05.03.2027 → Termin vereinbaren 03.05., Protokoll und Zähler 31.05., Kaution
// 31.08., Nebenkosten 31.12.2028, Exposé 05.04., Nachmieter 03.05.2027.

import { plusTage } from "@/lib/datum";
import { abrechnungsFrist } from "@/lib/nebenkosten/ergebnis";

export const AUSZUG_SCHRITTE = ["TERMIN", "PROTOKOLL", "ZAEHLER", "KAUTION", "NEBENKOSTEN", "EXPOSE", "NACHMIETER", "AUSZUGSBESTAETIGUNG"] as const;
export type AuszugSchritt = (typeof AUSZUG_SCHRITTE)[number];

export const SCHRITT_TEXT: Record<AuszugSchritt, { titel: string; beschreibung: string; ort: "mietverhaeltnis" | "einheit" }> = {
  TERMIN: { titel: "Übergabetermin vereinbaren", beschreibung: "Termin für die Rückgabe mit den Mietern abstimmen.", ort: "mietverhaeltnis" },
  PROTOKOLL: { titel: "Übergabeprotokoll (Auszug) aufnehmen", beschreibung: "Am Mietverhältnis unter „Übergaben“: Zustand, Schlüssel, Zählerstände, Unterschriften.", ort: "mietverhaeltnis" },
  ZAEHLER: { titel: "Zähler ablesen", beschreibung: "Stände am Tag der Rückgabe erfassen, auch für Strom und Gas beim Versorger melden.", ort: "mietverhaeltnis" },
  KAUTION: { titel: "Kaution abrechnen", beschreibung: "Am Mietverhältnis unter „Kaution“, nach Rückgabe der Mietsache.", ort: "mietverhaeltnis" },
  NEBENKOSTEN: { titel: "Nebenkosten für die Mietzeit abrechnen", beschreibung: "Nebenkostenabrechnung für das Jahr des Auszugs, gerechnet auf die Mietzeit. Vorgeschlagen ist der letzte Tag der gesetzlichen Abrechnungsfrist (§ 556 Abs. 3 BGB).", ort: "mietverhaeltnis" },
  EXPOSE: { titel: "Neuvermietung vorbereiten (Exposé)", beschreibung: "An der Einheit im Reiter „Exposé“: Angaben, Fotos, Energieausweis.", ort: "einheit" },
  NACHMIETER: { titel: "Nachmieter bzw. Anschluss klären", beschreibung: "Neues Mietverhältnis, Renovierung oder Eigennutzung nach dem Auszug planen.", ort: "einheit" },
  AUSZUGSBESTAETIGUNG: { titel: "Auszug bestätigen (freiwillig)", beschreibung: "Am Mietverhältnis unter „Wohnungsgeberbestätigung“: kurzes Schreiben an die Mieter. Eine gesetzliche Bestätigung gibt es nur beim Einzug.", ort: "mietverhaeltnis" },
};

const spaeter = (d: Date, heute: Date) => (d.getTime() < heute.getTime() ? heute : d);

/** Schritte ohne Vorauswahl (Paket „interessenten“). */
export const FREIWILLIG: readonly AuszugSchritt[] = ["AUSZUGSBESTAETIGUNG"];

/** Drei Monate später, höchstens der letzte Tag des Zielmonats. */
function plusDreiMonate(d: Date): Date {
  const letzter = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 4, 0));
  return new Date(Math.min(letzter.getTime(), Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3, d.getUTCDate())));
}

export interface Zeitraum {
  von: Date;
  bis: Date;
}

/** Derselbe Tag im Jahr `jahr`; ein Monatsletzter bleibt Monatsletzter (28.02. → 29.02. im Schaltjahr). */
function gleicherTagIm(jahr: number, d: Date): Date {
  const [monat, tag] = [d.getUTCMonth(), d.getUTCDate()];
  const istLetzter = new Date(Date.UTC(d.getUTCFullYear(), monat, tag + 1)).getUTCDate() === 1;
  return new Date(Date.UTC(jahr, istLetzter ? monat + 1 : monat, istLetzter ? 0 : tag));
}

/**
 * Regel 2: letzter Tag des Abrechnungszeitraums, in dem das Mietende liegt. `bekannte` = Zeiträume der Kosten aus vorhandenen
 * Abrechnungen und Hauskosten: zuerst einer, der das Mietende enthält, sonst der jüngste, um ganze Jahre verschoben; ohne
 * bekannten Zeitraum das Kalenderjahr. Beispiel: bekannt 01.05.2025–30.04.2026, Mietende 31.05.2027 → 30.04.2028.
 */
export function endeDesAbrechnungszeitraums(ende: Date, bekannte: readonly Zeitraum[]): Date {
  const darin = bekannte.find((z) => z.von.getTime() <= ende.getTime() && ende.getTime() <= z.bis.getTime());
  if (darin) return darin.bis;
  const muster = bekannte.reduce<Date | null>((m, z) => (m && m.getTime() >= z.bis.getTime() ? m : z.bis), null) ?? new Date(Date.UTC(2000, 11, 31));
  const imJahr = gleicherTagIm(ende.getUTCFullYear(), muster);
  return imJahr.getTime() >= ende.getTime() ? imJahr : gleicherTagIm(ende.getUTCFullYear() + 1, muster);
}

/** Regel 2: vorbelegte Fälligkeit je Schritt. */
export function faelligkeiten(ende: Date, heute: Date, zeitraeume: readonly Zeitraum[] = []): Record<AuszugSchritt, Date> {
  return {
    TERMIN: spaeter(plusTage(ende, -28), heute),
    PROTOKOLL: spaeter(ende, heute),
    ZAEHLER: spaeter(ende, heute),
    KAUTION: spaeter(plusDreiMonate(ende), heute),
    NEBENKOSTEN: spaeter(abrechnungsFrist(endeDesAbrechnungszeitraums(ende, zeitraeume), heute).frist, heute),
    EXPOSE: spaeter(plusTage(ende, -56), heute),
    NACHMIETER: spaeter(plusTage(ende, -28), heute),
    AUSZUGSBESTAETIGUNG: spaeter(plusTage(ende, 7), heute),
  };
}

export interface VorhandeneAufgabe {
  id: string;
  schritt: string | null;
  erledigt: boolean;
  /** aus demselben Vorgang (Aufhebungsvertrag bzw. bestätigte Kündigungen, Regel 3) */
  eigene: boolean;
}

/** Regel 3: die Aufgabe, die einen Schritt schon abdeckt, sonst null. */
export function schonAngelegt<T extends VorhandeneAufgabe>(schritt: AuszugSchritt, vorhanden: readonly T[]): T | null {
  return vorhanden.find((a) => a.schritt === schritt && (a.eigene || !a.erledigt)) ?? null;
}

/** Regel 4: offene Aufgaben, die später fällig sind als zum geltenden Mietende vorgeschlagen, mit dem Vorschlag. */
export function zuSpaetFaellig<T extends { schritt: string | null; erledigt: boolean; faelligAm: Date | null }>(aufgaben: readonly T[], faellig: Record<AuszugSchritt, Date>): (T & { vorschlag: Date })[] {
  return aufgaben.flatMap((a) => {
    const vorschlag = a.schritt ? (faellig as Partial<Record<string, Date>>)[a.schritt] : undefined;
    return !a.erledigt && a.faelligAm && vorschlag && a.faelligAm.getTime() > vorschlag.getTime() ? [{ ...a, vorschlag }] : [];
  });
}
