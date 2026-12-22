// Rechenbausteine des Kaufrechners: ganzzahlige Division mit Rundung, Anteile in Basispunkten, Kalendermonate.
//
// Regeln:
// - Geld nur in ganzen Cent, Sätze in Basispunkten (1 % = 100 bp). Keine Gleitkomma-Summen über Geld.
// - Jede Multiplikation mit einem Satz wird sofort mit `rundeDiv` auf ganze Cent gerundet (`anteil`).
// - Rundung kaufmännisch: halbe Cent vom Nullpunkt weg (1,5 → 2; −1,5 → −2), symmetrisch für negative Werte.
// - Produkte bleiben bei gültigen Eingaben unter 2^53; falls nicht (z. B. Rate × Betrag beim Skalieren), rechnet
//   `anteil` exakt mit BigInt.
// - Monate als „JJJJ-MM“; Monat 1 einer Finanzierung ist der Monat nach dem Beginn.

import type { Eingaben } from "./eingaben";

/** Obergrenze der Monatsrechnung je Darlehen (100 Jahre). */
export const MAX_MONATE = 1200;

/** Ganzzahlige Division a / b, kaufmännisch gerundet (halbe vom Nullpunkt weg). a, b ganze Zahlen, b ≠ 0. */
export function rundeDiv(a: number, b: number): number {
  if (b === 0) throw new RangeError("Division durch 0");
  const negativ = a < 0 !== b < 0;
  const zaehler = Math.abs(a);
  const nenner = Math.abs(b);
  // % ist für ganze Zahlen exakt; (zaehler − rest) ist ein Vielfaches des Nenners, die Division also auch.
  const rest = zaehler % nenner;
  let quotient = (zaehler - rest) / nenner;
  if (rest * 2 >= nenner) quotient += 1;
  if (quotient === 0) return 0;
  return negativ ? -quotient : quotient;
}

/** betrag × faktor / nenner, kaufmännisch gerundet; exakt auch, wenn das Produkt 2^53 überschreitet. */
export function anteil(betrag: number, faktor: number, nenner: number): number {
  const produkt = betrag * faktor;
  if (Number.isSafeInteger(produkt)) return rundeDiv(produkt, nenner);
  const null_ = BigInt(0);
  let zaehler = BigInt(betrag) * BigInt(faktor);
  let teiler = BigInt(nenner);
  const negativ = zaehler < null_ !== teiler < null_;
  if (zaehler < null_) zaehler = -zaehler;
  if (teiler < null_) teiler = -teiler;
  let quotient = zaehler / teiler;
  if ((zaehler % teiler) * BigInt(2) >= teiler) quotient += BigInt(1);
  const ergebnis = Number(quotient);
  return negativ && ergebnis !== 0 ? -ergebnis : ergebnis;
}

/** Basispunkte eines Betrags: betrag × bp / 10 000 auf den Cent. */
export function bpVon(betrag: number, satzBp: number): number {
  return anteil(betrag, satzBp, 10_000);
}

/** Verhältnis a / b in Basispunkten (null bei b ≤ 0). */
export function verhaeltnisBp(a: number, b: number): number | null {
  if (b <= 0) return null;
  return anteil(a, 10_000, b);
}

function formatMonat(jahr: number, monat: number): string {
  return `${String(jahr).padStart(4, "0")}-${String(monat).padStart(2, "0")}`;
}

/** „JJJJ-MM“ plus n Monate (n auch negativ). */
export function monatPlus(jjjjmm: string, n: number): string {
  const jahr = Number(jjjjmm.slice(0, 4));
  const monat = Number(jjjjmm.slice(5, 7));
  const index = jahr * 12 + (monat - 1) + n;
  const neuJahr = Math.floor(index / 12);
  return formatMonat(neuJahr, index - neuJahr * 12 + 1);
}

/**
 * Beginn der Finanzierung: Eingabe oder Monat des Stichtags (erste Rate im Folgemonat). Der Stichtag ist ein
 * Kalendertag als Date um 00:00 UTC (`heute()`); gelesen wird er in UTC, unabhängig von der Zeitzone des Prozesses.
 */
export function beginnAus(eingaben: Eingaben, stichtag: Date): string {
  return eingaben.finanzierung.beginn ?? formatMonat(stichtag.getUTCFullYear(), stichtag.getUTCMonth() + 1);
}

/** Cent → „1.234,56 €“ für Hinweise (deutsch, ohne Intl, damit Server und Browser gleich formatieren). */
export function euro(cent: number): string {
  const betrag = Math.abs(cent);
  const ganz = String(Math.floor(betrag / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${cent < 0 ? "−" : ""}${ganz},${String(betrag % 100).padStart(2, "0")} €`;
}

/** bp → „3,5 %“ für Hinweise. */
export function prozent(satzBp: number): string {
  const text = (satzBp / 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${text.replace(".", ",")} %`;
}
