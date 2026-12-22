// Fälligkeit der Monatsmiete (Paket „mietkonto“): dritter Werktag des Monats. Reine Funktionen auf Kalendertagen
// (Datumswerte um 00:00 UTC, nur getUTC…).
//
// Regeln:
// - Fällig ist die Miete spätestens bis zum dritten Werktag des Monats (§ 556b Abs. 1 BGB).
// - Für die Zahlungsfrist zählt der Samstag nicht als Werktag (BGH, Urteile vom 13.07.2010, VIII ZR 129/09 und
//   VIII ZR 291/09; nachgelesen vom Hauptagenten am 22.12.2026). Werktage sind hier also Montag bis Freitag.
// - Gesetzliche Feiertage zählen nicht als Werktag. Berücksichtigt werden nur die bundeseinheitlichen: Neujahr,
//   Karfreitag, Ostermontag, 1. Mai, Christi Himmelfahrt, Pfingstmontag, 3. Oktober, 1. und 2. Weihnachtstag.
//   Feiertage nur einzelner Länder (z. B. Heilige Drei Könige, Fronleichnam, Reformationstag) bleiben
//   unberücksichtigt; dort kann die Fälligkeit in Wahrheit einen Werktag später liegen.
// - Ostersonntag nach der Gaußschen Osterformel in der Fassung von Lichtenberg (gregorianischer Kalender).

import { TAG_MS } from "@/lib/datum";

const tag = (jahr: number, monat0: number, t: number) => new Date(Date.UTC(jahr, monat0, t));

/** Ostersonntag des Jahres (00:00 UTC). */
export function ostersonntag(jahr: number): Date {
  const k = Math.floor(jahr / 100);
  const m = 15 + Math.floor((3 * k + 3) / 4) - Math.floor((8 * k + 13) / 25);
  const s = 2 - Math.floor((3 * k + 3) / 4);
  const a = jahr % 19;
  const d = (19 * a + m) % 30;
  const r = Math.floor((d + Math.floor(a / 11)) / 29);
  const og = 21 + d - r;
  const sz = 7 - ((jahr + Math.floor(jahr / 4) + s) % 7);
  const oe = 7 - ((og - sz) % 7);
  // Tag im März (32 = 1. April …)
  return tag(jahr, 2, og + oe);
}

const plus = (d: Date, n: number) => new Date(d.getTime() + n * TAG_MS);

/** Bundeseinheitliche gesetzliche Feiertage des Jahres, aufsteigend. */
export function bundesweiteFeiertage(jahr: number): Date[] {
  const ostern = ostersonntag(jahr);
  return [
    tag(jahr, 0, 1), // Neujahr
    plus(ostern, -2), // Karfreitag
    plus(ostern, 1), // Ostermontag
    tag(jahr, 4, 1), // Tag der Arbeit
    plus(ostern, 39), // Christi Himmelfahrt
    plus(ostern, 50), // Pfingstmontag
    tag(jahr, 9, 3), // Tag der Deutschen Einheit
    tag(jahr, 11, 25), // 1. Weihnachtstag
    tag(jahr, 11, 26), // 2. Weihnachtstag
  ].sort((a, b) => a.getTime() - b.getTime());
}

const feiertagsCache = new Map<number, Set<number>>();

export function istBundesFeiertag(d: Date): boolean {
  const jahr = d.getUTCFullYear();
  let menge = feiertagsCache.get(jahr);
  if (!menge) {
    menge = new Set(bundesweiteFeiertage(jahr).map((f) => f.getTime()));
    feiertagsCache.set(jahr, menge);
  }
  return menge.has(d.getTime());
}

/** Werktag für die Zahlungsfrist: Montag bis Freitag und kein bundeseinheitlicher Feiertag. */
export function istZahlungsWerktag(d: Date): boolean {
  const wt = d.getUTCDay();
  return wt !== 0 && wt !== 6 && !istBundesFeiertag(d);
}

/** Dritter Werktag (Zahlungsfrist) des Monats; `monat0` 0 = Januar. */
export function dritterWerktag(jahr: number, monat0: number): Date {
  let gezaehlt = 0;
  for (let t = 1; t <= 31; t++) {
    const d = tag(jahr, monat0, t);
    if (istZahlungsWerktag(d) && ++gezaehlt === 3) return d;
  }
  // Kann nicht vorkommen (jeder Monat hat mindestens drei Werktage); zur Sicherheit der 3. des Monats.
  return tag(jahr, monat0, 3);
}
