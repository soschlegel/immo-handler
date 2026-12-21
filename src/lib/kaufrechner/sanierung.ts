// Sanierung im Kaufrechner (Paket „kauf3“): Übernahme aus der Sanierungsschätzung und aus Hinweisen der Unterlagen in
// die Eingaben eines Szenarios, Umrechnung mittelfristiger Maßnahmen in die Rücklage. Reine Funktionen.
//
// Regeln:
// - „Aus Sanierungsschätzung übernehmen“ ersetzt nur die Zeilen der Quelle „sanierung“: Anfangsinvestition = bisherige
//   Investition − Summe der alten Sanierungszeilen + Summe der neuen (nie unter 0). So bleiben von Hand eingetragene
//   Beträge und Zeilen aus Hinweisen erhalten, und zweimaliges Übernehmen zählt nichts doppelt.
// - Mittelfristig fällige Maßnahmen (Sondereigentum) und die Beträge des Gemeinschaftseigentums werden ersetzt, nicht
//   addiert.
// - Ein Betrag aus einem Hinweis (z. B. Sonderumlage) kommt als eigene Zeile (Quelle „hinweis“) zur Investition bzw. zu
//   den sonstigen Kosten; derselbe Hinweis nur einmal je Szenario (sonst unverändert, `doppelt`).
// - Rücklage: mittelfristig / 10 Jahre / Wohnfläche = Zuschlag in Cent je m² und Jahr (gerundet); ohne Wohnfläche 0.
//   Bei Eigennutzung mittelfristig / 120 Monate als zusätzliche laufende Kosten.

import type { AufstellungZeile, Eingaben } from "./eingaben";
import { rundeDiv } from "./rechnen";

export const RUECKLAGE_JAHRE = 10;

export interface UebernahmeAusSchaetzung {
  aufstellung: { bauteil: string; bezeichnung: string; betragCent: number }[];
  mittelfristigCent: number;
  gemeinschaftSofortCent: number;
  gemeinschaftMittelfristigCent: number;
}

const summe = (zeilen: readonly AufstellungZeile[]) => zeilen.reduce((a, z) => a + z.betragCent, 0);

export function wendeSanierungAn(eingaben: Eingaben, u: UebernahmeAusSchaetzung, datum: string): Eingaben {
  const alt = eingaben.sanierung.aufstellung;
  const altSanierung = alt.filter((z) => z.quelle === "sanierung");
  const neu: AufstellungZeile[] = u.aufstellung.map((z) => ({ quelle: "sanierung", ziel: "investition", schluessel: z.bauteil, bezeichnung: z.bezeichnung, betragCent: z.betragCent }));
  const investition = Math.max(0, eingaben.kauf.investitionCent - summe(altSanierung.filter((z) => z.ziel === "investition")) + summe(neu));
  return {
    ...eingaben,
    kauf: { ...eingaben.kauf, investitionCent: investition },
    sanierung: {
      ...eingaben.sanierung,
      aufstellung: [...neu, ...alt.filter((z) => z.quelle !== "sanierung")],
      uebernommenAm: datum,
      mittelfristigCent: u.mittelfristigCent,
      gemeinschaftSofortCent: u.gemeinschaftSofortCent,
      gemeinschaftMittelfristigCent: u.gemeinschaftMittelfristigCent,
    },
  };
}

export interface HinweisBetrag {
  hinweisId: string;
  bezeichnung: string;
  betragCent: number;
  ziel: "investition" | "sonstige";
}

/** Betrag eines Hinweises ins Szenario; `doppelt`, wenn der Hinweis schon übernommen ist. */
export function uebernimmHinweisBetrag(eingaben: Eingaben, h: HinweisBetrag): { eingaben: Eingaben; doppelt: boolean } {
  const alt = eingaben.sanierung.aufstellung;
  if (alt.some((z) => z.quelle === "hinweis" && z.schluessel === h.hinweisId)) return { eingaben, doppelt: true };
  const zeile: AufstellungZeile = { quelle: "hinweis", ziel: h.ziel, schluessel: h.hinweisId, bezeichnung: h.bezeichnung.slice(0, 200), betragCent: h.betragCent };
  const kauf =
    h.ziel === "investition"
      ? { ...eingaben.kauf, investitionCent: eingaben.kauf.investitionCent + h.betragCent }
      : { ...eingaben.kauf, sonstigeCent: eingaben.kauf.sonstigeCent + h.betragCent };
  return { eingaben: { ...eingaben, kauf, sanierung: { ...eingaben.sanierung, aufstellung: [...alt, zeile] } }, doppelt: false };
}

/** Zuschlag zur Rücklage in Cent je m² und Jahr (0 ohne Option, Betrag oder Wohnfläche). */
export function ruecklageZuschlagQmJahrCent(eingaben: Eingaben, wohnflaecheHundertstel: number | null): number {
  const san = eingaben.sanierung;
  if (!san.mittelfristigInRuecklage || san.mittelfristigCent <= 0 || !wohnflaecheHundertstel || wohnflaecheHundertstel <= 0) return 0;
  // mittelfristig / 10 / (Fläche / 100)
  return rundeDiv(san.mittelfristigCent * 100, RUECKLAGE_JAHRE * wohnflaecheHundertstel);
}

/** Zusätzliche laufende Kosten im Monat bei Eigennutzung. */
export function mittelfristigMonatCent(eingaben: Eingaben): number {
  const san = eingaben.sanierung;
  return san.mittelfristigInRuecklage && san.mittelfristigCent > 0 ? rundeDiv(san.mittelfristigCent, RUECKLAGE_JAHRE * 12) : 0;
}
