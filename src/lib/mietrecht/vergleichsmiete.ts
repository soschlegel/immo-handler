// Ortsübliche Vergleichsmiete, Mietpreisbremse und Kappungsgrenze als Überschlag (Paket „kauf2“). Reine Funktionen in
// Cent; keine Rechtsberatung. Stand der Regeln: 21.12.2026 (BGB in der Fassung mit verlängerter Mietpreisbremse).
//
// Begriffe:
// - Vergleichsmiete je m² als Spanne von/bis, optional mit Mittelwert (z. B. aus dem Mietspiegel, § 558c/§ 558d BGB).
//   Am Wohnobjekt als Vorgabe für seine Einheiten, an der Einheit abweichend (`wirksameSpanne`).
// - Basis = die Vergleichsmiete, mit der gerechnet wird: der Mittelwert, ohne Mittelwert der Oberwert der Spanne.
//   Begründung: Die ortsübliche Vergleichsmiete einer bestimmten Wohnung ist ein Wert innerhalb der Spanne, den erst die
//   Einordnung nach Ausstattung, Lage und Zustand ergibt (Orientierungshilfe des Mietspiegels); der Mittelwert ist der
//   übliche Ausgangspunkt, wenn nichts dafür oder dagegen spricht. Ohne Mittelwert kann die App die Wohnung nicht
//   einordnen; mit dem Oberwert warnt sie nur, wenn die Miete in jedem Fall über der Grenze liegt (keine falschen
//   Warnungen), und sagt dazu, dass die tatsächliche Grenze niedriger liegen kann.
//
// Regeln:
// - Einordnung der Miete je m²: unter (< von), in (von … bis), über (> bis) der Spanne.
// - Miete je m² = Monatsmiete × 100 / Wohnfläche in Hundertstel m², kaufmännisch auf den Cent.
// - Vergleichsmiete im Monat = Basis je m² × Wohnfläche (Hundertstel m² / 100), auf den Cent.
// - Mietpreisbremse (§ 556d Abs. 1 BGB): Bei Neuvermietung in einem Gebiet mit angespanntem Wohnungsmarkt höchstens
//   Vergleichsmiete + 10 %. Ob ein Gebiet dazugehört, bestimmt die Landesverordnung (§ 556d Abs. 2 BGB) – darum ein
//   Schalter am Objekt. Ausnahmen: Wohnung nach dem 1.10.2014 erstmals genutzt und vermietet (§ 556f Satz 1 BGB) und
//   erste Vermietung nach umfassender Modernisierung (§ 556f Satz 2 BGB) → Bremse gilt nicht; war die Vormiete höher,
//   darf sie wieder vereinbart werden (§ 556e Abs. 1 BGB). Nicht berücksichtigt: Modernisierung der letzten drei Jahre
//   (§ 556e Abs. 2 BGB), Staffel- und Indexmiete im Einzelnen, Rügepflicht.
// - Kappungsgrenze (§ 558 Abs. 3 BGB): Bei laufendem Mietverhältnis steigt die Miete innerhalb von drei Jahren um
//   höchstens 20 % (15 % in Gebieten mit abgesenkter Grenze) und nie über die Vergleichsmiete (§ 558 Abs. 1 BGB).
//   Gerechnet in Runden: Runde n = min(Miete der Runde n − 1 × 1,2 bzw. 1,15; Vergleichsmiete im Monat), nie unter
//   der bisherigen Miete. Annahme: gleichbleibende Vergleichsmiete, erste Erhöhung frühestens 15 Monate nach Beginn
//   bzw. letzter Erhöhung (§ 558 Abs. 1 BGB, nur als Text), jede weitere Runde drei Jahre nach der vorigen.

import { anteil, rundeDiv } from "@/lib/kaufrechner/rechnen";

/** Vergleichsmiete je m² in Cent. */
export interface Spanne {
  vonCent: number;
  bisCent: number;
  mittelCent: number | null;
}

export type Einordnung = "unter" | "in" | "ueber";
export type BasisArt = "mittelwert" | "oberwert";

/** Höchstzahl der Erhöhungsrunden, die die Kappungsrechnung betrachtet. */
export const MAX_RUNDEN = 5;

/** Gespeicherte Werte (Spalten) → Spanne; null, wenn keine vollständige Spanne vorliegt. */
export function spanneAus(w: { vergleichsmieteVonCent: number | null; vergleichsmieteBisCent: number | null; vergleichsmieteMittelCent: number | null }): Spanne | null {
  if (w.vergleichsmieteVonCent === null || w.vergleichsmieteBisCent === null) return null;
  return { vonCent: w.vergleichsmieteVonCent, bisCent: w.vergleichsmieteBisCent, mittelCent: w.vergleichsmieteMittelCent };
}

/** Wirksame Spanne einer Einheit: eigene, sonst die des Wohnobjekts. */
export function wirksameSpanne(einheit: Spanne | null, objekt: Spanne | null): { spanne: Spanne; herkunft: "einheit" | "objekt" } | null {
  if (einheit) return { spanne: einheit, herkunft: "einheit" };
  if (objekt) return { spanne: objekt, herkunft: "objekt" };
  return null;
}

/** Prüft eine Spanne (für Dienste): Meldung oder null. */
export function spannenFehler(s: { vonCent: number | null; bisCent: number | null; mittelCent: number | null }): string | null {
  const { vonCent, bisCent, mittelCent } = s;
  if (vonCent === null && bisCent === null && mittelCent === null) return null;
  if (vonCent === null || bisCent === null) return "Bitte die Spanne mit „von“ und „bis“ angeben (bei einem einzelnen Wert beide gleich).";
  if (vonCent > bisCent) return "„von“ darf nicht über „bis“ liegen.";
  if (bisCent > 100_000) return "Bitte die Vergleichsmiete je m² angeben (höchstens 1.000 € je m²).";
  if (mittelCent !== null && (mittelCent < vonCent || mittelCent > bisCent)) return "Der Mittelwert muss innerhalb der Spanne liegen.";
  return null;
}

export function basisQmCent(s: Spanne): { qmCent: number; art: BasisArt } {
  return s.mittelCent !== null ? { qmCent: s.mittelCent, art: "mittelwert" } : { qmCent: s.bisCent, art: "oberwert" };
}

export const BASIS_TEXT: Record<BasisArt, string> = {
  mittelwert: "Mittelwert der Spanne",
  oberwert: "Oberwert der Spanne (ohne Mittelwert; die tatsächliche Vergleichsmiete kann niedriger liegen)",
};

/** Miete je m² in Cent; null ohne Fläche. */
export function mieteJeQmCent(mieteMonatCent: number, flaecheHundertstelQm: number | null): number | null {
  if (flaecheHundertstelQm === null || flaecheHundertstelQm <= 0) return null;
  return rundeDiv(mieteMonatCent * 100, flaecheHundertstelQm);
}

/** Betrag je m² × Fläche, auf den Cent. */
export function monatsbetrag(qmCent: number, flaecheHundertstelQm: number): number {
  return anteil(qmCent, flaecheHundertstelQm, 100);
}

export function einordnung(qmCent: number, s: Spanne): Einordnung {
  if (qmCent < s.vonCent) return "unter";
  if (qmCent > s.bisCent) return "ueber";
  return "in";
}

export const EINORDNUNG_TEXT: Record<Einordnung, string> = {
  unter: "unter der Spanne",
  in: "in der Spanne",
  ueber: "über der Spanne",
};

export interface BremseAngaben {
  /** Mietpreisbremse gilt laut Landesverordnung (Schalter am Objekt). */
  gebiet: boolean;
  /** Erstbezug nach dem 1.10.2014 (§ 556f Satz 1 BGB) */
  erstbezugNach2014: boolean;
  /** erste Vermietung nach umfassender Modernisierung (§ 556f Satz 2 BGB) */
  umfassendModernisiert: boolean;
  /** Miete des Vormieters im Monat (§ 556e Abs. 1 BGB); null = unbekannt */
  vormieteMonatCent: number | null;
}

export type Bremse =
  | { gilt: false; grund: "kein-gebiet" | "erstbezug" | "modernisierung" }
  | {
      gilt: true;
      /** Vergleichsmiete im Monat (Basis) + 10 % */
      grenzeCent: number;
      /** zulässige Miete: höhere aus Grenze und Vormiete */
      zulaessigCent: number;
      vormieteMassgeblich: boolean;
    };

export const BREMSE_GRUND_TEXT: Record<"kein-gebiet" | "erstbezug" | "modernisierung", string> = {
  "kein-gebiet": "Die Mietpreisbremse ist für dieses Objekt nicht eingetragen.",
  erstbezug: "Die Mietpreisbremse gilt nicht: Erstbezug nach dem 1.10.2014 (§ 556f Satz 1 BGB).",
  modernisierung: "Die Mietpreisbremse gilt nicht: erste Vermietung nach umfassender Modernisierung (§ 556f Satz 2 BGB).",
};

/** Zulässige Miete bei Neuvermietung (§§ 556d–556f BGB) aus der Vergleichsmiete im Monat. */
export function mietpreisbremse(vergleichMonatCent: number, a: BremseAngaben): Bremse {
  if (!a.gebiet) return { gilt: false, grund: "kein-gebiet" };
  if (a.erstbezugNach2014) return { gilt: false, grund: "erstbezug" };
  if (a.umfassendModernisiert) return { gilt: false, grund: "modernisierung" };
  const grenzeCent = anteil(vergleichMonatCent, 110, 100);
  const vormiete = a.vormieteMonatCent ?? 0;
  const vormieteMassgeblich = vormiete > grenzeCent;
  return { gilt: true, grenzeCent, zulaessigCent: vormieteMassgeblich ? vormiete : grenzeCent, vormieteMassgeblich };
}

export interface Kappung {
  /** 2000 = 20 %, 1500 = 15 % (Basispunkte) */
  grenzeBp: number;
  aktuellCent: number;
  vergleichMonatCent: number;
  /** Miete nach Runde 1, 2 … (höchstens bis die Vergleichsmiete erreicht ist, höchstens `MAX_RUNDEN`) */
  runden: number[];
  /** höchstmögliche Miete auf Dauer (Vergleichsmiete, nie unter der aktuellen) */
  hoechstCent: number;
}

/** Mögliche Mieterhöhungen im laufenden Mietverhältnis (§ 558 BGB) in Runden. */
export function kappung(aktuellCent: number, vergleichMonatCent: number, abgesenkt: boolean): Kappung {
  const grenzeBp = abgesenkt ? 1500 : 2000;
  const hoechstCent = Math.max(aktuellCent, vergleichMonatCent);
  const runden: number[] = [];
  let miete = aktuellCent;
  while (runden.length < MAX_RUNDEN && miete < hoechstCent) {
    const gekappt = miete + anteil(miete, grenzeBp, 10_000);
    const neu = Math.min(gekappt, hoechstCent);
    if (neu <= miete) break; // aktuelle Miete 0: keine Erhöhung in Prozent möglich
    runden.push(neu);
    miete = neu;
  }
  return { grenzeBp, aktuellCent, vergleichMonatCent, runden, hoechstCent };
}

export type Erreichbar =
  | { art: "sofort" }
  | { art: "runde"; runde: number }
  | { art: "nicht"; grund: "vergleichsmiete" | "runden" };

/** Wann die nötige Miete mit Erhöhungen erreichbar wäre. */
export function erreichbarkeit(noetigCent: number, k: Kappung): Erreichbar {
  if (k.aktuellCent >= noetigCent) return { art: "sofort" };
  const i = k.runden.findIndex((m) => m >= noetigCent);
  if (i >= 0) return { art: "runde", runde: i + 1 };
  return { art: "nicht", grund: k.hoechstCent < noetigCent ? "vergleichsmiete" : "runden" };
}
