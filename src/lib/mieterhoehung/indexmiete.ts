// Indexmiete (§ 557b BGB, Paket „mieterhoehung“). Reine Funktionen in Cent; Indexwerte in Zehnteln (1204 = 120,4), Monate als
// Monatserster (00:00 UTC). Index: Verbraucherpreisindex für Deutschland des Statistischen Bundesamts; beide Werte trägt
// der Eigentümer ein, die App ruft nichts ab. Hinweise nach den eingetragenen Werten, keine Rechtsberatung.
// Rechtsstand: § 557b BGB, nachgelesen am 29.12.2026 unter https://www.gesetze-im-internet.de/bgb/__557b.html.
//
// Regeln:
// 1. Neue Kaltmiete = bisherige × neuer Index / alter Index, kaufmännisch auf den Cent. Gerechnet wird mit den Indexwerten,
//    nicht mit dem gerundeten Prozentsatz. Beispiel: 800,00 € × 124,8 / 121,5 = 821,73 € (+ 2,72 %).
// 2. Beide Werte brauchen dasselbe Basisjahr (kein Umrechnen), der neue Monat liegt nach dem alten.
// 3. Zugang im Monat M → die geänderte Miete ist ab dem 1. von M + 2 zu zahlen (§ 557b Abs. 3). Beispiel: Zugang 18.01.2027
//    → ab 01.03.2027.
//    Der alte Index ist der Stand, auf dem die heutige Miete beruht (Vertragsbeginn oder letzte Anpassung), gleich wie lange das her
//    ist. Das Jahr aus Regel 4 ist ein Mindestabstand, kein fester Abstand.
// 4. Dann muss die Miete, von Erhöhungen nach §§ 559–560 abgesehen, mindestens ein Jahr unverändert sein (§ 557b Abs. 2).
// 5. Ein gefallener Index ergibt eine niedrigere Miete; die App weist darauf hin.
// 6. Dämpfung – beschlossen, aber abgeschaltet: Der Bundestag hat am 17.12.2026 beschlossen, dass in Gebieten mit abgesenkter
//    Kappungsgrenze (§ 558 Abs. 3 Satz 3 BGB) eine Änderung von mehr als 3 % innerhalb eines Jahres über 3 % hinaus nur zur
//    Hälfte zählt, in beide Richtungen. Bundesrat und Verkündung standen im Dezember 2026 aus. Sie gilt hier nur, wenn unter
//    Einstellungen ein Datum steht, der Zugang an oder nach diesem Tag liegt und das Objekt als solches Gebiet eingetragen
//    ist. Beispiel: 100,0 → 108,0 = 8 % → 3 % + 5 % / 2 = 5,5 %; 800,00 € → 844,00 € statt 864,00 €.
// 7. Liegen zwischen den Indexmonaten mehr als zwölf Monate, wirkt die Dämpfung für jedes Jahr einzeln, ab dem Stand der letzten
//    Anpassung gezählt; für angefangene Jahre sinkt die Grenze auf 3 % × volle Monate / 12 (Begründung des Gesetzentwurfs, BT-Drs.
//    21/6807, S. 25, zu Nummer 9 Buchstabe b; gelesen am 29.12.2026, https://dserver.bundestag.de/btd/21/068/2106807.pdf). Dafür
//    braucht die App den Index an jedem Jahrestag; fehlt einer, gibt es kein Schreiben. ANNAHME DER APP: Die Jahre werden
//    verkettet, die Änderung jedes Jahres bezieht sich auf den Index zu dessen Beginn. Weder der beschlossene Wortlaut (BT-Drs. 21/9936,
//    S. 7) noch die Begründung sagt, ob die Jahre verkettet oder zusammengezählt werden („die Begrenzung wirkt für jedes einzelne Jahr
//    separat“); beide am 29.12.2026 noch einmal gelesen. Jede Anzeige der Rechnung nennt das (`HINWEIS_VERKETTUNG`).
//    Beispiel: 100,0 → 108,0 (12 Monate) → 110,0 (6 Monate): 5,5 % und 1,5 % + (1,85 % − 1,5 %) / 2 = 1,68 %; 800,00 € → 858,14 €.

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
 * - `zwischenwerte-fehlen`: mehr als zwölf Monate zwischen den Indexmonaten, und ein Stand an einem Jahrestag fehlt (Regel 7)
 */
export type DaempfungStand = "aus" | "kein-gebiet" | "vor-stichtag" | "bis-3-prozent" | "angewendet" | "zwischenwerte-fehlen";

/** Index an einem Jahrestag zwischen altem und neuem Stand (Regel 7), gleiche Reihe und gleiches Basisjahr. */
export interface Zwischenwert {
  monat: Date;
  wertZehntel: number;
}

/** Ein Jahr (oder der angefangene Rest) der Dämpfung. */
export interface DaempfungsJahr {
  von: Date;
  bis: Date;
  monate: number;
  grenzeBp: number;
  aenderungBp: number;
  angewendetBp: number;
}

export interface IndexEingabe {
  stufen: readonly StufeMitGrund[];
  alt: IndexStand;
  neu: IndexStand;
  zugang: Date;
  daempfung: { ab: Date | null; gebiet: boolean };
  zwischen?: readonly Zwischenwert[];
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
  /** Monate, deren Indexstand die Dämpfung zusätzlich braucht (leer bis zwölf Monate und wenn sie nicht gilt) */
  zwischenMonate: Date[];
  /** Dämpfung je Jahr; leer bis zwölf Monate */
  jahre: DaempfungsJahr[];
  letzteAenderung: LetzteAenderung;
  ausgenommenSeitLetzter: boolean;
  fruehesterZugang: Date;
  zuFrueh: boolean;
  spaetereStufe: Date | null;
}

const abstand = (von: Date, bis: Date) => (bis.getUTCFullYear() - von.getUTCFullYear()) * 12 + bis.getUTCMonth() - von.getUTCMonth();

/** Regel 7: Jahrestage des alten Indexmonats vor dem neuen. Beispiel: Mai 2024 → Nov. 2026: Mai 2025, Mai 2026. */
export function jahrestage(alt: Date, neu: Date): Date[] {
  const liste: Date[] = [];
  for (let m = 12; m < abstand(alt, neu); m += 12) liste.push(erster(alt, m));
  return liste;
}

/**
 * Gedämpfter Faktor über `k` ≤ 12 Monate von Index a nach n als Bruch (Regeln 6 und 7). Grenze g = 3 % × k / 12 = k / 400:
 * 1 ± g ± (|Änderung| − g) / 2 = 1 ± g / 2 + (n − a) / 2a = ((400 ± k) · a + 400 · n) / 800a; bis zur Grenze n / a.
 */
function faktor(a: number, n: number, k: number): { zaehler: number; nenner: number; gedaempft: boolean } {
  if (400 * Math.abs(n - a) <= k * a) return { zaehler: n, nenner: a, gedaempft: false };
  return { zaehler: (400 + (n >= a ? k : -k)) * a + 400 * n, nenner: 800 * a, gedaempft: true };
}

const bp = (zaehler: number, nenner: number) => rundeDiv((zaehler - nenner) * 10_000, nenner);

/** Betrag × Produkt der Brüche, kaufmännisch gerundet; mit BigInt, weil Zähler und Nenner je Jahr wachsen. */
function malFaktoren(betrag: number, f: readonly { zaehler: number; nenner: number }[]): number {
  const zaehler = f.reduce((p, x) => p * BigInt(x.zaehler), BigInt(betrag));
  const nenner = f.reduce((p, x) => p * BigInt(x.nenner), BigInt(1));
  return Number((zaehler * BigInt(2) + nenner) / (nenner * BigInt(2)));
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
  const monate = abstand(e.alt.monat, e.neu.monat);
  const ungedaempftCent = anteil(bisher.kaltmieteCent, n, a);
  const gilt = e.daempfung.ab !== null && e.daempfung.gebiet && e.zugang.getTime() >= e.daempfung.ab.getTime();
  const zwischenMonate = gilt ? jahrestage(e.alt.monat, e.neu.monat) : [];
  const zwischen = zwischenMonate.map((m) => e.zwischen?.find((z) => z.monat.getTime() === m.getTime()));
  const vollstaendig = zwischen.every((z) => z !== undefined);
  // Stände, zwischen denen die Dämpfung je Jahr gilt; bis zwölf Monate zählt die volle Grenze von 3 %.
  const staende = [e.alt, ...zwischen.filter((z) => z !== undefined), e.neu];
  const teile = gilt && vollstaendig ? staende.slice(1).map((bis, i) => ({ von: staende[i], bis, k: zwischen.length > 0 ? abstand(staende[i].monat, bis.monat) : 12 })) : [];
  const faktoren = teile.map((t) => faktor(t.von.wertZehntel, t.bis.wertZehntel, t.k));
  const angewendet = faktoren.some((f) => f.gedaempft);
  const daempfung: DaempfungStand = !e.daempfung.ab ? "aus" : !e.daempfung.gebiet ? "kein-gebiet" : !gilt ? "vor-stichtag" : !vollstaendig ? "zwischenwerte-fehlen" : angewendet ? "angewendet" : "bis-3-prozent";
  const zugangAb = indexFruehesterZugang(letzte.ab);
  return {
    wirksamAb,
    bisherCent: bisher.kaltmieteCent,
    neuCent: angewendet ? malFaktoren(bisher.kaltmieteCent, faktoren) : ungedaempftCent,
    ungedaempftCent,
    vorauszahlungCent: stufeAm(sortiert, wirksamAb)?.nebenkostenVorauszahlungCent ?? null,
    aenderungBp: bp(n, a),
    angewendetBp: angewendet ? malFaktoren(10_000, faktoren) - 10_000 : bp(n, a),
    monate,
    daempfung,
    zwischenMonate,
    jahre:
      zwischen.length > 0
        ? teile.map((t, i) => ({ von: t.von.monat, bis: t.bis.monat, monate: t.k, grenzeBp: t.k * 25, aenderungBp: bp(t.bis.wertZehntel, t.von.wertZehntel), angewendetBp: bp(faktoren[i].zaehler, faktoren[i].nenner) }))
        : [],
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

export const HINWEIS_ZWISCHENWERTE =
  "Zwischen den beiden Indexmonaten liegen mehr als zwölf Monate. Die Begrenzung wirkt nach der Begründung des Gesetzentwurfs für jedes Jahr einzeln, für angefangene Jahre anteilig nach vollen Monaten. Dafür braucht die App den Indexstand an jedem Jahrestag; ohne ihn nennt sie keine neue Miete und erzeugt kein Schreiben.";

export const HINWEIS_VERKETTUNG =
  "Annahme der App: Die Jahre werden nacheinander gerechnet, jedes auf dem Indexstand zu seinem Beginn, und miteinander malgenommen. Der beschlossene Text und die Begründung des Gesetzentwurfs legen nicht fest, wie mehrere Jahre zusammengerechnet werden. Bitte vor dem Versand selbst prüfen.";

/** „Mai 2025, Mai 2026“ */
export const zwischenMonateText = (r: Pick<IndexErgebnis, "zwischenMonate">) => r.zwischenMonate.map(monatsText).join(", ");

export const DAEMPFUNG_TEXT: Record<DaempfungStand, string> = {
  aus: "Nicht angewendet: In den Einstellungen steht kein Datum, ab dem die Begrenzung gilt.",
  "kein-gebiet": "Nicht angewendet: Das Wohnobjekt ist nicht als Gebiet mit abgesenkter Kappungsgrenze eingetragen.",
  "vor-stichtag": "Nicht angewendet: Der angenommene Zugang liegt vor dem Datum in den Einstellungen.",
  "bis-3-prozent": "Gilt nach den Einstellungen, wirkt aber nicht: Die Änderung liegt nicht über 3 %.",
  angewendet: "Angewendet: Der Teil über 3 % zählt nur zur Hälfte.",
  "zwischenwerte-fehlen": "Noch nicht gerechnet: Es fehlen Indexstände an den Jahrestagen.",
};

/** „Mai 2025 bis Mai 2026: 8,00 % → 5,50 %; Mai 2026 bis November 2026 (6 Monate, Grenze 1,50 %): 1,85 % → 1,68 %“ */
export function daempfungJahreText(r: Pick<IndexErgebnis, "jahre">): string {
  const prozent = (w: number) => formatiereBp(w, "zwei");
  return r.jahre
    .map((j) => `${monatsText(j.von)} bis ${monatsText(j.bis)}${j.monate < 12 ? ` (${j.monate} ${j.monate === 1 ? "Monat" : "Monate"}, Grenze ${prozent(j.grenzeBp)})` : ""}: ${prozent(j.aenderungBp)}${j.angewendetBp === j.aenderungBp ? "" : `, davon zählen ${prozent(j.angewendetBp)}`}`)
    .join("; ");
}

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
      wert: r.daempfung === "angewendet" ? formatiereBp(r.angewendetBp, "zwei") : r.daempfung === "zwischenwerte-fehlen" ? "offen" : "nicht angewendet",
      erklaerung: r.daempfung === "angewendet" ? `${DAEMPFUNG_TEXT.angewendet} ${r.jahre.length > 0 ? `Je Jahr einzeln: ${daempfungJahreText(r)}. ${HINWEIS_VERKETTUNG}` : `${daempfungFormel(r)}.`}` : r.daempfung === "zwischenwerte-fehlen" ? `${DAEMPFUNG_TEXT[r.daempfung]} Gebraucht: ${zwischenMonateText(r)}.` : DAEMPFUNG_TEXT[r.daempfung],
      vorschrift: "Beschluss des Bundestags vom 17.12.2026",
    },
    {
      titel: "Neue Kaltmiete",
      wert: r.daempfung === "zwischenwerte-fehlen" ? "offen" : euroText(r.neuCent),
      erklaerung:
        r.daempfung === "zwischenwerte-fehlen"
          ? `Erst mit den Indexständen an den Jahrestagen; ohne Begrenzung wären es ${euroText(r.ungedaempftCent)}.`
          : r.daempfung === "angewendet"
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
