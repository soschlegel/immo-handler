// Forderungen des Mietkontos (Paket „mietkonto“): werden gerechnet, nie gespeichert. Reine Funktionen auf
// Kalendertagen (00:00 UTC), Geld in ganzen Cent.
//
// Regeln:
// - Monatsmiete je Kalendermonat ab Mietbeginn bis zum Monat des Stichtags (höchstens bis zum Mietende), Soll aus
//   den Stufen taggenau (`monatsSoll` in `stufen.ts`). Ein Monat mit Soll 0 erscheint mit 0 (gilt als bezahlt).
// - Monats-Anpassung: ersetzt Kaltmiete und Vorauszahlung dieses Monats (z. B. Mietminderung, Vertrag sagt
//   anderes); gilt nur für Monate, in denen das Mietverhältnis läuft.
// - Fälligkeit: dritter Werktag des Monats (`werktage.ts`); beginnt das Mietverhältnis danach, am Tag des Beginns.
// - „Konto geführt ab“ (Altbestand): Monate vor dem Monat dieses Datums entfallen, ebenso Abrechnungsergebnisse,
//   die vorher fällig wurden, und Zahlungen davor (`konto.ts`). Ohne dieses Datum zählen alle Zahlungen, auch eine
//   erste Miete vor dem Einzug. Ein Anfangssaldo steht als
//   Forderung (positiv, „Rückstand aus der Zeit davor“) bzw. Gutschrift (negativ) am ersten Tag des Kontos.
// - Nebenkostenabrechnung ab Status „versendet“ (auch „erledigt“, siehe `verrechnung.ts`): Nachzahlung (Ergebnis > 0)
//   als Forderung, Guthaben (Ergebnis < 0) als Gutschrift, je zum Fälligkeitsdatum (Vorgabe 30 Tage nach dem Versand, änderbar). Auch wenn das Datum
//   nach dem Stichtag liegt (sie besteht ab dem Versand), dann eben noch nicht fällig.

import { dritterWerktag } from "./werktage";
import { monatSchluessel, monatsErster, monatsSoll, type Laufzeit, type Stufe } from "./stufen";

export interface Anpassung {
  /** erster Tag des Monats */
  monat: Date;
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number;
  grund: string;
}

export interface AbrechnungsErgebnis {
  id: string;
  jahr: number;
  /** positiv = Nachzahlung des Mieters, negativ = Guthaben */
  ergebnisCent: number;
  faelligAm: Date;
  /** Status „erledigt“: gilt als ausgeglichen (Regel in `verrechnung.ts`) */
  erledigt?: boolean;
}

export interface KontoGrundlage extends Laufzeit {
  stufen: readonly Stufe[];
  anpassungen: readonly Anpassung[];
  abrechnungen: readonly AbrechnungsErgebnis[];
  /** leer = ab Mietbeginn */
  kontoAb: Date | null;
  /** positiv = Rückstand zu Beginn des Kontos, negativ = Guthaben */
  anfangssaldoCent: number;
}

export type ForderungsArt = "MIETE" | "ABRECHNUNG" | "ANFANG";

export interface Forderung {
  /** eindeutig je Konto: „2026-03“, „abrechnung:<id>“, „anfang“ */
  schluessel: string;
  art: ForderungsArt;
  /** nur MIETE */
  jahr?: number;
  monat0?: number;
  kaltmieteCent: number;
  nebenkostenCent: number;
  betragCent: number;
  faelligAm: Date;
  /** MIETE: Teilmonat oder Stufenwechsel */
  anteilig?: { tage: number; monatstage: number } | null;
  /** MIETE: Grund einer Monats-Anpassung */
  anpassung?: string | null;
  /** ABRECHNUNG */
  abrechnungId?: string;
  abrechnungsJahr?: number;
  /** ABRECHNUNG mit Status „erledigt“ */
  erledigt?: boolean;
}

export interface Gutschrift {
  schluessel: string;
  art: "ABRECHNUNG" | "ANFANG";
  betragCent: number;
  datum: Date;
  abrechnungId?: string;
  abrechnungsJahr?: number;
  erledigt?: boolean;
}

/** Erster Tag, ab dem das Konto zählt: Monatserster von „Konto geführt ab“, nie vor dem Monat des Mietbeginns. */
export function kontoBeginn(g: Pick<KontoGrundlage, "beginn" | "kontoAb">): Date {
  const ab = monatsErster(g.kontoAb ?? g.beginn);
  const mietbeginn = monatsErster(g.beginn);
  return ab.getTime() < mietbeginn.getTime() ? mietbeginn : ab;
}

export function erzeugeForderungen(g: KontoGrundlage, stichtag: Date): { forderungen: Forderung[]; gutschriften: Gutschrift[] } {
  const forderungen: Forderung[] = [];
  const gutschriften: Gutschrift[] = [];
  const ab = kontoBeginn(g);
  const anpassungen = new Map(g.anpassungen.map((a) => [monatSchluessel(a.monat.getUTCFullYear(), a.monat.getUTCMonth()), a]));

  if (g.kontoAb && g.anfangssaldoCent > 0) {
    forderungen.push({ schluessel: "anfang", art: "ANFANG", kaltmieteCent: 0, nebenkostenCent: 0, betragCent: g.anfangssaldoCent, faelligAm: ab });
  } else if (g.kontoAb && g.anfangssaldoCent < 0) {
    gutschriften.push({ schluessel: "anfang", art: "ANFANG", betragCent: -g.anfangssaldoCent, datum: ab });
  }

  const bis = g.ende && g.ende.getTime() < stichtag.getTime() ? g.ende : stichtag;
  let jahr = ab.getUTCFullYear();
  let monat0 = ab.getUTCMonth();
  for (let i = 0; i < 2400 && Date.UTC(jahr, monat0, 1) <= bis.getTime(); i++) {
    const soll = monatsSoll(g, g.stufen, jahr, monat0);
    if (soll) {
      const schluessel = monatSchluessel(jahr, monat0);
      const anp = anpassungen.get(schluessel);
      const kalt = anp ? anp.kaltmieteCent : soll.kaltmieteCent;
      const nk = anp ? anp.nebenkostenVorauszahlungCent : soll.nebenkostenCent;
      const frist = dritterWerktag(jahr, monat0);
      forderungen.push({
        schluessel,
        art: "MIETE",
        jahr,
        monat0,
        kaltmieteCent: kalt,
        nebenkostenCent: nk,
        betragCent: kalt + nk,
        faelligAm: frist.getTime() < g.beginn.getTime() ? g.beginn : frist,
        anteilig: soll.anteilig ? { tage: soll.tage, monatstage: soll.monatstage } : null,
        anpassung: anp?.grund ?? null,
      });
    }
    monat0++;
    if (monat0 > 11) {
      monat0 = 0;
      jahr++;
    }
  }

  for (const a of g.abrechnungen) {
    if (a.ergebnisCent === 0 || a.faelligAm.getTime() < ab.getTime()) continue;
    const schluessel = `abrechnung:${a.id}`;
    if (a.ergebnisCent > 0) {
      forderungen.push({
        schluessel,
        art: "ABRECHNUNG",
        kaltmieteCent: 0,
        nebenkostenCent: 0,
        betragCent: a.ergebnisCent,
        faelligAm: a.faelligAm,
        abrechnungId: a.id,
        abrechnungsJahr: a.jahr,
        erledigt: a.erledigt ?? false,
      });
    } else {
      gutschriften.push({ schluessel, art: "ABRECHNUNG", betragCent: -a.ergebnisCent, datum: a.faelligAm, abrechnungId: a.id, abrechnungsJahr: a.jahr, erledigt: a.erledigt ?? false });
    }
  }
  return { forderungen: sortiereForderungen(forderungen), gutschriften };
}

const ART_REIHENFOLGE: Record<ForderungsArt, number> = { ANFANG: 0, MIETE: 1, ABRECHNUNG: 2 };

/** Älteste zuerst: Fälligkeit, dann Anfang vor Miete vor Abrechnung, dann Schlüssel. */
export function sortiereForderungen<F extends Forderung>(f: readonly F[]): F[] {
  return [...f].sort(
    (a, b) =>
      a.faelligAm.getTime() - b.faelligAm.getTime() ||
      ART_REIHENFOLGE[a.art] - ART_REIHENFOLGE[b.art] ||
      a.schluessel.localeCompare(b.schluessel),
  );
}
