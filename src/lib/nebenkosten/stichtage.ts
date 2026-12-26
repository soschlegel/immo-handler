// Stichtagsprüfungen der Nebenkostenabrechnung (Paket „stichtage“): Kosten, die nur bis zu einem gesetzlichen Stichtag umlagefähig
// sind. Reine Funktionen und eine Tabelle; ein weiterer Stichtag dieser Art ist nur ein Eintrag in `STICHTAGE`.
//
// Regeln:
// 1. Geprüft wird jeder umlagefähige Posten mit einer Kostenart der Tabelle; ohne Kostenart zählt der Vorschlag aus der Bezeichnung
//    (`kostenartAusText`, wie beim Übernehmen aus der Hausgeldabrechnung).
// 2. Maßgeblich ist der Zeitraum, für den der Posten jemanden belastet: bei der Nebenkostenabrechnung ihr eigener Zeitraum (die
//    Mietzeit), bei Hausgeldabrechnung und Hauskosten deren Zeitraum. Endet er am letzten Tag oder früher, gibt es keinen Hinweis;
//    beginnt er danach, ist der Posten ganz betroffen; sonst liegt der Stichtag darin.
// 3. Liegt der Stichtag darin, schlägt die App die Aufteilung nach Tagen vor: Betrag × Tage bis zum letzten Tag ÷ Tage der Mietzeit.
//    Nur ein Vorschlag: Enthält der Betrag schon nur Gebühren bis zum Stichtag, wäre er falsch – dann bestätigt der Mensch den Betrag.
// 4. Nichts ändert sich ohne Klick. Ein bestätigter oder aufgeteilter Posten hat keinen Hinweis mehr; eine Bestätigung an der Quelle
//    (Hausgeldabrechnung, Hauskosten) gilt auch für die daraus entstandenen Posten.
//
// Beispiel (Schaltjahr): Kabelgebühr 183,00 €, Mietzeit 01.01.–31.12.2024 → 182 von 366 Tagen → 91,00 € umlagefähig.

import { formatiereDatum, plusTage } from "@/lib/datum";
import { kostenartAusText } from "./kostenarten";
import { VERSENDET_ZUSATZ } from "./pflichtangaben";
import type { Bruch } from "./schluessel";
import { ganz } from "./einheit-betrag";
import { anteilCent } from "./teilen";
import { tage, type Zeitraum } from "./zeit";

export interface Stichtagsregel {
  /** wird gespeichert (`stichtagBestaetigt`), nie umbenennen */
  id: string;
  kostenarten: readonly number[];
  /** letzter Tag, für den die Kosten umlagefähig sind */
  letzterTag: Date;
  /** Was seitdem gilt, ein Satz ohne Fundstelle */
  danach: string;
  /** kurz am Posten */
  kurz: string;
  /** Knopf und Erklärung der Bestätigung „der Betrag ist umlagefähig“ */
  bestaetigen: string;
  bestaetigenText: string;
  fundstelle: string;
  quelle: string;
  gelesenAm: string;
  /** Artikel im Wissen */
  wissen: string;
}

export const STICHTAGE: readonly Stichtagsregel[] = [
  {
    // § 2 Satz 1 Nr. 15 BetrKV: Buchst. a und b nennen Nutzungsentgelt, Urheberrechtsgebühren und Grundgebühren für Breitbandanschlüsse nur
    // „bis zum 30. Juni 2024“; ohne Ende bleiben Betriebsstrom, bei Buchst. a die Prüfung der Betriebsbereitschaft, bei Buchst. c das Bereitstellungsentgelt
    // nach § 72 Abs. 1 TKG. Satz 2: Für Anlagen, die ab dem 01.12.2021 errichtet wurden, gelten a und b gar nicht (Baujahr der
    // Anlage kennt die App nicht).
    id: "kabel-2024",
    kostenarten: [15],
    letzterTag: new Date("2024-06-30T00:00:00.000Z"),
    danach: "Kabel-/Breitbandgebühren sind seit dem 1. Juli 2024 nicht mehr umlagefähig; umlagefähig bleiben Betriebsstrom, bei Gemeinschaftsantennen die regelmäßige Prüfung und ggf. ein Glasfaser-Bereitstellungsentgelt",
    kurz: "Kabel-/Breitbandgebühren sind nur bis 30.06.2024 umlagefähig",
    bestaetigen: "Betrag ist umlagefähig",
    bestaetigenText: "Bestätigen Sie das nur, wenn der Betrag allein aus Betriebsstrom, der regelmäßigen Prüfung einer Gemeinschaftsantenne, einem Glasfaser-Bereitstellungsentgelt (§ 72 TKG) oder Gebühren für die Zeit bis zum 30.06.2024 besteht.",
    fundstelle: "§ 2 Satz 1 Nr. 15 BetrKV",
    quelle: "https://www.gesetze-im-internet.de/betrkv/__2.html",
    gelesenAm: "2026-12-26",
    wissen: "/wissen/kabel-und-glasfaser",
  },
];

export function stichtagsregel(id: string): Stichtagsregel | null {
  return STICHTAGE.find((r) => r.id === id) ?? null;
}

/** Regeln, die für einen Posten überhaupt in Frage kommen (Regel 1). */
export function regelnFuer(p: { kostenart: number | null; bezeichnung: string }): Stichtagsregel[] {
  const nr = p.kostenart ?? kostenartAusText(p.bezeichnung);
  return nr === null ? [] : STICHTAGE.filter((r) => r.kostenarten.includes(nr));
}

/**
 * Kosten eines Postens, die HEUTE nicht mehr umlagefähig sind (Paket „co2angaben“, für künftige Vorauszahlungen); null = keine. Eine Bestätigung zählt nur,
 * wenn der ganze Zeitraum nach dem Stichtag liegt: Davor kann sie auch Gebühren aus der alten Zeit meinen.
 */
export function heuteNichtUmlagefaehig(p: { kostenart: number | null; bezeichnung: string }, fund: Pick<StichtagsFund, "regel" | "lage" | "stand"> | undefined, heute: Date): Stichtagsregel | null {
  const bestaetigt = (r: Stichtagsregel) => fund?.regel === r.id && fund.lage === "danach" && (fund.stand === "bestaetigt" || fund.stand === "quelle");
  return regelnFuer(p).find((r) => heute.getTime() > r.letzterTag.getTime() && !bestaetigt(r)) ?? null;
}

/** „seit 01.07.2024 nicht mehr umlagefähig“ */
export function seitVermerk(r: Pick<Stichtagsregel, "letzterTag">): string {
  return `seit ${formatiereDatum(plusTage(r.letzterTag, 1))} nicht mehr umlagefähig`;
}

export type StichtagsLage = "davor" | "darin" | "danach";

/** Regel 2. */
export function stichtagsLage(z: Zeitraum, letzterTag: Date): StichtagsLage {
  if (z.bis.getTime() <= letzterTag.getTime()) return "davor";
  return z.von.getTime() > letzterTag.getTime() ? "danach" : "darin";
}

export interface StichtagsPosten {
  id: string;
  bezeichnung: string;
  kostenart: number | null;
  umlagefaehig: boolean;
  stichtagBestaetigt: readonly string[];
  umlagefaehigBis?: Date | null;
  /** Bestätigungen an der Quelle (Regel 4) */
  quelleBestaetigt?: readonly string[];
}

export type StichtagsStand = "offen" | "bestaetigt" | "quelle" | "aufgeteilt";

export interface StichtagsFund {
  postenId: string;
  bezeichnung: string;
  regel: string;
  lage: "darin" | "danach";
  /** nur „offen“ ist ein Hinweis; die anderen sagen, wie der Mensch entschieden hat */
  stand: StichtagsStand;
  kurz: string;
  /** ganzer Hinweis mit Fundstelle, beginnt mit der Bezeichnung des Postens */
  text: string;
}

function hinweisText(p: StichtagsPosten, r: Stichtagsregel, lage: "darin" | "danach"): string {
  const kopf = `${p.bezeichnung}: ${r.danach} (${r.fundstelle}).`;
  return lage === "darin" ? `${kopf} Der Zeitraum reicht über den ${formatiereDatum(r.letzterTag)} hinaus: Umlagefähig ist nur der Teil bis zu diesem Tag.` : kopf;
}

/** Betroffene Posten eines Zeitraums, auch schon entschiedene (Regeln 1, 2 und 4). */
export function stichtagsFunde(posten: readonly StichtagsPosten[], zeitraum: Zeitraum): StichtagsFund[] {
  return posten
    .filter((p) => p.umlagefaehig)
    .flatMap((p) =>
      regelnFuer(p).flatMap((r): StichtagsFund[] => {
        const lage = stichtagsLage(zeitraum, r.letzterTag);
        if (lage === "davor") return [];
        const stand: StichtagsStand = p.stichtagBestaetigt.includes(r.id)
          ? "bestaetigt"
          : p.quelleBestaetigt?.includes(r.id)
            ? "quelle"
            : p.umlagefaehigBis && p.umlagefaehigBis.getTime() <= r.letzterTag.getTime()
              ? "aufgeteilt"
              : "offen";
        return [{ postenId: p.id, bezeichnung: p.bezeichnung, regel: r.id, lage, stand, kurz: r.kurz, text: hinweisText(p, r, lage) }];
      }),
    );
}

/** Hinweis an einer versendeten oder erledigten Abrechnung: Sie bleibt, wie sie ist. */
export function hinweisVersendet(f: Pick<StichtagsFund, "text">): string {
  return `${f.text} ${VERSENDET_ZUSATZ}`;
}

/** Vermerk im Schreiben und in der Verteilung an einem aufgeteilten Posten. */
export function grenzVermerk(bis: Date | null | undefined): string | null {
  return bis ? `Kosten nur bis zum ${formatiereDatum(bis)} angesetzt, danach nicht mehr umlagefähig` : null;
}

export interface Begrenzung {
  /** Tage der Mietzeit bis zum letzten Tag und Tage der Mietzeit */
  tageBis: number;
  tageGesamt: number;
}

/** Tage der Mietzeit bis zum Stichtag; null, wenn sie ganz davor liegt (nichts zu begrenzen). */
export function begrenzung(mietzeit: Zeitraum, bis: Date): Begrenzung | null {
  if (stichtagsLage(mietzeit, bis) === "davor") return null;
  return { tageBis: tage({ von: mietzeit.von, bis }), tageGesamt: tage(mietzeit) };
}

/**
 * Begrenzt den Teil eines Mieters auf die Zeit bis zum Stichtag (Regel 3). Der Zeitanteil wird so gekürzt, dass „So gerechnet“ weiter
 * aufgeht: aus 366/366 Tagen werden 182/366, aus 275/366 (ab 01.04.) 91/366. Gerechnet wird vom Betrag der Einheit, einmal gerundet.
 */
export function begrenze<T extends { betragCent: number; einheitBetragCent: number; zeit: Bruch; lohnanteilCent?: number | null }>(t: T, mietzeit: Zeitraum, bis: Date): T {
  const g = begrenzung(mietzeit, bis);
  if (!g) return t;
  const { zaehler, nenner } = t.zeit;
  const zeit: Bruch =
    zaehler === nenner
      ? { zaehler: g.tageBis, nenner: g.tageGesamt }
      : Number.isInteger(zaehler / g.tageGesamt)
        ? { zaehler: (zaehler / g.tageGesamt) * g.tageBis, nenner }
        : { zaehler: zaehler * g.tageBis, nenner: nenner * g.tageGesamt };
  return {
    ...t,
    zeit,
    betragCent: anteilCent(t.einheitBetragCent, ganz(zeit.zaehler), ganz(zeit.nenner)),
    ...(typeof t.lohnanteilCent === "number" ? { lohnanteilCent: anteilCent(t.lohnanteilCent, g.tageBis, g.tageGesamt) } : {}),
  };
}
