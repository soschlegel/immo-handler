// Mietstufen (Paket „mietkonto“): Kaltmiete und Nebenkosten-Vorauszahlung gelten je Stufe „ab Datum“. Reine
// Funktionen auf Kalendertagen (00:00 UTC, nur getUTC…), Geld in ganzen Cent.
//
// Regeln:
// - Eine Stufe gilt von ihrem Datum bis zum Tag vor der nächsten Stufe. Die erste Stufe beginnt mit dem
//   Mietverhältnis; vor ihr (falls doch einmal ein Tag davor gefragt ist) gilt sie ebenfalls.
// - Monatsbetrag (Soll) eines Kalendermonats: Je Tag im Mietverhältnis zählt die an diesem Tag gültige Stufe.
//   Kaltmiete und Vorauszahlung je für sich = Σ (Monatsbetrag der Stufe × Tage dieser Stufe im Monat) / Tage des
//   Monats, kaufmännisch auf ganze Cent gerundet (`rundeDiv`, halbe Cent aufwärts). Ein ganzer Monat mit einer
//   Stufe ergibt genau deren Betrag; Ein- und Auszug mitten im Monat und Stufenwechsel mitten im Monat werden
//   taggenau anteilig (Beispiel: 900 € Kaltmiete, Einzug am 16.04. → 15/30 Tage → 450,00 €).
// - Eine leere Vorauszahlung zählt als 0.

import { TAG_MS } from "@/lib/datum";
import { rundeDiv } from "@/lib/kaufrechner/rechnen";

export const MIETSTUFE_GRUENDE = ["VEREINBARUNG", "MIETSPIEGEL", "INDEX", "STAFFEL", "MODERNISIERUNG", "SONSTIGES", "BETRIEBSKOSTEN", "VERGLEICHSMIETE"] as const;
export type MietstufeGrund = (typeof MIETSTUFE_GRUENDE)[number];

export const MIETSTUFE_GRUND_TEXT: Record<MietstufeGrund, string> = {
  VEREINBARUNG: "Vereinbarung",
  MIETSPIEGEL: "Mietspiegel",
  INDEX: "Indexmiete",
  STAFFEL: "Staffelmiete",
  MODERNISIERUNG: "Modernisierung",
  SONSTIGES: "Sonstiges",
  // Paket „nebenkosten“: neue Vorauszahlung nach einer Betriebskostenabrechnung
  BETRIEBSKOSTEN: "Betriebskosten",
  // Paket „mieterhoehung“: Zustimmung nach § 558 BGB, gleich womit begründet
  VERGLEICHSMIETE: "Vergleichsmiete",
};

export function grundText(grund: string): string {
  return (MIETSTUFE_GRUND_TEXT as Record<string, string>)[grund] ?? grund;
}

export interface Stufe {
  gueltigAb: Date;
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number | null;
}

export interface Laufzeit {
  beginn: Date;
  ende: Date | null;
}

/** Stufen aufsteigend nach Datum (Kopie). */
export function sortiereStufen<S extends Stufe>(stufen: readonly S[]): S[] {
  return [...stufen].sort((a, b) => a.gueltigAb.getTime() - b.gueltigAb.getTime());
}

/** Am Tag gültige Stufe: die letzte mit Datum ≤ Tag; vor der ersten die erste. Null ohne Stufen. */
export function stufeAm<S extends Stufe>(stufen: readonly S[], tag: Date): S | null {
  const sortiert = sortiereStufen(stufen);
  let treffer: S | null = sortiert[0] ?? null;
  for (const stufe of sortiert) {
    if (stufe.gueltigAb.getTime() <= tag.getTime()) treffer = stufe;
    else break;
  }
  return treffer;
}

export const tageImMonat = (jahr: number, monat0: number) => new Date(Date.UTC(jahr, monat0 + 1, 0)).getUTCDate();

export interface MonatsSoll {
  kaltmieteCent: number;
  nebenkostenCent: number;
  /** Tage im Mietverhältnis in diesem Monat */
  tage: number;
  monatstage: number;
  /** true, wenn nicht der ganze Monat mit einer Stufe gilt (Teilmonat oder Stufenwechsel) */
  anteilig: boolean;
}

/** Soll eines Kalendermonats (siehe Dateikopf); null, wenn das Mietverhältnis im Monat keinen Tag läuft. */
export function monatsSoll(laufzeit: Laufzeit, stufen: readonly Stufe[], jahr: number, monat0: number): MonatsSoll | null {
  const monatstage = tageImMonat(jahr, monat0);
  const erster = Date.UTC(jahr, monat0, 1);
  const sortiert = sortiereStufen(stufen);
  if (sortiert.length === 0) return null;
  let kalt = 0;
  let nk = 0;
  let tage = 0;
  const genutzt = new Set<Stufe>();
  for (let t = 0; t < monatstage; t++) {
    const ms = erster + t * TAG_MS;
    if (ms < laufzeit.beginn.getTime()) continue;
    if (laufzeit.ende && ms > laufzeit.ende.getTime()) break;
    const stufe = stufeAm(sortiert, new Date(ms))!;
    genutzt.add(stufe);
    kalt += stufe.kaltmieteCent;
    nk += stufe.nebenkostenVorauszahlungCent ?? 0;
    tage++;
  }
  if (tage === 0) return null;
  return {
    kaltmieteCent: rundeDiv(kalt, monatstage),
    nebenkostenCent: rundeDiv(nk, monatstage),
    tage,
    monatstage,
    anteilig: tage < monatstage || genutzt.size > 1,
  };
}

/** Monatsschlüssel „JJJJ-MM“. */
export function monatSchluessel(jahr: number, monat0: number): string {
  return `${jahr}-${String(monat0 + 1).padStart(2, "0")}`;
}

/** Erster Tag des Monats eines Datums. */
export function monatsErster(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/** „Dezember 2026“ */
export function monatText(jahr: number, monat0: number): string {
  return `${MONATE[monat0]} ${jahr}`;
}

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
