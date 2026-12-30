// Kennzahlen je Jahr (Paket „auswertungen“). Reine Funktionen; fehlt eine Angabe, ist der Wert null und nennt das Fehlende.
//
// Regeln:
// 1. Bruttomietrendite = gebuchte Kaltmieten des Jahres / Kaufpreis. Nettomietrendite = (Einnahmen − Ausgaben ohne Darlehenszinsen und
//    Tilgung) / Kaufpreis. Kaufpreis ohne Nebenkosten des Kaufs (die App kennt sie nicht).
//    Beispiel: Kaltmieten 10.200,00 €, Kaufpreis 245.000,00 € → 4,16 %.
// 2. Eine Rendite gibt es nur für ein volles Jahr: nicht für das laufende Jahr, das Kaufjahr und Jahre mit zeitweiser Selbstnutzung.
//    Über mehrere Einheiten zählen die, für die alles vorliegt (Kaufpreis und, falls vermietet, Mietbuchungen); Zähler und Nenner stammen
//    aus denselben Einheiten, `umfang` nennt die übrigen. Ganzjährig selbst genutzte und noch nicht gekaufte Einheiten zählen nie.
//    Beispiel: A 6.000,00 € Miete auf 200.000,00 €, B 9.000,00 € Miete ohne Kaufpreis → 3,00 % über 1 von 2 Einheiten.
//    Buchungen am Objekt (nicht auf Einheiten verteilt) zählen nur mit, wenn keine zählende Einheit des Objekts fehlt.
// 3. Leerstand = Tage ohne Mietverhältnis und ohne Selbstnutzung / Tage ohne Selbstnutzung, je Einheit ab Kaufdatum (ohne Kaufdatum ab
//    dem ersten eingetragenen Mietverhältnis bzw. der ersten Selbstnutzung), im laufenden Jahr bis heute. Einheiten ohne eine dieser
//    Angaben nennt `umfang`; Leertage und Tage stammen nur aus den übrigen. Im Jahr nie vermietbare Einheiten zählen nicht.
//    Beispiel 2025: A vermietet bis 30.06. → 184 von 365 Tagen leer, B ohne Kaufdatum und Mietverhältnis → 50,41 % über 1 von 2 Einheiten.
// 4. Kaltmiete je m² = Kaltmiete im Monat laut Mietstufe am Stichtag (31.12. bzw. heute) / Wohnfläche der dann vermieteten Einheiten,
//    ohne Stellplätze. Miete und Fläche stammen aus denselben Einheiten; vermietete ohne Kaltmiete oder Wohnfläche nennt `umfang`.
//    Beispiel: A 600,00 € auf 50 m², B 900,00 € ohne Wohnfläche → 12,00 € über 1 von 2 Einheiten. Leere zählen in „von“ nicht mit.

import { TAG_MS } from "@/lib/datum";
import { rundeDiv, verhaeltnisBp } from "@/lib/kaufrechner/rechnen";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { jahresAnteil, tageImJahrVon } from "@/lib/nutzung";
import { istAktuell, type Zeitraum } from "@/lib/zeitraum";
import type { EinheitStamm, Kennzahl, Weggelassen } from "./typen";

const ohne = (...fehlt: string[]): Kennzahl => ({ wert: null, fehlt: [...new Set(fehlt)] });

/** 31.12. des Jahres, im laufenden Jahr heute */
export function stichtagIm(jahr: number, heute: Date): Date {
  return new Date(Math.min(Date.UTC(jahr, 11, 31), heute.getTime()));
}

/** Einheiten einer Rendite: Summe ihrer Kaufpreise, wer dabei ist und wer fehlt */
export interface RenditeBasis {
  kaufpreisCent: Kennzahl;
  /** Einheiten im Nenner */
  dabei: ReadonlySet<string>;
  /** zählende Einheiten ohne die nötigen Angaben */
  ohne: Weggelassen[];
}

/** Kaufpreis der Einheiten, die für eine Rendite des Jahres zählen (Regel 2); `mitMiete`: Einheiten mit Mietbuchungen in diesem Jahr */
export function renditeBasis(einheiten: readonly EinheitStamm[], jahr: number, heute: Date, mitMiete: ReadonlySet<string>): RenditeBasis {
  const keine = (fehlt: string[], weg: Weggelassen[] = []): RenditeBasis => ({ kaufpreisCent: ohne(...fehlt), dabei: new Set(), ohne: weg });
  if (jahr >= heute.getUTCFullYear()) return keine(["Das Jahr ist noch nicht zu Ende."]);
  const fehlt: string[] = [];
  const weg: Weggelassen[] = [];
  const dabei = new Set<string>();
  let summe = 0;
  for (const e of einheiten) {
    const nutzung = jahresAnteil(e.selbstnutzungen, jahr);
    if (nutzung.tage === 0 || (e.kaufdatum && e.kaufdatum.getUTCFullYear() > jahr)) continue;
    const lasseWeg = (grund: string, text = grund) => {
      weg.push({ grund, ort: e.titel, wohnungId: e.id });
      fehlt.push(`${text}: ${e.titel}`);
    };
    if (e.kaufpreisCent === null) lasseWeg("Kaufpreis");
    else if (nutzung.selbstTage > 0) lasseWeg("volles Jahr (zeitweise selbst genutzt)", "Kein volles Jahr (zeitweise selbst genutzt)");
    else if (e.kaufdatum && e.kaufdatum.getUTCFullYear() === jahr && e.kaufdatum.getTime() > Date.UTC(jahr, 0, 1)) lasseWeg("volles Jahr (Kaufjahr)", "Kein volles Jahr (Kaufjahr)");
    else if (!mitMiete.has(e.id) && e.mietverhaeltnisse.some((m) => tageImJahrVon(m, jahr) > 0)) lasseWeg(`Mietbuchungen ${jahr}`);
    else {
      dabei.add(e.id);
      summe += e.kaufpreisCent;
    }
  }
  if (dabei.size === 0) return keine(fehlt.length > 0 ? fehlt : ["In diesem Jahr keine vermietbare Einheit im Bestand."], weg);
  if (summe <= 0) return keine(["Kaufpreis größer 0"], weg);
  return { kaufpreisCent: { wert: summe, fehlt: [] }, dabei, ohne: weg };
}

/** `ohneEintraege`: Buchungen am Objekt, die im Ertrag nicht enthalten sind */
export function rendite(ertragCent: number, basis: RenditeBasis, hatBuchungen: boolean, ohneEintraege: readonly Weggelassen[] = []): Kennzahl {
  if (basis.kaufpreisCent.wert === null) return basis.kaufpreisCent;
  if (!hatBuchungen) return ohne("Buchungen in diesem Jahr");
  return mitUmfang({ wert: verhaeltnisBp(ertragCent, basis.kaufpreisCent.wert), fehlt: [] }, basis.dabei.size, basis.dabei.size + basis.ohne.length, [...basis.ohne, ...ohneEintraege]);
}

/** Setzt den Umfang nur, wenn etwas fehlt */
export function mitUmfang(k: Kennzahl, ueber: number, von: number, weg: readonly Weggelassen[]): Kennzahl {
  return weg.length === 0 ? k : { ...k, umfang: { ueber, von, ohne: [...weg] } };
}

function tageIn(z: Zeitraum, von: number, bis: number): number {
  const a = Math.max(z.beginn.getTime(), von);
  const b = Math.min(z.ende?.getTime() ?? Infinity, bis);
  return b < a ? 0 : Math.round((b - a) / TAG_MS) + 1;
}

/** Kennzahl über die vollständigen Einheiten; ohne eine einzige null mit den Gründen, sonst `leer` (Regeln 3 und 4) */
function ueberVorhandene(dabei: number, weg: readonly Weggelassen[], wert: () => number | null, leer: string): Kennzahl {
  if (dabei === 0) return ohne(...(weg.length > 0 ? weg.map((w) => `${w.grund}: ${w.ort}`) : [leer]));
  return mitUmfang({ wert: wert(), fehlt: [] }, dabei, dabei + weg.length, weg);
}

/** Regel 3; `tage`: Leertage derselben Einheiten */
export function leerstand(einheiten: readonly EinheitStamm[], jahr: number, heute: Date): { bp: Kennzahl; tage: number | null } {
  const bis = stichtagIm(jahr, heute).getTime();
  const weg: Weggelassen[] = [];
  let dabei = 0;
  let leer = 0;
  let vermietbar = 0;
  for (const e of einheiten) {
    const ab = e.kaufdatum?.getTime() ?? Math.min(...[...e.mietverhaeltnisse, ...e.selbstnutzungen].map((z) => z.beginn.getTime()));
    if (!Number.isFinite(ab)) {
      weg.push({ grund: "Kaufdatum oder Mietverhältnis", ort: e.titel, wohnungId: e.id });
      continue;
    }
    const von = Math.max(Date.UTC(jahr, 0, 1), ab);
    if (von > bis) continue;
    const tage = Math.round((bis - von) / TAG_MS) + 1;
    const selbst = Math.min(tage, e.selbstnutzungen.reduce((s, z) => s + tageIn(z, von, bis), 0));
    if (tage === selbst) continue;
    const vermietet = Math.min(tage - selbst, e.mietverhaeltnisse.reduce((s, z) => s + tageIn(z, von, bis), 0));
    dabei++;
    vermietbar += tage - selbst;
    leer += tage - selbst - vermietet;
  }
  return { bp: ueberVorhandene(dabei, weg, () => verhaeltnisBp(leer, vermietbar), "In diesem Jahr keine vermietbare Einheit im Bestand."), tage: dabei > 0 ? leer : null };
}

/** Regel 4: Cent je m² im Monat */
export function kaltmieteJeQm(einheiten: readonly EinheitStamm[], jahr: number, heute: Date): Kennzahl {
  const tag = stichtagIm(jahr, heute);
  const weg: Weggelassen[] = [];
  let dabei = 0;
  let miete = 0;
  let flaeche = 0;
  for (const e of einheiten) {
    if (e.art === "STELLPLATZ") continue;
    const stufe = e.mietverhaeltnisse.filter((m) => istAktuell(m, tag)).map((m) => stufeAm(m.stufen, tag))[0];
    if (stufe === undefined) continue;
    if (stufe === null || !e.flaecheHundertstelQm) weg.push({ grund: stufe === null ? "Kaltmiete" : "Wohnfläche", ort: e.titel, wohnungId: e.id });
    else {
      dabei++;
      miete += stufe.kaltmieteCent;
      flaeche += e.flaecheHundertstelQm;
    }
  }
  return ueberVorhandene(dabei, weg, () => rundeDiv(miete * 100, flaeche), "Am Stichtag keine Wohnung und kein Haus vermietet.");
}
