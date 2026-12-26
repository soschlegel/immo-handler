// Kalte Nebenkosten, Heizkosten und Haushaltsstrom aus der letzten Nebenkostenabrechnung (Paket „neuvermietung“): Vorschlag für das Angebot.
// Reine Funktionen in Cent (Server und Browser). Alle Zahlen hier sind erfunden.
//
// Regeln:
// 1. Grundlage sind die umlagefähigen Posten einer versendeten oder erledigten Nebenkostenabrechnung, je Posten mit den Kosten der EINHEIT im ganzen
//    Abrechnungszeitraum (`einheitDesPostens`, wie beim Vorschlag der neuen Vorauszahlung). So zählt eine kurze Mietzeit richtig, auch wenn
//    Heizkosten nach Gradtagen oder Verbrauch geteilt sind. Fehlen dem Posten die Angaben dazu, wird sein Betrag nach Tagen von der Mietzeit auf
//    den Zeitraum hochgerechnet und so gekennzeichnet.
// 2. Gruppen: HEIZUNG = Kostenart 4, 5, 6 (Heizung, Warmwasser, verbunden; `istHeizOderWarmwasser`); KALT = alle anderen Kostenarten 1–16, auch
//    Allgemeinstrom (11). Kostenart 17 oder keine: nur ein Vorschlag aus der Bezeichnung (Strom der Wohnung → STROM über `istWohnungsstrom`,
//    Heizung/Wärme/Warmwasser → HEIZUNG über `kostenartAusText`, sonst KALT) mit dem Vermerk „bitte prüfen“. Der Mensch kann jeden Posten
//    verschieben; seine Wahl geht immer vor.
// 3. Der Anteil des Vermieters an den CO2-Kosten wird im Verhältnis HEIZUNG der Einheit zu HEIZUNG des Mieters hochgerechnet und von HEIZUNG
//    abgezogen, höchstens bis 0. Ohne Posten in HEIZUNG wird nichts abgezogen.
// 4. Monatswert = Betrag ÷ Monate des Abrechnungszeitraums: volle Kalendermonate gezählt, sonst Tage × 12 / 365.
// 5. Vorschlag = Monatswert, auf volle Euro AUFgerundet. Eine leere Gruppe ergibt keinen Vorschlag (null), nie 0.
// 6. Nicht umlagefähige Kosten bleiben außen vor und werden nur genannt.
// 7. Posten, die heute nach einem gesetzlichen Stichtag nicht mehr umlagefähig sind (Kabelgebühren seit 01.07.2024, `heuteNichtUmlagefaehig`), stehen ohne
//    Wahl des Menschen auf OHNE: gekennzeichnet, in keiner Gruppe und in keiner Summe. Mit einer Gruppe zählen sie wieder (z. B. nur Betriebsstrom).
//
// Beispiel (Jahr 2025, volle Mietzeit): Grundsteuer 240,00 €, Müll 180,00 € → KALT 420,00 € ÷ 12 = 35,00 €; Heizung und Warmwasser 990,00 €,
// CO2-Anteil 30,00 € → 960,00 € ÷ 12 = 80,00 €; Strom Wohnungszähler 366,00 € ÷ 12 = 30,50 € → 31 €. Vorauszahlung 146 €.

import { istHeizOderWarmwasser, istKostenart, istWohnungsstrom, KOSTENART_SONSTIGE, kostenartAusText } from "@/lib/nebenkosten/kostenarten";
import { anteilCent } from "@/lib/nebenkosten/teilen";
import { einheitDesPostens, type VorschlagsPosten } from "@/lib/nebenkosten/vorauszahlung-vorschlag";

export const GRUPPEN = ["KALT", "HEIZUNG", "STROM"] as const;
export type Gruppe = (typeof GRUPPEN)[number];
export const GRUPPE_TEXT: Record<Gruppe, string> = { KALT: "Kalte Nebenkosten", HEIZUNG: "Heizung und Warmwasser", STROM: "Haushaltsstrom" };

/** Gruppe oder „nicht ansetzen“ (Regel 7) */
export type Wahl = Gruppe | "OHNE";
export const OHNE_TEXT = "Nicht ansetzen";

export interface ErmittlungsPosten extends VorschlagsPosten {
  id: string;
  /** „seit … nicht mehr umlagefähig“ (Regel 7) */
  entfaellt?: string | null;
  /** Vermerk der Abrechnung zur Aufteilung, z. B. fehlende Zwischenablesung */
  vermerk: string | null;
}

export interface ErmittlungsEingabe {
  posten: readonly ErmittlungsPosten[];
  /** Anteil des Vermieters an den CO2-Kosten im Zeitraum des Mieters */
  co2AnteilCent: number;
  /** Abrechnungszeitraum der Kosten, JJJJ-MM-TT */
  zeitraumVon: string;
  zeitraumBis: string;
  mietzeitTage: number;
}

/** Vorschlag der Gruppe (Regel 2); `sicher` nur aus der Kostenart. */
export function gruppeVorschlag(p: Pick<VorschlagsPosten, "kostenart" | "bezeichnung">): { gruppe: Gruppe; sicher: boolean } {
  if (istHeizOderWarmwasser(p.kostenart)) return { gruppe: "HEIZUNG", sicher: true };
  if (istKostenart(p.kostenart) && p.kostenart !== KOSTENART_SONSTIGE) return { gruppe: "KALT", sicher: true };
  if (istWohnungsstrom(p.kostenart, p.bezeichnung)) return { gruppe: "STROM", sicher: false };
  return { gruppe: istHeizOderWarmwasser(kostenartAusText(p.bezeichnung)) ? "HEIZUNG" : "KALT", sicher: false };
}

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const TAG = 86_400_000;

/** Monate des Zeitraums als Bruch (Regel 4), dazu die Tage. */
export function monateImZeitraum(von: string, bis: string): { zaehler: number; nenner: number; tage: number } {
  const a = tag(von);
  const b = tag(bis);
  const tage = Math.max(0, Math.round((b.getTime() - a.getTime()) / TAG) + 1);
  if (a.getUTCDate() === 1 && new Date(b.getTime() + TAG).getUTCDate() === 1) return { zaehler: (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + 1, nenner: 1, tage };
  return { zaehler: tage * 12, nenner: 365, tage };
}

export interface GruppenErgebnis {
  /** Kosten der Einheit im Zeitraum */
  zeitraumCent: number;
  /** CO2-Anteil des Vermieters, nur HEIZUNG */
  co2Cent: number;
  nettoCent: number;
  /** genauer Monatswert, kaufmännisch auf Cent */
  monatCent: number;
  /** auf volle Euro aufgerundet; null ohne Kosten */
  vorschlagCent: number | null;
}

export interface ErmittlungsZeile {
  id: string;
  bezeichnung: string;
  kostenart: number | null;
  gruppe: Wahl;
  /** Regel 7 */
  entfaellt: string | null;
  sicher: boolean;
  /** vom Menschen in eine andere Gruppe geschoben */
  verschoben: boolean;
  einheitCent: number;
  nachTagen: boolean;
  vermerk: string | null;
}

/** Regeln 1–7. `wahl`: vom Menschen gewählte Gruppe je Posten-Id. */
export function ermittleNebenkosten(e: ErmittlungsEingabe, wahl: Readonly<Record<string, Wahl>> = {}) {
  const monate = monateImZeitraum(e.zeitraumVon, e.zeitraumBis);
  const umlage = e.posten.filter((p) => p.umlagefaehig);
  const heizMieter = { cent: 0 };
  const zeilen = umlage.map((p): ErmittlungsZeile => {
    const v = gruppeVorschlag(p);
    const entfaellt = p.entfaellt ?? null;
    const vorgabe: Wahl = entfaellt ? "OHNE" : v.gruppe;
    const gruppe = wahl[p.id] ?? vorgabe;
    const { cent, nachTagen } = einheitDesPostens(p, { zeitraumTage: monate.tage, mietzeitTage: e.mietzeitTage });
    if (gruppe === "HEIZUNG") heizMieter.cent += p.betragCent;
    return { id: p.id, bezeichnung: p.bezeichnung, kostenart: p.kostenart, gruppe, entfaellt, sicher: v.sicher, verschoben: gruppe !== vorgabe, einheitCent: cent, nachTagen, vermerk: p.vermerk };
  });
  const rechne = (gruppe: Gruppe): GruppenErgebnis => {
    const zeitraumCent = zeilen.filter((z) => z.gruppe === gruppe).reduce((s, z) => s + z.einheitCent, 0);
    const co2Voll = gruppe === "HEIZUNG" && e.co2AnteilCent > 0 && heizMieter.cent > 0 && zeitraumCent > 0 ? anteilCent(e.co2AnteilCent, zeitraumCent, heizMieter.cent) : 0;
    const co2Cent = Math.min(co2Voll, Math.max(zeitraumCent, 0));
    const nettoCent = zeitraumCent - co2Cent;
    const teilbar = nettoCent > 0 && monate.zaehler > 0;
    return {
      zeitraumCent,
      co2Cent,
      nettoCent,
      monatCent: teilbar ? anteilCent(nettoCent, monate.nenner, monate.zaehler) : 0,
      vorschlagCent: teilbar ? Math.ceil((nettoCent * monate.nenner) / (monate.zaehler * 100)) * 100 : null,
    };
  };
  const gruppen: Record<Gruppe, GruppenErgebnis> = { KALT: rechne("KALT"), HEIZUNG: rechne("HEIZUNG"), STROM: rechne("STROM") };
  const vorschlaege = GRUPPEN.map((g) => gruppen[g].vorschlagCent).filter((c) => c !== null);
  return {
    zeilen,
    gruppen,
    /** Summe der Vorschläge = Vorauszahlung */
    summeCent: vorschlaege.length ? vorschlaege.reduce((s, c) => s + c, 0) : null,
    monate: monate.zaehler / monate.nenner,
    volleMonate: monate.nenner === 1,
    nichtUmlagefaehigCent: e.posten.filter((p) => !p.umlagefaehig).reduce((s, p) => s + p.betragCent, 0),
    /** Kosten der Einheit auf „nicht ansetzen“ (Regel 7) */
    ohneCent: zeilen.filter((z) => z.gruppe === "OHNE").reduce((s, z) => s + z.einheitCent, 0),
    /** CO2-Anteil, den nichts mindern konnte (kein Posten unter Heizung) */
    co2OhneHeizung: e.co2AnteilCent > 0 && gruppen.HEIZUNG.co2Cent === 0,
  };
}
export type Ermittlung = ReturnType<typeof ermittleNebenkosten>;
