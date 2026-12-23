// Schon gebucht? (Paket „konto2“, Entscheidung des Eigentümers vom 23.12.2026). Reine Funktion, Geld in Cent, Datum um
// 00:00 UTC. Sofort gebucht wird nur noch, wenn es am selben Ort für denselben Zeitraum keine Buchung derselben Art gibt
// und kein Jahresbetrag erfasst ist; sonst kommt der Umsatz mit „verknüpfen“ in die Prüfliste.
//
// Eingabe: Buchungen am selben fachlichen Ort (Einheit bzw. Objekt; bei Miete und Nebenkosten dasselbe
// Mietverhältnis bzw. die Einheit ohne Mietverhältnis; beim Darlehen der Ort des Darlehens; außer bei der Miete zählen
// Buchungen am Wohnobjekt ohne Einheit für jede Einheit des Objekts mit), derselben Richtung, im
// Kalenderjahr des Umsatzes, der Kategorien des Vorschlags und noch mit keinem Kontoumsatz verknüpft. Die Teile
// nennen je Kategorie den Betrag des Umsatzes (Darlehen: Zins und Tilgung; sonst ein Teil mit dem ganzen Betrag).
//
// Regeln (in dieser Rangfolge für den Befund; die Begründung nennt alle zutreffenden):
// 1. Doppelzahlung (nur Miete): Liefe die Zahlung nach dem Mietkonto zuerst auf einen Monat nach dem Monat des
//    Umsatzes – bei Zahlung in den letzten fünf Tagen des Monats nach dem Folgemonat –, sind alle Monate bis dahin
//    bezahlt. Beispiel: Zahlung am 20.11., Mietkonto bezahlt bis Dezember → liefe auf Januar → „Doppelzahlung?“.
// 2. Selber Monat: Je Teil gibt es eine Buchung dieser Kategorie im Kalendermonat des Umsatzes (oder ±3 Tage mit
//    gleichem Betrag, auch über den Monatswechsel). Beispiel: Hausgeld 310,00 € am 15.11., von Hand gebucht am 01.11. →
//    „möglicherweise schon gebucht“.
// 3. Jahresbetrag: Je Teil gibt es im Jahr eine Buchung dieser Kategorie, deren Betrag mindestens das Dreifache des
//    Teils ist oder deren Beschreibung „Jahr…“ bzw. „jährlich“ nennt (nur zusätzlich zur Betragsregel). Beispiel: Zins
//    201,40 € einer Rate, im Jahr schon „Zinsen laut Jahreskontoauszug“ 2.468,12 € → „Jahresbetrag erfasst“.
//    Paket „konto3“: Für eine Zeile einer Grundsteuer-Aufteilung an einer Einheit mit erfasster Jahres-Grundsteuer
//    (`Teil.jahresCent`) ist die Zeile oft nur ein Bruchteil einer Rate; verglichen wird dann mit einem Viertel des
//    Jahresbetrags: Befund erst ab dem Dreifachen dieser Viertelrate (4 × Buchung ≥ 3 × Jahresbetrag, also ≥ 75 %),
//    mit „Jahr…“/„jährlich“ in der Beschreibung ab mehr als der Viertelrate. Beispiel: Jahresbetrag 186,40 €
//    (Viertelrate 46,60 €), Zeile 15,22 €: eine Quartalsrate von Hand 46,60 € → kein Befund; die Jahresbuchung
//    186,40 € → „Jahresbetrag erfasst“. Paket „sperre“: Dasselbe gilt für einen nicht aufgeteilten Grundsteuer-Umsatz
//    an einer Einheit mit erfasster Jahres-Grundsteuer des Umsatzjahres (`pruefeSchonGebucht`). Beispiel: Jahresbetrag
//    186,40 €, von Hand gebuchte Quartalsrate 46,60 €, Umsatz 15,22 € (Teilbetrag) → kein Befund (nach der Betragsregel
//    allein wäre 46,60 € ≥ 3 × 15,22 € ein „Jahresbetrag“); die Jahresbuchung 186,40 € → Befund. Ohne erfassten
//    Jahresbetrag und für alle anderen Kategorien gilt die Regel wie oben.
// Verknüpfungs-Kandidaten, die erste passende Gruppe: (a) gleicher Betrag in ±3 Tagen (eine Buchung oder alle eines
// Tages zusammen), (b) gleicher Betrag im Monat (eine Buchung oder alle des Monats zusammen), (c) der Jahresbetrag,
// (d) die Buchungen des Monats.

import { TAG_MS } from "@/lib/datum";

export type Befund = "doppelzahlung" | "monat" | "jahresbetrag";

export interface VorhBuchung {
  id: string;
  datum: Date;
  betragCent: number;
  kategorie: string;
  beschreibung: string | null;
}

export interface Teil {
  kategorie: string;
  betragCent: number;
  /** Grundsteuer an einer Einheit (Aufteilungs-Zeile „konto3“ bzw. einzelner Umsatz „sperre“): erfasste Jahres-Grundsteuer (Regel 3) */
  jahresCent?: number;
}

/** Regel 3: ist die Buchung ein erfasster Jahresbetrag zu diesem Teil? */
export function istJahresbetrag(b: Pick<VorhBuchung, "betragCent" | "beschreibung">, t: Teil): boolean {
  const text = b.beschreibung !== null && JAHRESTEXT.test(b.beschreibung);
  if (t.jahresCent !== undefined && t.jahresCent > 0) return 4 * b.betragCent >= 3 * t.jahresCent || (text && 4 * b.betragCent > t.jahresCent);
  return b.betragCent >= 3 * t.betragCent || (text && b.betragCent > t.betragCent);
}

export interface VorhErgebnis {
  befund: Befund | null;
  /** Kandidaten zum Verknüpfen (leer = keine) */
  kandidaten: string[];
  /** Regel 2: erste Buchung des Monats (für die Begründung) */
  monat: VorhBuchung | null;
  /** Regel 3: der erfasste Jahresbetrag */
  jahresbetrag: VorhBuchung | null;
  /** Regel 1: erster bedienter Monat „JJJJ-MM“ und Grenzmonat */
  doppelzahlung: { ersterMonat: string; grenzMonat: string } | null;
}

const monatKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const JAHRESTEXT = /\bjahr|jährlich|jaehrlich/i;

/** Regel 1: Grenzmonat einer Mietzahlung (Monat des Umsatzes, in den letzten fünf Tagen der Folgemonat). */
export function grenzMonat(datum: Date): string {
  const j = datum.getUTCFullYear();
  const m = datum.getUTCMonth();
  const letzter = new Date(Date.UTC(j, m + 1, 0)).getUTCDate();
  return datum.getUTCDate() > letzter - 5 ? monatKey(new Date(Date.UTC(j, m + 1, 1))) : monatKey(datum);
}

function gruppeMitSumme(liste: readonly VorhBuchung[], betrag: number, schluessel: (b: VorhBuchung) => string): string[] {
  const einzeln = liste.find((b) => b.betragCent === betrag);
  if (einzeln) return [einzeln.id];
  const je = new Map<string, VorhBuchung[]>();
  for (const b of liste) je.set(schluessel(b), [...(je.get(schluessel(b)) ?? []), b]);
  for (const g of je.values()) if (g.length > 1 && g.reduce((s, b) => s + b.betragCent, 0) === betrag) return g.map((b) => b.id);
  return [];
}

export function pruefeVorhanden(u: { datum: Date; betragCent: number }, teile: readonly Teil[], buchungen: readonly VorhBuchung[], miete?: { ersterMonat: string | null }): VorhErgebnis {
  const betrag = Math.abs(u.betragCent);
  const kategorien = new Set(teile.map((t) => t.kategorie));
  const eigene = buchungen.filter((b) => kategorien.has(b.kategorie)).sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id));
  const nah = eigene.filter((b) => Math.abs(b.datum.getTime() - u.datum.getTime()) <= 3 * TAG_MS);
  const imMonat = eigene.filter((b) => monatKey(b.datum) === monatKey(u.datum));

  // Regel 1
  let doppelzahlung: VorhErgebnis["doppelzahlung"] = null;
  if (miete?.ersterMonat && /^\d{4}-\d{2}$/.test(miete.ersterMonat) && miete.ersterMonat > grenzMonat(u.datum)) {
    doppelzahlung = { ersterMonat: miete.ersterMonat, grenzMonat: grenzMonat(u.datum) };
  }
  // Regel 2
  const nahGleich = gruppeMitSumme(nah, betrag, (b) => String(b.datum.getTime()));
  const monat = teile.some((t) => imMonat.some((b) => b.kategorie === t.kategorie)) || nahGleich.length > 0 ? (imMonat[0] ?? nah[0] ?? null) : null;
  // Regel 3
  let jahresbetrag: VorhBuchung | null = null;
  for (const t of teile) {
    if (t.betragCent <= 0) continue;
    const j = eigene.find((b) => b.kategorie === t.kategorie && istJahresbetrag(b, t));
    if (j) {
      jahresbetrag = j;
      break;
    }
  }

  let kandidaten = nahGleich;
  if (kandidaten.length === 0) kandidaten = gruppeMitSumme(imMonat, betrag, () => "monat");
  if (kandidaten.length === 0 && jahresbetrag) kandidaten = [jahresbetrag.id];
  if (kandidaten.length === 0) kandidaten = imMonat.map((b) => b.id);

  const befund: Befund | null = doppelzahlung ? "doppelzahlung" : monat ? "monat" : jahresbetrag ? "jahresbetrag" : null;
  return { befund, kandidaten, monat, jahresbetrag, doppelzahlung };
}
