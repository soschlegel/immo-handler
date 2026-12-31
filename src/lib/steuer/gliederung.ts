// Gliederung eines Bereichs (Einheit, Objekt, gesamt) in Anlehnung an die Anlage V (Paket „steuer“). Reine Funktion
// über den gezählten Buchungen, der gezählten Grundsteuer und den zusätzlichen Zeilen (AfA, Rücklage, verteilte Teile).
//
// Regeln:
// 1. Jede gezählte Buchung ist ein Posten ihrer Rubrik (`rubrikVon`), mit Vorzeichen nach `vorzeichenInRubrik`.
// 2. Die erfasste (nicht gebuchte) Grundsteuer ist ein Posten der umlagefähigen laufenden Kosten.
// 3. Zusätzliche Zeilen stehen mit ihrem Betrag in ihrer Rubrik (die Zuführung zur Rücklage negativ).
// 4. Summe je Rubrik = Summe ihrer Posten; Summe Einnahmen bzw. Werbungskosten = Summe der Rubriken der Seite;
//    Überschuss = Einnahmen − Werbungskosten. Alle Rubriken erscheinen, auch ohne Posten (Betrag 0).
//    Beispiel: Miete 9.600,00 €, Umlagen 1.440,00 €; AfA 4.500,00 €, Hausgeld 3.720,00 € abzüglich Zuführung 780,00 €
//    → Einnahmen 11.040,00 €, Werbungskosten 7.440,00 €, Überschuss 3.600,00 €.

import { KATEGORIE_BEZEICHNUNG, type BuchungsArt, type BuchungsKategorie } from "@/lib/finanzen";
import { RUBRIKEN, RUBRIK_SEITE, RUBRIK_TEXT, rubrikVon, vorzeichenInRubrik, type Rubrik, type Seite } from "./rubriken";
import type { ZusatzZeile } from "./zusatz";

export interface GliederungPosten {
  schluessel: string;
  text: string;
  /** Betrag mit Vorzeichen in der Rubrik */
  cent: number;
  soGerechnet: string | null;
  datum: Date | null;
  buchungId: string | null;
  beleg: { id: string; titel: string } | null;
  /** Verweis auf die Herkunft einer zusätzlichen Zeile */
  verweis: ZusatzZeile["verweis"];
  vorlaeufig: boolean;
}

export interface RubrikBlock {
  rubrik: Rubrik;
  text: string;
  seite: Seite;
  cent: number;
  posten: GliederungPosten[];
}

export interface Gliederung {
  rubriken: RubrikBlock[];
  einnahmenCent: number;
  werbungskostenCent: number;
  ueberschussCent: number;
}

/** Reihenfolge der Anzeige: nach Datum, am selben Tag nach Betrag; gerechnete Zeilen (ohne Datum) danach in ihrer Reihenfolge. */
export function vergleicheNachDatum(a: GliederungPosten, b: GliederungPosten): number {
  return a.datum && b.datum ? a.datum.getTime() - b.datum.getTime() || a.cent - b.cent : Number(!a.datum) - Number(!b.datum);
}

export function nachDatum(posten: readonly GliederungPosten[]): GliederungPosten[] {
  return [...posten].sort(vergleicheNachDatum);
}

export interface GliederungBuchung {
  id: string;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  betragCent: number;
  datum: Date;
  beschreibung: string | null;
  beleg: { id: string; titel: string } | null;
  soGerechnet?: string | null;
}

export function gliedere(buchungen: readonly GliederungBuchung[], grundsteuerCent: number, zusatz: readonly ZusatzZeile[]): Gliederung {
  const je = new Map<Rubrik, GliederungPosten[]>(RUBRIKEN.map((r) => [r, []]));
  for (const b of buchungen) {
    const rubrik = rubrikVon(b.kategorie, b.art);
    je.get(rubrik)!.push({
      schluessel: `buchung:${b.id}`,
      text: b.beschreibung ?? KATEGORIE_BEZEICHNUNG[b.kategorie],
      cent: vorzeichenInRubrik(rubrik, b.art) * b.betragCent,
      soGerechnet: b.soGerechnet ?? null,
      datum: b.datum,
      buchungId: b.id,
      beleg: b.beleg,
      verweis: null,
      vorlaeufig: false,
    });
  }
  if (grundsteuerCent !== 0) {
    je.get("LAUFENDE_KOSTEN")!.push({
      schluessel: "grundsteuer",
      text: "Grundsteuer (erfasst, nicht gebucht)",
      cent: grundsteuerCent,
      soGerechnet: null,
      datum: null,
      buchungId: null,
      beleg: null,
      verweis: null,
      vorlaeufig: false,
    });
  }
  for (const z of zusatz) {
    je.get(z.rubrik)!.push({
      schluessel: z.id,
      text: z.text,
      cent: z.cent,
      soGerechnet: z.soGerechnet,
      datum: null,
      buchungId: z.verweis?.art === "buchung" ? z.verweis.id : null,
      beleg: z.beleg,
      verweis: z.verweis,
      vorlaeufig: z.vorlaeufig,
    });
  }
  const rubriken = RUBRIKEN.map((r) => {
    const posten = je.get(r)!;
    return { rubrik: r, text: RUBRIK_TEXT[r], seite: RUBRIK_SEITE[r], cent: posten.reduce((s, p) => s + p.cent, 0), posten };
  });
  const seite = (s: Seite) => rubriken.filter((r) => r.seite === s).reduce((x, r) => x + r.cent, 0);
  const einnahmenCent = seite("einnahmen");
  const werbungskostenCent = seite("werbungskosten");
  return { rubriken, einnahmenCent, werbungskostenCent, ueberschussCent: einnahmenCent - werbungskostenCent };
}
