// Frist und Mietende einer Kündigung (Paket „kuendigung“). Reine Funktionen auf Kalendertagen (00:00 UTC, nur getUTC…).
//
// Rechtsstand 24.12.2026 (nachgelesen vom Hauptagenten): § 573c Abs. 1 und 4, § 580a Abs. 1 Nr. 3, § 193 und § 568 BGB am
// Wortlaut (gesetze-im-internet.de) geprüft. Der Samstag zählt bei der Frist des § 573c als Werktag (BGH, 27.04.2005,
// VIII ZR 206/04). Dass die Frist bei einem Samstag als drittem Werktag bis zum nächsten Werktag läuft, folgt aus § 193 BGB und
// Instanzrechtsprechung; vom BGH ist es für diesen Fall nicht sicher belegt – deshalb `HINWEIS_SAMSTAG` im Ergebnis.
//
// Regeln:
// 1. Ordentliche Kündigung (§ 573c Abs. 1 BGB): Geht sie spätestens am dritten Werktag eines Monats zu, endet das
//    Mietverhältnis mit Ablauf des übernächsten Monats (Frist „drei Monate“); geht sie später zu, zählt der Folgemonat.
//    Maßgeblich ist der Zugang, nicht das Datum des Schreibens.
// 2. Kündigt der Vermieter, verlängert sich die Frist fünf und acht Jahre nach der Überlassung um je drei Monate (sechs bzw.
//    neun Monate). Gezählt wird bis zum Zugang; ohne eigene Angabe gilt der Mietbeginn als Tag der Überlassung. Am Tag, an
//    dem die Jahre voll sind (Überlassung 01.03.2019 → 01.03.2024), gilt schon die längere Frist.
// 3. Dritter Werktag für die KÜNDIGUNGSFRIST (`dritterWerktagKuendigung`): Montag bis Samstag außer bundesweiten Feiertagen;
//    Sonntage zählen nicht. Fällt der so gezählte dritte Werktag auf einen Samstag, läuft die Frist erst am nächsten Werktag
//    ab, der kein Samstag ist (§ 193 BGB).
//    Das ist NICHT die Regel für die FÄLLIGKEIT der Miete (`dritterWerktag` in src/lib/mietkonto/werktage.ts): Dort zählt
//    der Samstag nie mit, weil es um Zahlungen geht. Beide teilen sich nur die Feiertage. Unterschied am Beispiel
//    Oktober 2027 (1. = Freitag, 2. = Samstag, 3. = Sonntag und Feiertag): Kündigung bis Montag, 04.10. (Fr, Sa, Mo);
//    Miete fällig am Dienstag, 05.10. (Fr, Mo, Di).
//    Feiertage nur einzelner Länder kennt die App nicht (Hinweis im Ergebnis).
// 4. Vereinbarte Frist des Mieters: Ist am Mietverhältnis eine kürzere Frist (in Monaten) hinterlegt, rechnet die App für die
//    Kündigung des Mieters damit und weist darauf hin. Eine längere bleibt außer Ansatz (Hinweis). Für den Vermieter gilt
//    sie nie.
// 5. Kündigungsausschluss bzw. Mindestmietzeit bis zu einem Tag: Das früheste Ende liegt nicht vor dem Ende des Monats, in
//    dem dieser Tag liegt (Hinweis). Die App prüft nicht, ob der Ausschluss wirksam vereinbart ist.
// 6. Genannter Tag („gekündigt zum“): Liegt er nach dem frühesten Ende, gilt das Ende seines Monats; liegt er davor, bleibt es
//    beim frühesten Ende. Beides steht als Hinweis dabei.
// 7. Außerordentliche (fristlose) Kündigung und Sonderkündigung: kein berechnetes Ende; der Anwender trägt es ein.
// 8. Stellplatz oder Garage mit eigenem Mietvertrag (§ 580a Abs. 1 Nr. 3 BGB, Miete nach Monaten): dieselbe Rechnung wie
//    Regel 1 für beide Seiten, ohne die Verlängerung aus Regel 2.
// 9. Das Ergebnis nennt Rechenweg und Vorschrift. Es sagt nie, ob eine Kündigung wirksam ist.
//
// Beispiele:
//  - Mieter, Zugang Mi., 03.03.2027 → dritter Werktag im März (Mo 1., Di 2., Mi 3.) → Ende 31.05.2027.
//  - Mieter, Zugang Mo., 05.07.2027: Werktage Do 1., Fr 2., Sa 3.; der dritte ist ein Samstag → Frist bis Mo., 05.07. →
//    Ende 30.09.2027; Zugang am 06.07. → Ende 31.10.2027.
//  - Vermieter, Überlassung 01.04.2018, Zugang 02.02.2027 (acht Jahre voll) → neun Monate → Ende 31.10.2027.

import { formatiereDatum, plusJahre, plusTage } from "@/lib/datum";
import { istBundesFeiertag } from "@/lib/mietkonto/werktage";
import type { KuendigungArt, KuendigungVon } from "./regeln";

const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONAT = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

const monatText = (d: Date) => `${MONAT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const tagText = (d: Date) => `${WOCHENTAG[d.getUTCDay()]}, ${formatiereDatum(d)}`;
const monatsErster = (d: Date, plusMonate = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + plusMonate, 1));

/** Letzter Tag des Monats von `d`, `plusMonate` Monate später. */
export function monatsEnde(d: Date, plusMonate = 0): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + plusMonate + 1, 0));
}

/** Regel 3: Werktag beim Zählen der Kündigungsfrist (Montag bis Samstag, kein bundesweiter Feiertag). */
export function istKuendigungsWerktag(d: Date): boolean {
  return d.getUTCDay() !== 0 && !istBundesFeiertag(d);
}

/** Regel 3: der gezählte dritte Werktag des Monats von `d` und der Tag, an dem die Frist abläuft. */
export function dritterWerktagKuendigung(d: Date): { gezaehlt: Date; ablauf: Date } {
  let tag = monatsErster(d);
  for (let n = istKuendigungsWerktag(tag) ? 1 : 0; n < 3; ) {
    tag = plusTage(tag, 1);
    if (istKuendigungsWerktag(tag)) n++;
  }
  let ablauf = tag;
  while (ablauf.getUTCDay() === 6 || !istKuendigungsWerktag(ablauf)) ablauf = plusTage(ablauf, 1);
  return { gezaehlt: tag, ablauf };
}

/** Der wievielte Werktag seines Monats ist der Tag (null, wenn er kein Werktag ist)? */
export function werktagNummer(d: Date): number | null {
  if (!istKuendigungsWerktag(d)) return null;
  let n = 0;
  for (let t = monatsErster(d); t.getTime() <= d.getTime(); t = plusTage(t, 1)) if (istKuendigungsWerktag(t)) n++;
  return n;
}

export interface FristEingabe {
  von: KuendigungVon;
  art: KuendigungArt;
  zugangAm: Date;
  gekuendigtZum?: Date | null;
  /** Mietbeginn */
  beginn: Date;
  /** Tag der Überlassung, wenn er vom Mietbeginn abweicht */
  ueberlassenAm?: Date | null;
  einheitArt?: string | null;
  /** vereinbarte Frist des Mieters in Monaten */
  vertragsfristMonate?: number | null;
  ausschlussBis?: Date | null;
}

export interface FristErgebnis {
  /** null: kein berechnetes Ende (Regel 7) */
  berechnetesEnde: Date | null;
  fristMonate: number | null;
  /** Schritte in Worten */
  rechenweg: string[];
  vorschrift: string | null;
  hinweise: string[];
}

export const HINWEIS_FEIERTAGE = "Feiertage, die nur in einzelnen Bundesländern gelten, kennt die App nicht; an ihnen kann der dritte Werktag später liegen.";
export const HINWEIS_SAMSTAG = "Die Frist läuft hier nach § 193 BGB bis zum nächsten Werktag; wer sichergehen will, sorgt für Zugang bis Samstag.";
export const HINWEIS_BESONDERE = "Für möblierten Wohnraum in der Wohnung des Vermieters, Wohnraum zum vorübergehenden Gebrauch und Zeitmietverträge gelten eigene Regeln, die die App nicht rechnet.";

const ZAHL: Record<number, string> = { 1: "ein Monat", 2: "zwei Monate", 3: "drei Monate", 6: "sechs Monate", 9: "neun Monate" };
const monateText = (n: number) => ZAHL[n] ?? `${n} Monate`;

/** Regeln 1, 2, 4 und 8: Frist in Monaten mit Begründung. */
function fristMonate(e: FristEingabe, stellplatz: boolean): { monate: number; grund: string; hinweise: string[] } {
  if (e.von === "MIETER") {
    const v = e.vertragsfristMonate ?? null;
    if (v !== null && v < 3) {
      return {
        monate: v,
        grund: `vereinbarte Frist ${monateText(v)}`,
        hinweise: [`Am Mietverhältnis ist für den Mieter eine kürzere Frist vereinbart (${monateText(v)}); die App rechnet damit statt mit drei Monaten.`],
      };
    }
    const hinweise = v !== null && v > 3 ? [`Am Mietverhältnis steht eine längere Frist (${monateText(v)}). Zulasten des Mieters darf von der gesetzlichen Frist nicht abgewichen werden (§ 573c Abs. 4 BGB); die App rechnet mit drei Monaten.`] : [];
    return { monate: 3, grund: "Frist drei Monate", hinweise };
  }
  if (stellplatz) return { monate: 3, grund: "Frist drei Monate", hinweise: [] };
  const seit = e.ueberlassenAm ?? e.beginn;
  const voll = (jahre: number) => plusJahre(seit, jahre).getTime() <= e.zugangAm.getTime();
  const seitText = `Überlassung am ${formatiereDatum(seit)}`;
  if (voll(8)) return { monate: 9, grund: `${seitText}, seitdem sind acht Jahre vergangen: Frist neun Monate`, hinweise: [] };
  if (voll(5)) return { monate: 6, grund: `${seitText}, seitdem sind fünf Jahre vergangen: Frist sechs Monate`, hinweise: [] };
  return { monate: 3, grund: `${seitText}, seitdem sind noch keine fünf Jahre vergangen: Frist drei Monate`, hinweise: [] };
}

/** Regeln 1–9: berechnetes Mietende mit Rechenweg. */
export function berechneKuendigung(e: FristEingabe): FristErgebnis {
  if (e.art !== "ORDENTLICH") {
    return {
      berechnetesEnde: null,
      fristMonate: null,
      rechenweg: [`${e.art === "AUSSERORDENTLICH" ? "Bei einer außerordentlichen Kündigung" : "Bei einer Sonderkündigung"} rechnet die App kein Mietende; bitte das Ende selbst festlegen.`],
      vorschrift: null,
      hinweise: [],
    };
  }
  const stellplatz = e.einheitArt === "STELLPLATZ";
  const nummer = werktagNummer(e.zugangAm);
  const { gezaehlt, ablauf } = dritterWerktagKuendigung(e.zugangAm);
  const rechtzeitig = e.zugangAm.getTime() <= ablauf.getTime();
  const monat = monatsErster(e.zugangAm, rechtzeitig ? 0 : 1);
  const frist = fristMonate(e, stellplatz);
  const rechenweg = [`Zugang am ${tagText(e.zugangAm)}${nummer === null ? " (kein Werktag)" : `, das ist der ${nummer}. Werktag im ${monatText(e.zugangAm)}`}.`];
  const verschoben = ablauf.getTime() !== gezaehlt.getTime();
  rechenweg.push(
    `Der dritte Werktag im ${monatText(e.zugangAm)} ist ${verschoben ? "ein Samstag" : tagText(ablauf)}${verschoben ? ` (${formatiereDatum(gezaehlt)}); die Frist läuft deshalb erst am nächsten Werktag ab, ${tagText(ablauf)} (§ 193 BGB)` : ""}.`,
    rechtzeitig ? `Der Zugang ist rechtzeitig; es zählt der ${monatText(monat)}.` : `Der Zugang liegt danach; es zählt der ${monatText(monat)}.`,
  );
  const nachFrist = monatsEnde(monat, frist.monate - 1);
  rechenweg.push(`${frist.grund.charAt(0).toUpperCase()}${frist.grund.slice(1)}; Mietende ${formatiereDatum(nachFrist)}.`);

  const hinweise = [...frist.hinweise];
  let ende = nachFrist;
  if (e.ausschlussBis && monatsEnde(e.ausschlussBis).getTime() > ende.getTime()) {
    ende = monatsEnde(e.ausschlussBis);
    rechenweg.push(`Die ordentliche Kündigung ist bis ${formatiereDatum(e.ausschlussBis)} ausgeschlossen bzw. die Mindestmietzeit läuft bis dahin; frühestes Ende ${formatiereDatum(ende)}.`);
    hinweise.push(`Am Mietverhältnis ist ein Kündigungsausschluss bzw. eine Mindestmietzeit bis ${formatiereDatum(e.ausschlussBis)} eingetragen. Ob er gilt, prüft die App nicht.`);
  }
  const zum = e.gekuendigtZum;
  if (zum && zum.getTime() > ende.getTime()) {
    ende = monatsEnde(zum);
    rechenweg.push(`Gekündigt ist zu einem späteren Tag (${formatiereDatum(zum)}); Mietende ${formatiereDatum(ende)}.`);
    if (ende.getTime() !== zum.getTime()) hinweise.push(`Der genannte Tag ${formatiereDatum(zum)} ist kein Monatsende; die App rechnet mit dem Ende dieses Monats.`);
  } else if (zum && zum.getTime() < ende.getTime()) {
    hinweise.push(`Genannt ist der ${formatiereDatum(zum)}; nach der Frist endet das Mietverhältnis frühestens am ${formatiereDatum(ende)}. Ein früheres Ende lässt sich festlegen, zum Beispiel nach einer Einigung – mit Begründung.`);
  }
  if (gezaehlt.getUTCDay() === 6) hinweise.push(HINWEIS_SAMSTAG);
  hinweise.push(HINWEIS_FEIERTAGE);
  if (stellplatz) hinweise.push("Gerechnet für einen eigenen Vertrag über den Stellplatz mit Miete nach Monaten. Gehört er zum Mietvertrag der Wohnung, gilt deren Frist.");
  else hinweise.push(HINWEIS_BESONDERE);
  return { berechnetesEnde: ende, fristMonate: frist.monate, rechenweg, vorschrift: stellplatz ? "§ 580a Abs. 1 Nr. 3 BGB" : "§ 573c Abs. 1 BGB", hinweise };
}
