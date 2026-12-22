// Mietzahlung Monat für Monat teilen (Paket „mietkonto“, Entscheidung des Eigentümers vom 22.12.2026). Reine
// Funktionen, Geld in Cent, Kalendertage um 00:00 UTC.
//
// Regeln:
// - Eine Zahlung wird der Reihe nach auf die Monate verteilt, beginnend beim ältesten offenen Monat des Kontos
//   (auch ein offener Übertrag aus der Zeit vor „Konto geführt ab“, er zählt als Miete): je Monat erst die noch
//   offene Kaltmiete, dann die noch offene Vorauszahlung, dann der nächste Monat. Teilzahlung: erst Miete, dann
//   Vorauszahlung des ältesten Monats.
// - Eine offene Nachzahlung aus einer Nebenkostenabrechnung bedient eine Mietzahlung nicht (dafür eine Buchung der
//   Kategorie Nebenkostenabrechnung).
// - Ist alles bis zum laufenden Monat bezahlt, geht es mit den kommenden Monaten weiter – mit den Beträgen der dann
//   gültigen Stufe bzw. Monats-Anpassung, Teilmonate (Auszug) taggenau –, höchstens 12 Monate und nie über das
//   Mietende hinaus. Ein schon vorhandenes Guthaben deckt die kommenden Monate zuerst.
// - Was danach übrig bleibt, zählt als Miete (Guthaben im Konto).
// - Gebucht werden höchstens zwei Buchungen je Zahlung: Summe Miete und Summe Vorauszahlung.
// Beispiel: Stufe 640 € + 130 €, nur der laufende Monat offen, Zahlung 1.540 € → laufender und nächster Monat je
// 640 € + 130 € → 1.280 € Miete, 260 € Vorauszahlung. Zahlung 500 € → 500 € Miete. Zahlung 700 € → 640 € + 60 €.

import { monatSchluessel, monatsSoll, type Stufe, type Laufzeit } from "./stufen";
import type { Anpassung } from "./forderungen";
import type { Kontostand } from "./verrechnung";

export interface MonatsTeil {
  /** „JJJJ-MM“ oder „anfang“ */
  schluessel: string;
  kaltCent: number;
  nkCent: number;
}

export interface MonatsAufteilung {
  mieteCent: number;
  vorauszahlungCent: number;
  /** je bedientem Monat (nur zur Anzeige) */
  monate: MonatsTeil[];
  /** Überschuss nach allen offenen und 12 kommenden Monaten (in `mieteCent` enthalten) */
  ueberschussCent: number;
}

export const KUENFTIGE_MONATE = 12;

/** Teilt den Betrag auf offene und kommende Monate (siehe Dateikopf). `vorabGuthabenCent` deckt kommende Monate zuerst. */
export function teileMonatlich(betragCent: number, offene: readonly MonatsTeil[], kuenftige: readonly MonatsTeil[], vorabGuthabenCent = 0): MonatsAufteilung {
  let rest = betragCent;
  let guthaben = Math.max(0, vorabGuthabenCent);
  const monate: MonatsTeil[] = [];
  const nimm = (m: MonatsTeil) => {
    const kalt = Math.min(rest, m.kaltCent);
    rest -= kalt;
    const nk = Math.min(rest, m.nkCent);
    rest -= nk;
    if (kalt + nk > 0) monate.push({ schluessel: m.schluessel, kaltCent: kalt, nkCent: nk });
  };
  for (const m of offene) {
    if (rest <= 0) break;
    nimm(m);
  }
  for (const m of kuenftige.slice(0, KUENFTIGE_MONATE)) {
    if (rest <= 0) break;
    const gk = Math.min(guthaben, m.kaltCent);
    guthaben -= gk;
    const gn = Math.min(guthaben, m.nkCent);
    guthaben -= gn;
    nimm({ schluessel: m.schluessel, kaltCent: m.kaltCent - gk, nkCent: m.nkCent - gn });
  }
  const vorauszahlungCent = monate.reduce((s, m) => s + m.nkCent, 0);
  return { mieteCent: betragCent - vorauszahlungCent, vorauszahlungCent, monate, ueberschussCent: rest };
}

/** Offene Monate (und Übertrag) aus dem Kontostand: bezahlt wird je Monat erst die Kaltmiete, dann die Vorauszahlung. */
export function offeneMonate(konto: Pick<Kontostand, "posten">): MonatsTeil[] {
  return konto.posten
    .filter((p) => !p.erledigt && p.art !== "ABRECHNUNG" && p.offenCent > 0)
    .map((p) => {
      if (p.art === "ANFANG") return { schluessel: p.schluessel, kaltCent: p.offenCent, nkCent: 0 };
      const kaltGezahlt = Math.min(p.gezahltCent, p.kaltmieteCent);
      return { schluessel: p.schluessel, kaltCent: p.kaltmieteCent - kaltGezahlt, nkCent: p.nebenkostenCent - (p.gezahltCent - kaltGezahlt) };
    });
}

/** Kommende Monate nach dem Monat des Stichtags (höchstens 12, nie über das Mietende), mit Stufen und Anpassungen. */
export function kommendeMonate(laufzeit: Laufzeit, stufen: readonly Stufe[], anpassungen: readonly Anpassung[], stichtag: Date): MonatsTeil[] {
  const anp = new Map(anpassungen.map((a) => [monatSchluessel(a.monat.getUTCFullYear(), a.monat.getUTCMonth()), a]));
  // frühestens ab dem Monat des Mietbeginns (ein künftiges Mietverhältnis)
  const start = Math.max(Date.UTC(stichtag.getUTCFullYear(), stichtag.getUTCMonth() + 1, 1), Date.UTC(laufzeit.beginn.getUTCFullYear(), laufzeit.beginn.getUTCMonth(), 1));
  const ergebnis: MonatsTeil[] = [];
  const d = new Date(start);
  for (let i = 0; i < KUENFTIGE_MONATE; i++) {
    const jahr = d.getUTCFullYear();
    const monat0 = d.getUTCMonth() + i;
    const j = jahr + Math.floor(monat0 / 12);
    const m = monat0 % 12;
    const soll = monatsSoll(laufzeit, stufen, j, m);
    if (!soll) break;
    const schluessel = monatSchluessel(j, m);
    const a = anp.get(schluessel);
    ergebnis.push({ schluessel, kaltCent: a ? a.kaltmieteCent : soll.kaltmieteCent, nkCent: a ? a.nebenkostenVorauszahlungCent : soll.nebenkostenCent });
  }
  return ergebnis;
}

/** Aufteilung einer Mietzahlung zum Kontostand (offene Monate, dann kommende ab dem Monat nach dem Stichtag). */
export function teileMietzahlungFuerKonto(
  betragCent: number,
  konto: Pick<Kontostand, "posten" | "restGuthabenCent"> & { grundlage: Laufzeit & { stufen: readonly Stufe[]; anpassungen: readonly Anpassung[] }; stichtag: Date },
): MonatsAufteilung {
  const g = konto.grundlage;
  return teileMonatlich(betragCent, offeneMonate(konto), kommendeMonate(g, g.stufen, g.anpassungen, konto.stichtag), konto.restGuthabenCent);
}
