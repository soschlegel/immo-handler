// Kennzahlen je Jahr (Paket „auswertungen“). Reine Funktionen; fehlt eine Angabe, ist der Wert null und nennt das Fehlende.
//
// Regeln:
// 1. Bruttomietrendite = gebuchte Kaltmieten des Jahres / Kaufpreis. Nettomietrendite = (Einnahmen − Ausgaben ohne Darlehenszinsen und
//    Tilgung) / Kaufpreis. Kaufpreis ohne Nebenkosten des Kaufs (die App kennt sie nicht).
//    Beispiel: Kaltmieten 10.200,00 €, Kaufpreis 245.000,00 € → 4,16 %.
// 2. Eine Rendite gibt es nur für ein volles Jahr: nicht für das laufende Jahr, das Kaufjahr und Jahre mit zeitweiser Selbstnutzung,
//    und nur, wenn jede zählende Einheit einen Kaufpreis und, falls sie vermietet war, auch Mietbuchungen hat. Ganzjährig selbst genutzte und noch nicht gekaufte Einheiten zählen nicht.
// 3. Leerstand = Tage ohne Mietverhältnis und ohne Selbstnutzung / Tage ohne Selbstnutzung, je Einheit ab Kaufdatum (ohne Kaufdatum ab
//    dem ersten eingetragenen Mietverhältnis bzw. der ersten Selbstnutzung), im laufenden Jahr bis heute.
// 4. Kaltmiete je m² = Kaltmiete im Monat laut Mietstufe am Stichtag (31.12. bzw. heute) / Wohnfläche der dann vermieteten Einheiten,
//    ohne Stellplätze.

import { TAG_MS } from "@/lib/datum";
import { rundeDiv, verhaeltnisBp } from "@/lib/kaufrechner/rechnen";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { jahresAnteil, tageImJahrVon } from "@/lib/nutzung";
import { istAktuell, type Zeitraum } from "@/lib/zeitraum";
import type { EinheitStamm, Kennzahl } from "./typen";

const ohne = (...fehlt: string[]): Kennzahl => ({ wert: null, fehlt: [...new Set(fehlt)] });

/** 31.12. des Jahres, im laufenden Jahr heute */
export function stichtagIm(jahr: number, heute: Date): Date {
  return new Date(Math.min(Date.UTC(jahr, 11, 31), heute.getTime()));
}

/** Kaufpreis der Einheiten, die für eine Rendite des Jahres zählen (Regel 2); `mitMiete`: Einheiten mit Mietbuchungen in diesem Jahr */
export function renditeBasis(einheiten: readonly EinheitStamm[], jahr: number, heute: Date, mitMiete: ReadonlySet<string>): Kennzahl {
  if (jahr >= heute.getUTCFullYear()) return ohne("Das Jahr ist noch nicht zu Ende.");
  const fehlt: string[] = [];
  let summe = 0;
  let zahl = 0;
  for (const e of einheiten) {
    const nutzung = jahresAnteil(e.selbstnutzungen, jahr);
    if (nutzung.tage === 0 || (e.kaufdatum && e.kaufdatum.getUTCFullYear() > jahr)) continue;
    zahl += 1;
    if (e.kaufpreisCent === null) fehlt.push(`Kaufpreis: ${e.titel}`);
    else if (nutzung.selbstTage > 0) fehlt.push(`Kein volles Jahr (zeitweise selbst genutzt): ${e.titel}`);
    else if (e.kaufdatum && e.kaufdatum.getUTCFullYear() === jahr && e.kaufdatum.getTime() > Date.UTC(jahr, 0, 1)) fehlt.push(`Kein volles Jahr (Kaufjahr): ${e.titel}`);
    else if (!mitMiete.has(e.id) && e.mietverhaeltnisse.some((m) => tageImJahrVon(m, jahr) > 0)) fehlt.push(`Mietbuchungen ${jahr}: ${e.titel}`);
    else summe += e.kaufpreisCent;
  }
  if (fehlt.length > 0) return ohne(...fehlt);
  if (zahl === 0) return ohne("In diesem Jahr keine vermietbare Einheit im Bestand.");
  if (summe <= 0) return ohne("Kaufpreis größer 0");
  return { wert: summe, fehlt: [] };
}

export function rendite(ertragCent: number, basis: Kennzahl, hatBuchungen: boolean): Kennzahl {
  if (basis.wert === null) return basis;
  if (!hatBuchungen) return ohne("Buchungen in diesem Jahr");
  return { wert: verhaeltnisBp(ertragCent, basis.wert), fehlt: [] };
}

function tageIn(z: Zeitraum, von: number, bis: number): number {
  const a = Math.max(z.beginn.getTime(), von);
  const b = Math.min(z.ende?.getTime() ?? Infinity, bis);
  return b < a ? 0 : Math.round((b - a) / TAG_MS) + 1;
}

/** Regel 3 */
export function leerstand(einheiten: readonly EinheitStamm[], jahr: number, heute: Date): { bp: Kennzahl; tage: number | null } {
  const bis = stichtagIm(jahr, heute).getTime();
  const fehlt: string[] = [];
  let leer = 0;
  let vermietbar = 0;
  for (const e of einheiten) {
    const ab = e.kaufdatum?.getTime() ?? Math.min(...[...e.mietverhaeltnisse, ...e.selbstnutzungen].map((z) => z.beginn.getTime()));
    if (!Number.isFinite(ab)) {
      fehlt.push(`Kaufdatum oder Mietverhältnis: ${e.titel}`);
      continue;
    }
    const von = Math.max(Date.UTC(jahr, 0, 1), ab);
    if (von > bis) continue;
    const tage = Math.round((bis - von) / TAG_MS) + 1;
    const selbst = Math.min(tage, e.selbstnutzungen.reduce((s, z) => s + tageIn(z, von, bis), 0));
    const vermietet = Math.min(tage - selbst, e.mietverhaeltnisse.reduce((s, z) => s + tageIn(z, von, bis), 0));
    vermietbar += tage - selbst;
    leer += tage - selbst - vermietet;
  }
  if (fehlt.length > 0) return { bp: ohne(...fehlt), tage: null };
  if (vermietbar === 0) return { bp: ohne("In diesem Jahr keine vermietbare Einheit im Bestand."), tage: null };
  return { bp: { wert: verhaeltnisBp(leer, vermietbar), fehlt: [] }, tage: leer };
}

/** Regel 4: Cent je m² im Monat */
export function kaltmieteJeQm(einheiten: readonly EinheitStamm[], jahr: number, heute: Date): Kennzahl {
  const tag = stichtagIm(jahr, heute);
  const fehlt: string[] = [];
  let miete = 0;
  let flaeche = 0;
  for (const e of einheiten) {
    if (e.art === "STELLPLATZ") continue;
    const stufe = e.mietverhaeltnisse.filter((m) => istAktuell(m, tag)).map((m) => stufeAm(m.stufen, tag))[0];
    if (stufe === undefined) continue;
    if (stufe === null) fehlt.push(`Kaltmiete: ${e.titel}`);
    else if (!e.flaecheHundertstelQm) fehlt.push(`Wohnfläche: ${e.titel}`);
    else {
      miete += stufe.kaltmieteCent;
      flaeche += e.flaecheHundertstelQm;
    }
  }
  if (fehlt.length > 0) return ohne(...fehlt);
  if (flaeche === 0) return ohne("Am Stichtag keine Wohnung und kein Haus vermietet.");
  return { wert: rundeDiv(miete * 100, flaeche), fehlt: [] };
}
