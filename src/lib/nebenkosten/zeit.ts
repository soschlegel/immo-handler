// Zeitanteile der Nebenkostenabrechnung (Paket „nebenkosten“): Tage, Gradtage und Zeiträume einer Einheit.
// Reine Funktionen; Datumswerte um 00:00 UTC, gelesen nur mit getUTC… (Projektregel).
//
// Regeln:
// 1. Tage zählen einschließlich Beginn und Ende (01.01.–31.03.2025 = 90 Tage).
// 2. Zeitanteil nach Tagen = Tage der Mietzeit im Abrechnungszeitraum / Tage des Abrechnungszeitraums.
// 3. Gradtage (§ 9b HeizkostenV, Ersatz bei Heizkosten ohne Zwischenablesung; nachgelesen am 22.12.2026 auf
//    gesetze-im-internet.de): Gradtagszahlen in Promille je Monat – Januar 170, Februar 150, März 130, April 80,
//    Mai 40, Juni bis August zusammen 40 (je 40/3), September 30, Oktober 80, November 120, Dezember 160; Summe
//    1000 (Tabelle in mehreren Quellen gleich, u. a. ista, Haufe, Berliner Mieterverein). Tagesanteil = Monatswert /
//    Tage des Monats. Gerechnet in ganzen Einheiten: 1 Promille = 3 × 377 580 Einheiten (377 580 = kgV von 28, 29,
//    30, 31), so ist jeder Tageswert eine ganze Zahl und ein Kalenderjahr ergibt genau 1000 Promille.
// 4. Zeiträume einer Einheit im Abrechnungszeitraum: jedes Mietverhältnis (Teil im Zeitraum), Selbstnutzung und
//    die Lücken dazwischen als Leerstand (trägt der Vermieter), lückenlos und ohne Überschneidung.
//
// Beispiele: Mietzeit 01.01.–31.03.2025 im Jahr 2025 → 90/365 Tage (24,66 %), Gradtage 450/1000 (45,0 %);
// 01.04.–31.12.2025 → 275/365 Tage, Gradtage 550/1000.

import { TAG_MS } from "@/lib/datum";

export interface Zeitraum {
  von: Date;
  bis: Date;
}

/** Tage von–bis einschließlich (Regel 1); 0, wenn bis vor von. */
export function tage(z: Zeitraum): number {
  const n = Math.round((z.bis.getTime() - z.von.getTime()) / TAG_MS) + 1;
  return n > 0 ? n : 0;
}

/** Schnitt zweier Zeiträume (Ende offen = null); null, wenn kein gemeinsamer Tag. */
export function schnitt(a: Zeitraum, b: { beginn: Date; ende: Date | null }): Zeitraum | null {
  const von = new Date(Math.max(a.von.getTime(), b.beginn.getTime()));
  const bis = new Date(Math.min(a.bis.getTime(), b.ende?.getTime() ?? Number.POSITIVE_INFINITY));
  return bis.getTime() < von.getTime() ? null : { von, bis };
}

// ---------------------------------------------------------------------------------------------------------------
// Gradtage (Regel 3)
// ---------------------------------------------------------------------------------------------------------------

/** Gradtagszahlen in Promille × 3 je Monat (Juni bis August je 40/3 ‰ = 40/3 × 3 = 40). */
const MONAT_DREIFACH = [510, 450, 390, 240, 120, 40, 40, 40, 90, 240, 360, 480] as const;
const KGV_MONATSTAGE = 377_580;
/** Einheiten je Promille. */
export const GRADTAG_EINHEITEN_JE_PROMILLE = 3 * KGV_MONATSTAGE;
/** Einheiten eines ganzen Jahres (1000 Promille). */
export const GRADTAG_EINHEITEN_JAHR = 1000 * GRADTAG_EINHEITEN_JE_PROMILLE;

const monatsTage = (jahr: number, monat0: number) => new Date(Date.UTC(jahr, monat0 + 1, 0)).getUTCDate();

/** Gradtag-Einheiten eines Tages. */
export function gradtagEinheitenAm(tag: Date): number {
  const m = tag.getUTCMonth();
  return (MONAT_DREIFACH[m] * KGV_MONATSTAGE) / monatsTage(tag.getUTCFullYear(), m);
}

/** Gradtag-Einheiten eines Zeitraums (Summe der Tageswerte). */
export function gradtagEinheiten(z: Zeitraum): number {
  let summe = 0;
  let jahr = z.von.getUTCFullYear();
  let monat0 = z.von.getUTCMonth();
  while (Date.UTC(jahr, monat0, 1) <= z.bis.getTime()) {
    const erster = Date.UTC(jahr, monat0, 1);
    const letzter = Date.UTC(jahr, monat0 + 1, 0);
    const von = Math.max(erster, z.von.getTime());
    const bis = Math.min(letzter, z.bis.getTime());
    if (bis >= von) {
      const n = Math.round((bis - von) / TAG_MS) + 1;
      summe += (n * MONAT_DREIFACH[monat0] * KGV_MONATSTAGE) / monatsTage(jahr, monat0);
    }
    monat0++;
    if (monat0 > 11) {
      monat0 = 0;
      jahr++;
    }
  }
  return summe;
}

/** Gradtag-Einheiten als Promille mit einer Nachkommastelle („450,0“). */
export function gradtagPromilleText(einheiten: number): string {
  return (Math.round((einheiten * 10) / GRADTAG_EINHEITEN_JE_PROMILLE) / 10).toLocaleString("de-DE", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Zeiträume einer Einheit (Regel 4)
// ---------------------------------------------------------------------------------------------------------------

export type PeriodenArt = "MIETE" | "LEER" | "SELBST";

export interface Periode extends Zeitraum {
  art: PeriodenArt;
  /** Id des Mietverhältnisses (nur MIETE) */
  mietverhaeltnisId: string | null;
  tage: number;
}

export interface Belegung {
  id: string;
  beginn: Date;
  ende: Date | null;
}

/**
 * Zerlegt den Abrechnungszeitraum in Zeiträume je Mietverhältnis, Selbstnutzung und Leerstand (Regel 4), nach
 * Beginn sortiert. Überschneidungen (sollte der Dienst verhindern) werden abgeschnitten: Wer früher beginnt, hat Vorrang.
 */
export function perioden(zeitraum: Zeitraum, mietverhaeltnisse: readonly Belegung[], selbstnutzungen: readonly Belegung[] = []): Periode[] {
  type Belegt = { art: "MIETE" | "SELBST"; id: string | null; z: Zeitraum };
  const belegt: Belegt[] = [];
  for (const m of mietverhaeltnisse) {
    const z = schnitt(zeitraum, m);
    if (z) belegt.push({ art: "MIETE", id: m.id, z });
  }
  for (const s of selbstnutzungen) {
    const z = schnitt(zeitraum, s);
    if (z) belegt.push({ art: "SELBST", id: null, z });
  }
  belegt.sort((a, b) => a.z.von.getTime() - b.z.von.getTime());
  const aus: Periode[] = [];
  let naechster = zeitraum.von.getTime();
  const leer = (von: number, bis: number) => {
    if (bis < von) return;
    const z = { von: new Date(von), bis: new Date(bis) };
    aus.push({ art: "LEER", mietverhaeltnisId: null, ...z, tage: tage(z) });
  };
  for (const b of belegt) {
    const von = Math.max(b.z.von.getTime(), naechster);
    if (b.z.bis.getTime() < von) continue;
    leer(naechster, von - TAG_MS);
    const z = { von: new Date(von), bis: b.z.bis };
    aus.push({ art: b.art, mietverhaeltnisId: b.art === "MIETE" ? b.id : null, ...z, tage: tage(z) });
    naechster = b.z.bis.getTime() + TAG_MS;
  }
  leer(naechster, zeitraum.bis.getTime());
  return aus;
}
