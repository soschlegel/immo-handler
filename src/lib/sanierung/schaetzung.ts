// Sanierungsschätzung (Paket „kauf3“): Zustandsvorschlag aus dem Alter und Summen als Spanne. Reine Funktionen ohne
// Datenbank, laufen auch im Browser. Ergebnisse werden nie gespeichert.
//
// Regeln:
// - Zustände: UNBEKANNT, GUT, MITTELFRISTIG (in den nächsten Jahren fällig), FAELLIG (sofort fällig), ERNEUERT.
// - Vorschlag aus dem Alter (nur Vorschlag, als solcher gekennzeichnet): Alter = Stichjahr − (Jahr der letzten
//   Erneuerung, sonst Baujahr). Alter ≥ Lebensdauer „bis“ → FAELLIG; Alter ≥ Lebensdauer „von“ → MITTELFRISTIG;
//   sonst GUT. Ohne Erneuerungsjahr und Baujahr kein Vorschlag (null); ein Jahr in der Zukunft gilt als Alter 0.
// - Je Bauteil mit Zustand FAELLIG oder MITTELFRISTIG: Spanne = Menge × Richtwert von/bis (Menge in Hundertsteln,
//   kaufmännisch auf den Cent gerundet); gewählter Ansatz = eigener Betrag, sonst die Mitte der Spanne (gerundet).
//   Ein eigener Betrag ersetzt auch die Spanne (von = bis = Betrag), damit Spanne und Ansatz zusammenpassen.
// - Gemeinschaftseigentum nur bei Objekten mit WEG: Kennzeichen am Bauteil des Objekts, sonst die Vorgabe des
//   Bauteils. Ohne WEG ist alles Sondereigentum (der Käufer zahlt selbst).
// - Summen getrennt nach „sofort fällig“ und „mittelfristig“ und je nach Sonder- und Gemeinschaftseigentum.

import { anteil, rundeDiv } from "@/lib/kaufrechner/rechnen";
import { BAUTEILE, bauteil, mengeVorbelegt, richtwertFuer, type Bauteil, type Richtwert } from "./bauteile";

export const ZUSTAENDE = ["UNBEKANNT", "GUT", "MITTELFRISTIG", "FAELLIG", "ERNEUERT"] as const;
export type Zustand = (typeof ZUSTAENDE)[number];

export const ZUSTAND_TEXT: Record<Zustand, string> = {
  UNBEKANNT: "unbekannt",
  GUT: "gut",
  MITTELFRISTIG: "mittelfristig fällig",
  FAELLIG: "fällig",
  ERNEUERT: "erneuert",
};

/** Angaben je Bauteil am Objekt (wie gespeichert). */
export interface ZustandAngabe {
  bauteil: string;
  zustand: Zustand;
  erneuertJahr: number | null;
  /** Menge in Hundertsteln; null = vorbelegt */
  mengeHundertstel: number | null;
  eigenerBetragCent: number | null;
  /** null = Vorgabe des Bauteils */
  gemeinschaft: boolean | null;
  notiz?: string | null;
}

export interface Spanne {
  vonCent: number;
  bisCent: number;
  ansatzCent: number;
}

export interface SchaetzPosition {
  bauteil: string;
  bezeichnung: string;
  zustand: Zustand;
  vorschlag: Zustand | null;
  mengeHundertstel: number;
  mengeVorbelegt: boolean;
  gemeinschaft: boolean;
  richtwert: Richtwert & { angepasst: boolean };
  /** nur bei FAELLIG oder MITTELFRISTIG */
  spanne: Spanne | null;
  eigenerBetrag: boolean;
}

export interface Teilsumme {
  sonder: Spanne;
  gemeinschaft: Spanne;
}

export interface Schaetzung {
  positionen: SchaetzPosition[];
  sofort: Teilsumme;
  mittelfristig: Teilsumme;
  /** Bauteile ohne Angabe oder mit Zustand UNBEKANNT */
  unbekannt: number;
}

export interface SchaetzRahmen {
  baujahr: number | null;
  wohnflaecheHundertstel: number | null;
  weg: boolean;
  stichjahr: number;
}

/** Zustandsvorschlag aus Alter und Lebensdauer (null ohne Bezugsjahr). */
export function zustandAusAlter(b: Pick<Bauteil, "lebensdauerVon" | "lebensdauerBis">, erneuertJahr: number | null, baujahr: number | null, stichjahr: number): Zustand | null {
  const bezug = erneuertJahr ?? baujahr;
  if (bezug === null) return null;
  const alter = Math.max(0, stichjahr - bezug);
  if (alter >= b.lebensdauerBis) return "FAELLIG";
  if (alter >= b.lebensdauerVon) return "MITTELFRISTIG";
  return "GUT";
}

const NULL_SPANNE: Spanne = { vonCent: 0, bisCent: 0, ansatzCent: 0 };

function addiere(a: Spanne, b: Spanne): Spanne {
  return { vonCent: a.vonCent + b.vonCent, bisCent: a.bisCent + b.bisCent, ansatzCent: a.ansatzCent + b.ansatzCent };
}

/** Spanne eines Bauteils aus Menge und Richtwert bzw. eigenem Betrag. */
export function spanneFuer(richtwert: Richtwert, mengeHundertstel: number, eigenerBetragCent: number | null): Spanne {
  if (eigenerBetragCent !== null) return { vonCent: eigenerBetragCent, bisCent: eigenerBetragCent, ansatzCent: eigenerBetragCent };
  const von = anteil(richtwert.vonCent, mengeHundertstel, 100);
  const bis = anteil(richtwert.bisCent, mengeHundertstel, 100);
  return { vonCent: von, bisCent: bis, ansatzCent: rundeDiv(von + bis, 2) };
}

/** Schätzung über alle Bauteile (auch ohne Angabe, dann Zustand UNBEKANNT). */
export function rechneSchaetzung(angaben: readonly ZustandAngabe[], rahmen: SchaetzRahmen, anpassungen: ReadonlyMap<string, Richtwert> | Record<string, Richtwert> = {}): Schaetzung {
  const nach = new Map(angaben.map((a) => [a.bauteil, a]));
  let sofort: Teilsumme = { sonder: NULL_SPANNE, gemeinschaft: NULL_SPANNE };
  let mittel: Teilsumme = { sonder: NULL_SPANNE, gemeinschaft: NULL_SPANNE };
  let unbekannt = 0;
  const positionen = BAUTEILE.map((b): SchaetzPosition => {
    const a = nach.get(b.kennung);
    const zustand = a?.zustand ?? "UNBEKANNT";
    if (zustand === "UNBEKANNT") unbekannt += 1;
    const menge = a?.mengeHundertstel ?? mengeVorbelegt(b, rahmen.wohnflaecheHundertstel);
    const gemeinschaft = rahmen.weg && (a?.gemeinschaft ?? b.gemeinschaft);
    const richtwert = richtwertFuer(b, anpassungen);
    const eigener = a?.eigenerBetragCent ?? null;
    const relevant = zustand === "FAELLIG" || zustand === "MITTELFRISTIG";
    const spanne = relevant ? spanneFuer(richtwert, menge, eigener) : null;
    if (spanne) {
      const ziel = zustand === "FAELLIG" ? sofort : mittel;
      const neu = gemeinschaft ? { ...ziel, gemeinschaft: addiere(ziel.gemeinschaft, spanne) } : { ...ziel, sonder: addiere(ziel.sonder, spanne) };
      if (zustand === "FAELLIG") sofort = neu;
      else mittel = neu;
    }
    return {
      bauteil: b.kennung,
      bezeichnung: b.bezeichnung,
      zustand,
      vorschlag: zustandAusAlter(b, a?.erneuertJahr ?? null, rahmen.baujahr, rahmen.stichjahr),
      mengeHundertstel: menge,
      mengeVorbelegt: a?.mengeHundertstel == null,
      gemeinschaft,
      richtwert,
      spanne,
      eigenerBetrag: eigener !== null,
    };
  });
  return { positionen, sofort, mittelfristig: mittel, unbekannt };
}

/** Eine Zeile der Übernahme in den Kaufrechner. */
export interface UebernahmeZeile {
  bauteil: string;
  bezeichnung: string;
  betragCent: number;
}

/** Was „Aus Sanierungsschätzung übernehmen“ in ein Szenario schreibt (gewählter Ansatz). */
export interface SanierungsUebernahme {
  /** sofort fällig im Sondereigentum: Anfangsinvestition */
  aufstellung: UebernahmeZeile[];
  investitionCent: number;
  /** mittelfristig im Sondereigentum */
  mittelfristigCent: number;
  /** Gemeinschaftseigentum (Rücklage/Sonderumlage), nur zur Anzeige */
  gemeinschaftSofortCent: number;
  gemeinschaftMittelfristigCent: number;
}

export function uebernahmeAus(s: Schaetzung): SanierungsUebernahme {
  const aufstellung = s.positionen
    .filter((p) => p.zustand === "FAELLIG" && !p.gemeinschaft && p.spanne && p.spanne.ansatzCent > 0)
    .map((p) => ({ bauteil: p.bauteil, bezeichnung: p.bezeichnung, betragCent: p.spanne!.ansatzCent }));
  return {
    aufstellung,
    investitionCent: aufstellung.reduce((a, z) => a + z.betragCent, 0),
    mittelfristigCent: s.mittelfristig.sonder.ansatzCent,
    gemeinschaftSofortCent: s.sofort.gemeinschaft.ansatzCent,
    gemeinschaftMittelfristigCent: s.mittelfristig.gemeinschaft.ansatzCent,
  };
}

/** Prüft eine Kennung gegen die Liste der Bauteile. */
export function istBauteil(kennung: string): boolean {
  return bauteil(kennung) !== undefined;
}
