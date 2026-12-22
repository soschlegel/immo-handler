// Teilen von Beträgen nach Gewichten ohne Rundungsverlust (Paket „nebenkosten“). Reine Funktionen in Cent.
//
// Regeln:
// 1. Die Summe der Teile ist immer genau der Betrag: Es gilt die Regel 4 von `src/lib/eigentum.ts` (`teileCent`):
//    jeder Teil abgerundet, die Restcent einzeln an die größten Nachkommareste, bei Gleichstand in der Reihenfolge.
// 2. Gewichte sind ganze Zahlen ≥ 0 (Tage, Gradtag-Einheiten, Tausendstel m³, Hundertstel m²). Sie werden vorher
//    durch ihren größten gemeinsamen Teiler gekürzt; passt Betrag × Gewicht dann noch nicht sicher in eine
//    Gleitkommazahl (über 2^53), wird dieselbe Regel mit BigInt gerechnet.
// 3. Ein einzelner Anteil (Betrag × Zähler / Nenner) wird kaufmännisch gerundet (halbe Cent vom Nullpunkt weg).
//
// Beispiel: 100,00 € nach 90 und 275 Tagen → 24,66 € und 75,34 € (Summe 100,00 €); ein Anteil 90/365 allein
// → 24,66 €.

import { teileCent } from "@/lib/eigentum";

// BigInt ohne Literal-Schreibweise (Ziel der Typprüfung unter ES2020).
const NULL = BigInt(0);
const EINS = BigInt(1);
const ZWEI = BigInt(2);

function ggt(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

function teileBig(betragCent: number, gewichte: readonly number[]): number[] {
  const summe = gewichte.reduce((s, g) => s + BigInt(g), NULL);
  const vorzeichen = betragCent < 0 ? -1 : 1;
  const betrag = BigInt(Math.abs(betragCent));
  const teile = gewichte.map((g, i) => {
    const p = betrag * BigInt(g);
    return { i, cent: p / summe, rest: p % summe };
  });
  let offen = betrag - teile.reduce((s, t) => s + t.cent, NULL);
  const reihenfolge = [...teile].sort((a, b) => (b.rest > a.rest ? 1 : b.rest < a.rest ? -1 : a.i - b.i));
  for (const t of reihenfolge) {
    if (offen <= NULL) break;
    t.cent += EINS;
    offen -= EINS;
  }
  return teile.map((t) => vorzeichen * Number(t.cent));
}

/** Teilt `betragCent` nach ganzzahligen Gewichten (Regeln 1 und 2). Alle Gewichte 0 → alle Teile 0. */
export function teileNachGewichten(betragCent: number, gewichte: readonly number[]): number[] {
  if (gewichte.some((g) => !Number.isInteger(g) || g < 0)) throw new RangeError("Gewichte müssen ganze Zahlen ≥ 0 sein.");
  if (gewichte.length === 0) return [];
  const teiler = gewichte.reduce((t, g) => ggt(t, g), 0);
  if (teiler === 0) return gewichte.map(() => 0);
  const gekuerzt = gewichte.map((g) => g / teiler);
  const summe = gekuerzt.reduce((s, g) => s + g, 0);
  if (Math.abs(betragCent) * summe < Number.MAX_SAFE_INTEGER) {
    return teileCent(
      betragCent,
      gekuerzt.map((g, i) => ({ eigentuemerId: String(i), basispunkte: g })),
    );
  }
  return teileBig(betragCent, gekuerzt);
}

/** Betrag × Zähler / Nenner, kaufmännisch gerundet (Regel 3); mit BigInt, damit nichts überläuft. */
export function anteilCent(betragCent: number, zaehler: number, nenner: number): number {
  if (nenner <= 0) throw new RangeError("Nenner muss größer 0 sein.");
  const p = BigInt(betragCent) * BigInt(zaehler);
  const n = BigInt(nenner);
  const negativ = p < NULL;
  const abs = negativ ? -p : p;
  let q = abs / n;
  if ((abs % n) * ZWEI >= n) q += EINS;
  return Number(negativ ? -q : q);
}
