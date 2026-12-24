// Indexmiete (§ 557b BGB, Paket „mieterhoehung“). Reine Funktionen in Cent; Indexwerte in Zehnteln (1204 = 120,4), Monate als
// Monatserster (00:00 UTC). Index: Verbraucherpreisindex für Deutschland des Statistischen Bundesamts; beide Werte trägt
// der Eigentümer ein, die App ruft nichts ab. Hinweise nach den eingetragenen Werten, keine Rechtsberatung.
// Rechtsstand: Dezember 2026.
//
// Regeln:
// 1. Neue Kaltmiete = bisherige × neuer Index / alter Index, kaufmännisch auf den Cent. Gerechnet wird mit den Indexwerten,
//    nicht mit dem gerundeten Prozentsatz. Beispiel: 800,00 € × 124,8 / 121,5 = 821,73 € (+ 2,72 %).
// 2. Beide Werte brauchen dasselbe Basisjahr (kein Umrechnen), der neue Monat liegt nach dem alten.
// 3. Zugang im Monat M → die geänderte Miete ist ab dem 1. von M + 2 zu zahlen (§ 557b Abs. 3). Beispiel: Zugang 18.01.2027
//    → ab 01.03.2027.
// 4. Dann muss die Miete, von Erhöhungen nach §§ 559–560 abgesehen, mindestens ein Jahr unverändert sein (§ 557b Abs. 2).
// 5. Ein gefallener Index ergibt eine niedrigere Miete; die App weist darauf hin.
// 6. Dämpfung – beschlossen, aber abgeschaltet: Der Bundestag hat am 17.12.2026 beschlossen, dass in Gebieten mit abgesenkter
//    Kappungsgrenze (§ 558 Abs. 3 Satz 3 BGB) eine Änderung von mehr als 3 % innerhalb eines Jahres über 3 % hinaus nur zur
//    Hälfte zählt, in beide Richtungen. Bundesrat und Verkündung standen im Dezember 2026 aus. Sie gilt hier nur, wenn unter
//    Einstellungen ein Datum steht, der Zugang an oder nach diesem Tag liegt und das Objekt als solches Gebiet eingetragen
//    ist. Beispiel: 100,0 → 108,0 = 8 % → 3 % + 5 % / 2 = 5,5 %; 800,00 € → 844,00 € statt 864,00 €.
// 7. Liegen zwischen den Indexmonaten mehr als zwölf Monate, ist unklar, wie die Dämpfung zu rechnen ist: Die App rechnet
//    ungedämpft und verlangt eine ausdrückliche Bestätigung.

import { formatiereDatum, plusJahre } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { anteil, rundeDiv } from "@/lib/kaufrechner/rechnen";
import { monatText, sortiereStufen, stufeAm } from "@/lib/mietkonto/stufen";
import { formatiereBp } from "@/lib/prozent";
import { ausgenommeneErhoehungen, letzteAenderung, type LetzteAenderung, type Rechenschritt, type StufeMitGrund } from "./regeln";

export interface IndexStand {
  /** Monatserster */
  monat: Date;
  wertZehntel: number;
  basisjahr: number;
}

const erster = (d: Date, monate: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monate, 1));

/** „124,8“ → 1248; höchstens eine Nachkommastelle, größer 0. */
export function leseIndexwert(eingabe: string): number | null {
  const m = /^(\d{1,4})(?:[.,](\d))?$/.exec(eingabe.trim());
  if (!m) return null;
  const wert = Number(m[1]) * 10 + Number(m[2] ?? "0");
  return wert > 0 ? wert : null;
}

export const indexwertText = (zehntel: number) => `${Math.floor(zehntel / 10)},${zehntel % 10}`;

/** „2026-05“, „05.2026“, „5/2026“ oder ein Datum darin → Monatserster. */
export function leseMonat(eingabe: string): Date | null {
  const t = eingabe.trim();
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(t) ?? null;
  const d = m ? null : /^(?:\d{1,2}\.)?(\d{1,2})[./](\d{4})$/.exec(t);
  const [jahr, monat] = m ? [Number(m[1]), Number(m[2])] : d ? [Number(d[2]), Number(d[1])] : [0, 0];
  return jahr >= 1950 && jahr <= 2200 && monat >= 1 && monat <= 12 ? new Date(Date.UTC(jahr, monat - 1, 1)) : null;
}

export const monatsText = (d: Date) => monatText(d.getUTCFullYear(), d.getUTCMonth());
export const indexStandText = (s: IndexStand) => `${indexwertText(s.wertZehntel)} (${monatsText(s.monat)}, ${s.basisjahr} = 100)`;

/** Regel 2: Meldung oder null. */
export function indexFehler(alt: IndexStand, neu: IndexStand): { feld: "basisjahr" | "monat"; text: string } | null {
  if (alt.basisjahr !== neu.basisjahr) {
    return {
      feld: "basisjahr",
      text: `Die Indexstände haben verschiedene Basisjahre (${alt.basisjahr} und ${neu.basisjahr}). Die App rechnet nicht um: Bitte beide Werte aus derselben Reihe des Statistischen Bundesamts nehmen und den Stand am Mietverhältnis entsprechend eintragen.`,
    };
  }
  if (neu.monat.getTime() <= alt.monat.getTime()) return { feld: "monat", text: `Der neue Indexmonat muss nach ${monatsText(alt.monat)} liegen.` };
  return null;
}

/** Regel 3. */
export function indexWirksamAb(zugang: Date): Date {
  return erster(zugang, 2);
}

/** Regel 4: frühester Zugang, damit die Miete bei der Änderung ein Jahr unverändert ist. */
export function indexFruehesterZugang(letzte: Date): Date {
  const jahr = plusJahre(letzte, 1);
  return erster(jahr, jahr.getUTCDate() === 1 ? -2 : -1);
}

/**
 * - `aus`: kein Datum in den Einstellungen
 * - `kein-gebiet`: Objekt ist nicht als Gebiet mit abgesenkter Kappungsgrenze eingetragen
 * - `vor-stichtag`: der Zugang liegt vor dem Datum
 * - `bis-3-prozent`: Regel gilt, die Änderung liegt nicht über 3 %
 * - `angewendet`
 * - `zu-lang`: mehr als zwölf Monate zwischen den Indexmonaten (Regel 7)
 */
export type DaempfungStand = "aus" | "kein-gebiet" | "vor-stichtag" | "bis-3-prozent" | "angewendet" | "zu-lang";

export interface IndexEingabe {
  stufen: readonly StufeMitGrund[];
  alt: IndexStand;
  neu: IndexStand;
  zugang: Date;
  daempfung: { ab: Date | null; gebiet: boolean };
}

export interface IndexErgebnis {
  wirksamAb: Date;
  bisherCent: number;
  neuCent: number;
  ungedaempftCent: number;
  vorauszahlungCent: number | null;
  /** Änderung des Index in Basispunkten (Anzeige) */
  aenderungBp: number;
  /** angewendete Änderung in Basispunkten (gedämpft oder gleich `aenderungBp`) */
  angewendetBp: number;
  monate: number;
  daempfung: DaempfungStand;
  letzteAenderung: LetzteAenderung;
  ausgenommenSeitLetzter: boolean;
  fruehesterZugang: Date;
  zuFrueh: boolean;
  spaetereStufe: Date | null;
}

function daempfungStand(e: IndexEingabe, monate: number): DaempfungStand {
  if (!e.daempfung.ab) return "aus";
  if (!e.daempfung.gebiet) return "kein-gebiet";
  if (e.zugang.getTime() < e.daempfung.ab.getTime()) return "vor-stichtag";
  if (monate > 12) return "zu-lang";
  return Math.abs(e.neu.wertZehntel - e.alt.wertZehntel) * 100 > 3 * e.alt.wertZehntel ? "angewendet" : "bis-3-prozent";
}

/** Rechnet die Anpassung (Regeln 1–7); vorher `indexFehler` prüfen. Null ohne Mietstufe. */
export function rechneIndexmiete(e: IndexEingabe): IndexErgebnis | null {
  const wirksamAb = indexWirksamAb(e.zugang);
  const sortiert = sortiereStufen(e.stufen);
  const bisher = stufeAm(sortiert, new Date(wirksamAb.getTime() - 1));
  const letzte = letzteAenderung(sortiert, wirksamAb, false);
  if (!bisher || !letzte) return null;
  const a = e.alt.wertZehntel;
  const n = e.neu.wertZehntel;
  const monate = (e.neu.monat.getUTCFullYear() - e.alt.monat.getUTCFullYear()) * 12 + e.neu.monat.getUTCMonth() - e.alt.monat.getUTCMonth();
  const daempfung = daempfungStand(e, monate);
  const aenderungBp = rundeDiv((n - a) * 10_000, a);
  const ungedaempftCent = anteil(bisher.kaltmieteCent, n, a);
  // Gedämpfter Faktor: 1 ± 3 % ± (|Änderung| − 3 %) / 2 = 1 ± 1,5 % + (n − a) / 2a = ((1000 ± 30) · a + 1000 · n) / 2000a
  const richtung = n >= a ? 1 : -1;
  const gilt = daempfung === "angewendet";
  const zugangAb = indexFruehesterZugang(letzte.ab);
  return {
    wirksamAb,
    bisherCent: bisher.kaltmieteCent,
    neuCent: gilt ? anteil(bisher.kaltmieteCent, (1000 + 30 * richtung) * a + 1000 * n, 2000 * a) : ungedaempftCent,
    ungedaempftCent,
    vorauszahlungCent: stufeAm(sortiert, wirksamAb)?.nebenkostenVorauszahlungCent ?? null,
    aenderungBp,
    angewendetBp: gilt ? rundeDiv(150 * richtung * a + 5000 * (n - a), a) : aenderungBp,
    monate,
    daempfung,
    letzteAenderung: letzte,
    ausgenommenSeitLetzter: ausgenommeneErhoehungen(sortiert, letzte.ab, wirksamAb) > 0,
    fruehesterZugang: zugangAb,
    zuFrueh: e.zugang.getTime() < zugangAb.getTime(),
    spaetereStufe: sortiert.find((x) => x.gueltigAb.getTime() >= wirksamAb.getTime())?.gueltigAb ?? null,
  };
}

export function indexZuFruehText(r: Pick<IndexErgebnis, "letzteAenderung" | "fruehesterZugang">): string {
  return `Zu früh: Die Miete muss bei der Änderung mindestens ein Jahr unverändert sein (§ 557b Abs. 2 BGB). Sie gilt ${r.letzteAenderung.art === "beginn" ? "seit Mietbeginn " : ""}seit dem ${formatiereDatum(r.letzteAenderung.ab)}; die Erklärung darf frühestens am ${formatiereDatum(r.fruehesterZugang)} zugehen.`;
}

export const HINWEIS_DAEMPFUNG =
  "Der Bundestag hat am 17.12.2026 beschlossen, Indexmieten in Gebieten mit abgesenkter Kappungsgrenze zu begrenzen: Von einer Änderung über 3 % innerhalb eines Jahres soll nur die Hälfte zählen. Die Regel ist beschlossen, aber (Stand Dezember 2026) noch nicht verkündet. Bitte den aktuellen Stand selbst prüfen und unter Einstellungen das Datum eintragen, ab dem sie gilt.";

export const HINWEIS_ZU_LANG =
  "Zwischen den beiden Indexmonaten liegen mehr als zwölf Monate. Wie die Begrenzung dann zu rechnen ist, bildet die App nicht ab; sie rechnet hier ohne Begrenzung. Bitte prüfen lassen und unten bestätigen.";

export const DAEMPFUNG_TEXT: Record<DaempfungStand, string> = {
  aus: "Nicht angewendet: In den Einstellungen steht kein Datum, ab dem die Begrenzung gilt.",
  "kein-gebiet": "Nicht angewendet: Das Wohnobjekt ist nicht als Gebiet mit abgesenkter Kappungsgrenze eingetragen.",
  "vor-stichtag": "Nicht angewendet: Der angenommene Zugang liegt vor dem Datum in den Einstellungen.",
  "bis-3-prozent": "Gilt nach den Einstellungen, wirkt aber nicht: Die Änderung liegt nicht über 3 %.",
  angewendet: "Angewendet: Der Teil über 3 % zählt nur zur Hälfte.",
  "zu-lang": "Nicht angewendet: Zwischen den Indexmonaten liegen mehr als zwölf Monate.",
};

/** „3 % + (8,00 % − 3 %) / 2 = 5,50 %“ */
export function daempfungFormel(r: Pick<IndexErgebnis, "aenderungBp" | "angewendetBp">): string {
  const vz = r.aenderungBp < 0 ? "\u2212" : "";
  const kern = `3 % + (${formatiereBp(Math.abs(r.aenderungBp), "zwei")} \u2212 3 %) / 2`;
  return `${vz ? `${vz}(${kern})` : kern} = ${formatiereBp(r.angewendetBp, "zwei")}`;
}

export function indexRechenweg(r: IndexErgebnis, alt: IndexStand, neu: IndexStand, zugang: Date): Rechenschritt[] {
  return [
    {
      titel: "Änderung des Index",
      wert: formatiereBp(r.aenderungBp, "zwei"),
      erklaerung: `${indexwertText(neu.wertZehntel)} / ${indexwertText(alt.wertZehntel)} × 100 \u2212 100 (${monatsText(alt.monat)} bis ${monatsText(neu.monat)}, ${r.monate} Monate).`,
      vorschrift: "§ 557b Abs. 1 BGB",
    },
    {
      titel: "Begrenzung über 3 %",
      wert: r.daempfung === "angewendet" ? formatiereBp(r.angewendetBp, "zwei") : "nicht angewendet",
      erklaerung: r.daempfung === "angewendet" ? `${DAEMPFUNG_TEXT.angewendet} ${daempfungFormel(r)}.` : DAEMPFUNG_TEXT[r.daempfung],
      vorschrift: "Beschluss des Bundestags vom 17.12.2026",
    },
    {
      titel: "Neue Kaltmiete",
      wert: euroText(r.neuCent),
      erklaerung:
        r.daempfung === "angewendet"
          ? `${euroText(r.bisherCent)} plus ${formatiereBp(r.angewendetBp, "zwei")}, mit ungerundeten Werten gerechnet; ohne Begrenzung wären es ${euroText(r.ungedaempftCent)}.`
          : `${euroText(r.bisherCent)} × ${indexwertText(neu.wertZehntel)} / ${indexwertText(alt.wertZehntel)}, auf den Cent gerundet.`,
      vorschrift: "§ 557b Abs. 3 BGB",
    },
    {
      titel: "Zu zahlen",
      wert: `ab ${formatiereDatum(r.wirksamAb)}`,
      erklaerung: `Mit Beginn des übernächsten Monats nach dem Zugang am ${formatiereDatum(zugang)}.`,
      vorschrift: "§ 557b Abs. 3 BGB",
    },
    {
      titel: "Zugang frühestens",
      wert: formatiereDatum(r.fruehesterZugang),
      erklaerung: `Die Miete gilt seit dem ${formatiereDatum(r.letzteAenderung.ab)} und muss bei der Änderung mindestens ein Jahr unverändert sein; Erhöhungen wegen Modernisierung oder Betriebskosten zählen nicht.`,
      vorschrift: "§ 557b Abs. 2 BGB",
    },
  ];
}
