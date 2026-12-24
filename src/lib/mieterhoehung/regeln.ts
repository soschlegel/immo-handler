// Mieterhöhung bis zur ortsüblichen Vergleichsmiete (§§ 558–558b BGB, Paket „mieterhoehung“). Reine Funktionen in Cent und
// auf Kalendertagen (00:00 UTC); Ergebnisse sind Hinweise nach den eingetragenen Werten, keine Rechtsberatung.
// Rechtsstand: Dezember 2026 (§§ 558, 558a, 558b, 559–560 BGB, gesetze-im-internet.de).
//
// Regeln:
// 1. Zugang im Monat M: Die Zustimmungsfrist endet mit dem zweiten Kalendermonat danach (letzter Tag von M + 2, § 558b
//    Abs. 2), die erhöhte Miete gilt ab Beginn des dritten (1. von M + 3, § 558b Abs. 1).
//    Beispiel: Zugang 18.01.2027 → Frist bis 31.03.2027, neue Miete ab 01.04.2027.
// 2. Als Erhöhung zählt eine Mietstufe, die die Kaltmiete erhöht, außer mit Grund „Modernisierung“ oder „Betriebskosten“
//    (§§ 559–560 bleiben unberücksichtigt, § 558 Abs. 1 Satz 3). Ohne Erhöhung zählt der Mietbeginn.
// 3. Wartefrist (§ 558 Abs. 1 Satz 1, 2): Zugang frühestens ein Jahr nach der letzten Erhöhung, und bei Beginn der neuen
//    Miete muss die Miete 15 Monate unverändert sein. Beispiel: letzte Erhöhung 01.01.2026 → Zugang ab 01.01.2027, neue
//    Miete ab 01.04.2027. Letzte Erhöhung 15.01.2026 → 01.04.2027 wäre zu früh (15 Monate erst am 15.04.) → Zugang ab
//    01.02.2027, neue Miete ab 01.05.2027.
// 4. Kappungsgrenze (§ 558 Abs. 3): Ausgangsmiete ist die Kaltmiete am Tag drei Jahre vor Beginn der neuen Miete, bei
//    jüngerem Mietverhältnis die Anfangsmiete. Höchstens + 20 % bzw. 15 %, auf den Cent abgerundet; Erhöhungen nach
//    §§ 559–560 seit diesem Tag kommen unverändert dazu. Beispiel: Ausgangsmiete 750,00 €, 20 % → 900,00 €; mit 40,00 €
//    Modernisierung vor einem Jahr → 940,00 €.
// 5. Obergrenze (§ 558 Abs. 1): Vergleichsmiete je m² × Wohnfläche, auf den Cent abgerundet. Bei einer Spanne gilt der
//    Mittelwert, ohne Mittelwert der Oberwert (`basisQmCent`, mit Hinweis). Beispiel: 11,00 € × 80 m² → 880,00 €.
// 6. Höchstens möglich ist der kleinere Wert aus 4 und 5. Fehlt Wohnfläche oder Vergleichsmiete, gibt es kein Ergebnis
//    nach Regel 5; das Fehlende wird genannt, nie geschätzt.
// 7. Abgesenkte Grenze mit abgelaufenem „gilt bis“: Es bleibt bei 15 % (die Verordnung kann verlängert sein), mit Hinweis.

import { formatiereDatum, plusJahre } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { sortiereStufen, stufeAm, type Stufe } from "@/lib/mietkonto/stufen";
import { basisQmCent, mieteJeQmCent, type BasisArt, type Spanne } from "@/lib/mietrecht/vergleichsmiete";
import { plusMonate } from "@/lib/vertraege";

export interface StufeMitGrund extends Stufe {
  grund: string;
}

/** Gründe nach §§ 559–560 BGB: zählen weder für Wartefrist noch für die Kappungsgrenze. */
const AUSGENOMMEN: readonly string[] = ["MODERNISIERUNG", "BETRIEBSKOSTEN"];

const erster = (d: Date, monate: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monate, 1));
const vortag = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 1));

/** Regel 1. */
export function fristenNachZugang(zugang: Date): { fristBis: Date; wirksamAb: Date } {
  const wirksamAb = erster(zugang, 3);
  return { fristBis: vortag(wirksamAb), wirksamAb };
}

export interface LetzteAenderung {
  ab: Date;
  art: "beginn" | "aenderung";
}

/**
 * Letzte Änderung der Kaltmiete vor dem Tag `vor` (Regel 2); `nurErhoehung: false` zählt auch Senkungen (Indexmiete: „unverändert“).
 */
export function letzteAenderung(stufen: readonly StufeMitGrund[], vor: Date, nurErhoehung = true): LetzteAenderung | null {
  const sortiert = sortiereStufen(stufen);
  if (sortiert.length === 0) return null;
  let letzte: LetzteAenderung = { ab: sortiert[0].gueltigAb, art: "beginn" };
  sortiert.forEach((stufe, i) => {
    if (i === 0 || stufe.gueltigAb.getTime() >= vor.getTime() || AUSGENOMMEN.includes(stufe.grund)) return;
    const mehr = stufe.kaltmieteCent - sortiert[i - 1].kaltmieteCent;
    if (nurErhoehung ? mehr > 0 : mehr !== 0) letzte = { ab: stufe.gueltigAb, art: "aenderung" };
  });
  return letzte;
}

/** Gibt es seit dem Tag `seit` (ohne ihn) bis vor `vor` eine Erhöhung nach §§ 559–560 BGB? Summe der Erhöhungen. */
export function ausgenommeneErhoehungen(stufen: readonly StufeMitGrund[], seit: Date, vor: Date): number {
  const sortiert = sortiereStufen(stufen);
  return sortiert.reduce((summe, stufe, i) => {
    if (i === 0 || !AUSGENOMMEN.includes(stufe.grund) || stufe.gueltigAb.getTime() <= seit.getTime() || stufe.gueltigAb.getTime() >= vor.getTime()) return summe;
    return summe + Math.max(0, stufe.kaltmieteCent - sortiert[i - 1].kaltmieteCent);
  }, 0);
}

/** Regel 3: frühester Zugang des Verlangens nach der letzten Erhöhung. */
export function fruehesterZugang(letzte: Date): Date {
  const jahr = plusJahre(letzte, 1);
  return fristenNachZugang(jahr).wirksamAb.getTime() >= plusMonate(letzte, 15).getTime() ? jahr : erster(jahr, 1);
}

export interface Gebiet {
  /** Kappungsgrenze 15 % (§ 558 Abs. 3 Satz 2, 3 BGB) */
  abgesenkt: boolean;
  /** Verordnung laut Eintrag */
  quelle: string | null;
  bis: Date | null;
}

/** Regel 7. */
export function gebietHinweis(g: Gebiet, tag: Date): string | null {
  if (!g.abgesenkt || !g.bis || g.bis.getTime() >= tag.getTime()) return null;
  return `Die abgesenkte Kappungsgrenze ist nur bis ${formatiereDatum(g.bis)} eingetragen. Die App rechnet weiter damit; bitte prüfen, ob die Verordnung verlängert wurde, und den Eintrag am Wohnobjekt anpassen.`;
}

export interface VergleichsmieteEingabe {
  stufen: readonly StufeMitGrund[];
  zugang: Date;
  flaecheHundertstelQm: number | null;
  spanne: Spanne | null;
  gebiet: Gebiet;
}

export interface VergleichsmieteErgebnis {
  fristBis: Date;
  wirksamAb: Date;
  bisherCent: number;
  bisherQmCent: number | null;
  /** Vorauszahlung am Tag, ab dem die neue Miete gilt */
  vorauszahlungCent: number | null;
  letzteErhoehung: LetzteAenderung;
  /** es gab seit der letzten Erhöhung eine nach §§ 559–560 BGB */
  ausgenommenSeitLetzter: boolean;
  fruehesterZugang: Date;
  zuFrueh: boolean;
  kappung: {
    grenzeBp: 1500 | 2000;
    /** Tag drei Jahre vor Beginn der neuen Miete */
    stichtag: Date;
    /** Mietverhältnis jünger als drei Jahre: Anfangsmiete */
    anfangsmiete: boolean;
    ausgangCent: number;
    ausgenommenCent: number;
    hoechstCent: number;
  };
  vergleich: { qmCent: number; basisArt: BasisArt; hoechstCent: number } | null;
  fehlt: ("wohnflaeche" | "vergleichsmiete")[];
  /** kleinerer Wert aus Kappung und Vergleichsmiete; null, solange etwas fehlt */
  hoechstCent: number | null;
  massgeblich: "kappung" | "vergleichsmiete" | null;
  /** schon eingetragene Stufe ab oder nach Beginn der neuen Miete */
  spaetereStufe: Date | null;
}

/** Rechnet Fristen und Grenzen (Regeln 1–6); null ohne Mietstufe. */
export function pruefeVergleichsmieterhoehung(e: VergleichsmieteEingabe): VergleichsmieteErgebnis | null {
  const { fristBis, wirksamAb } = fristenNachZugang(e.zugang);
  const sortiert = sortiereStufen(e.stufen);
  const bisher = stufeAm(sortiert, vortag(wirksamAb));
  const letzte = letzteAenderung(sortiert, wirksamAb);
  if (!bisher || !letzte) return null;
  const stichtag = plusJahre(wirksamAb, -3);
  const ausgang = stufeAm(sortiert, stichtag)!;
  const anfangsmiete = sortiert[0].gueltigAb.getTime() > stichtag.getTime();
  const grenzeBp = e.gebiet.abgesenkt ? 1500 : 2000;
  const ausgenommenCent = ausgenommeneErhoehungen(sortiert, stichtag, wirksamAb);
  const kappungCent = Math.floor((ausgang.kaltmieteCent * (10_000 + grenzeBp)) / 10_000) + ausgenommenCent;
  const flaeche = e.flaecheHundertstelQm && e.flaecheHundertstelQm > 0 ? e.flaecheHundertstelQm : null;
  const basis = e.spanne ? basisQmCent(e.spanne) : null;
  const vergleich = basis && flaeche ? { qmCent: basis.qmCent, basisArt: basis.art, hoechstCent: Math.floor((basis.qmCent * flaeche) / 100) } : null;
  const zugangAb = fruehesterZugang(letzte.ab);
  return {
    fristBis,
    wirksamAb,
    bisherCent: bisher.kaltmieteCent,
    bisherQmCent: mieteJeQmCent(bisher.kaltmieteCent, flaeche),
    vorauszahlungCent: stufeAm(sortiert, wirksamAb)?.nebenkostenVorauszahlungCent ?? null,
    letzteErhoehung: letzte,
    ausgenommenSeitLetzter: ausgenommeneErhoehungen(sortiert, letzte.ab, wirksamAb) > 0,
    fruehesterZugang: zugangAb,
    zuFrueh: e.zugang.getTime() < zugangAb.getTime(),
    kappung: { grenzeBp, stichtag, anfangsmiete, ausgangCent: ausgang.kaltmieteCent, ausgenommenCent, hoechstCent: kappungCent },
    vergleich,
    fehlt: [...(flaeche ? [] : (["wohnflaeche"] as const)), ...(basis ? [] : (["vergleichsmiete"] as const))],
    hoechstCent: vergleich ? Math.min(kappungCent, vergleich.hoechstCent) : null,
    massgeblich: vergleich ? (kappungCent <= vergleich.hoechstCent ? "kappung" : "vergleichsmiete") : null,
    spaetereStufe: sortiert.find((x) => x.gueltigAb.getTime() >= wirksamAb.getTime())?.gueltigAb ?? null,
  };
}

export interface Einwand {
  feld: "zugang" | "neueMiete";
  text: string;
}

/**
 * Was einem Schreiben mit der gewünschten Miete entgegensteht. Das Schreiben nennt Wartefrist und Kappungsgrenze als
 * eingehalten; darum entsteht es nur, wenn das nach den eingetragenen Werten stimmt.
 */
export function einwaende(r: VergleichsmieteErgebnis, neuCent: number | null): Einwand[] {
  const liste: Einwand[] = [];
  if (r.zuFrueh) {
    liste.push({
      feld: "zugang",
      text: `Zu früh: Nach der ${r.letzteErhoehung.art === "beginn" ? "Miete seit Mietbeginn" : "letzten Erhöhung"} am ${formatiereDatum(r.letzteErhoehung.ab)} darf das Verlangen frühestens am ${formatiereDatum(r.fruehesterZugang)} zugehen (§ 558 Abs. 1 BGB).`,
    });
  }
  if (neuCent === null) return liste;
  if (neuCent <= r.bisherCent) liste.push({ feld: "neueMiete", text: `Die neue Kaltmiete muss über der bisherigen von ${euroText(r.bisherCent)} liegen.` });
  if (neuCent > r.kappung.hoechstCent) {
    liste.push({ feld: "neueMiete", text: `Über der Kappungsgrenze: nach den eingetragenen Werten höchstens ${euroText(r.kappung.hoechstCent)} (§ 558 Abs. 3 BGB).` });
  }
  if (r.vergleich && neuCent > r.vergleich.hoechstCent) {
    liste.push({ feld: "neueMiete", text: `Über der ortsüblichen Vergleichsmiete: nach den eingetragenen Werten höchstens ${euroText(r.vergleich.hoechstCent)} (§ 558 Abs. 1 BGB).` });
  }
  return liste;
}

/** Mietverhältnis endet vor Beginn der neuen Miete; sonst null. */
export function endeEinwand(ende: Date | null, wirksamAb: Date): string | null {
  return ende && ende.getTime() < wirksamAb.getTime() ? `Das Mietverhältnis endet am ${formatiereDatum(ende)}, also bevor die neue Miete am ${formatiereDatum(wirksamAb)} gelten würde.` : null;
}

export interface Rechenschritt {
  titel: string;
  wert: string;
  erklaerung: string;
  vorschrift: string;
}

const prozent = (bp: number) => `${bp / 100} %`;

/** Rechenweg in Worten, für Oberfläche und Schnittstelle gleich. */
export function rechenweg(r: VergleichsmieteErgebnis, zugang: Date): Rechenschritt[] {
  const k = r.kappung;
  const letzte = r.letzteErhoehung.art === "beginn" ? `Miete unverändert seit Mietbeginn am ${formatiereDatum(r.letzteErhoehung.ab)}` : `Letzte Erhöhung am ${formatiereDatum(r.letzteErhoehung.ab)}`;
  return [
    {
      titel: "Zugang frühestens",
      wert: formatiereDatum(r.fruehesterZugang),
      erklaerung: `${letzte}; ein Jahr danach darf das Verlangen zugehen, und bei Beginn der neuen Miete müssen 15 Monate vergangen sein. Erhöhungen wegen Modernisierung oder Betriebskosten zählen nicht.`,
      vorschrift: "§ 558 Abs. 1 BGB",
    },
    {
      titel: "Zustimmungsfrist",
      wert: `bis ${formatiereDatum(r.fristBis)}`,
      erklaerung: `Bei Zugang am ${formatiereDatum(zugang)} bis zum Ablauf des zweiten Kalendermonats danach.`,
      vorschrift: "§ 558b Abs. 2 BGB",
    },
    {
      titel: "Neue Miete gilt",
      wert: `ab ${formatiereDatum(r.wirksamAb)}`,
      erklaerung: "Mit Beginn des dritten Kalendermonats nach dem Zugang, soweit der Mieter zustimmt.",
      vorschrift: "§ 558b Abs. 1 BGB",
    },
    {
      titel: `Kappungsgrenze ${prozent(k.grenzeBp)}`,
      wert: `höchstens ${euroText(k.hoechstCent)}`,
      erklaerung: `${k.anfangsmiete ? "Anfangsmiete (das Mietverhältnis ist dann noch keine drei Jahre alt)" : `Kaltmiete am ${formatiereDatum(k.stichtag)}, drei Jahre vor Beginn der neuen Miete`}: ${euroText(k.ausgangCent)}; plus ${prozent(k.grenzeBp)}${k.ausgenommenCent > 0 ? `; dazu ${euroText(k.ausgenommenCent)} aus Erhöhungen wegen Modernisierung oder Betriebskosten, die nicht mitzählen` : ""}.`,
      vorschrift: "§ 558 Abs. 3 BGB",
    },
    r.vergleich
      ? {
          titel: "Ortsübliche Vergleichsmiete",
          wert: `höchstens ${euroText(r.vergleich.hoechstCent)}`,
          erklaerung: `${euroText(r.vergleich.qmCent)} je m² × Wohnfläche, gerechnet mit dem ${r.vergleich.basisArt === "mittelwert" ? "eingetragenen Mittelwert" : "oberen Wert der eingetragenen Spanne (ohne Mittelwert; die Vergleichsmiete dieser Wohnung kann niedriger liegen)"}.`,
          vorschrift: "§ 558 Abs. 1, 2 BGB",
        }
      : {
          titel: "Ortsübliche Vergleichsmiete",
          wert: "nicht prüfbar",
          erklaerung: `Es fehlt: ${r.fehlt.map((f) => FEHLT_TEXT[f]).join(" und ")}. Die App schätzt nichts.`,
          vorschrift: "§ 558 Abs. 1, 2 BGB",
        },
  ];
}

export const FEHLT_TEXT: Record<"wohnflaeche" | "vergleichsmiete", string> = {
  wohnflaeche: "die Wohnfläche der Einheit",
  vergleichsmiete: "die ortsübliche Vergleichsmiete je m²",
};
