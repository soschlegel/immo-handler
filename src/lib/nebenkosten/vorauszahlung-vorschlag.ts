// Vorschlag der neuen monatlichen Vorauszahlung nach einer Nebenkostenabrechnung (Paket „schreiben“, ersetzt die
// Hochrechnung nach Tagen aus dem Paket „nebenkosten“). Reine Funktionen in Cent.
//
// Rechtsstand (nachgelesen am 23.12.2026 auf gesetze-im-internet.de, § 560 Abs. 4 BGB): Nach einer Abrechnung kann
// jede Vertragspartei durch Erklärung in Textform eine Anpassung der Vorauszahlungen auf eine angemessene Höhe
// vornehmen. Die App rechnet nur einen Vorschlag; eine Mietstufe entsteht erst auf Knopfdruck, das Schreiben nennt den
// Betrag nur, wenn der Anwender den Absatz wählt.
//
// Regeln:
// 1. Grundlage sind die Jahreskosten der Einheit: je umlagefähigem Posten die Kosten der Einheit im ganzen
//    Abrechnungszeitraum, vor der Aufteilung auf Mietzeiten (Leerstand und andere Mieter eingeschlossen). Eine
//    Hochrechnung der Kosten des Mieters nach Tagen wäre falsch, wenn Heizkosten nach Gradtagen oder Verbrauch geteilt
//    sind (Mietzeit nur im Winter → zu hoch, nur im Sommer → zu niedrig).
// 2. Kosten der Einheit je Posten: Gesamtbetrag × Anteil der Einheit, wenn das zum Betrag des Mieters passt
//    (Betrag = Einheit × Zeitanteil, höchstens 2 Cent Rundung); sonst Betrag ÷ Zeitanteil; ohne Zeitanteil (freie oder
//    ältere Posten) der Betrag nach Tagen hochgerechnet (Tage des Zeitraums ÷ Tage der Mietzeit) – solche Posten nennt
//    „So gerechnet“ ausdrücklich (Ersatzweg mit Vermerk).
// 3. Der Anteil des Vermieters an den CO2-Kosten wird im Verhältnis der Heizkosten (Kostenart 4–6) der Einheit zu
//    denen des Mieters hochgerechnet und abgezogen; ohne Heizkosten-Posten unverändert.
// 4. Vorschlag = Jahreskosten ÷ 12, kaufmännisch auf volle Euro (wie bisher). Keine Kosten → kein Vorschlag.
// 5. Kein Vorschlag, sobald am Mietverhältnis ein Ende eingetragen ist (Entscheidung des Eigentümers, Paket
//    „einstieg2“): beendet (Ende im Abrechnungszeitraum oder vor heute) ebenso wie gekündigt mit Ende in der Zukunft.
//    Beispiel heute 23.12.2026: Ende 30.04.2025 → „beendet“; Ende 31.03.2027 → „endet am 31.03.2027“; ohne Ende →
//    Vorschlag.
//
// Beispiel (Ulmenstraße OG, Mieterin ab 01.05.): Einheit 284,80 + 273,33 + 240,00 + 307,20 + 67,20 + 640,00 =
// 1.812,53 € → ÷ 12 = 151,04 € → Vorschlag 151 € (die Hochrechnung nach Tagen ergab 135 €).

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { istHeizOderWarmwasser } from "./kostenarten";
import type { Bruch } from "./schluessel";
import { anteilCent } from "./teilen";

export interface VorschlagsPosten {
  bezeichnung: string;
  umlagefaehig: boolean;
  kostenart: number | null;
  /** Betrag des Mieters */
  betragCent: number;
  gesamtbetragCent: number | null;
  /** Anteil der Einheit am Gesamtbetrag */
  anteil: Bruch | null;
  /** Anteil der Mietzeit an der Einheit */
  zeit: Bruch | null;
}

export interface VorschlagsEingabe {
  posten: readonly VorschlagsPosten[];
  /** Anteil des Vermieters an den CO2-Kosten im Zeitraum des Mieters */
  co2AnteilCent: number;
  zeitraumTage: number;
  mietzeitTage: number;
}

export interface NeueVorauszahlung {
  /** Monatsbetrag in Cent, auf volle Euro */
  monatCent: number;
  /** Jahreskosten der Einheit nach CO2-Abzug in Cent */
  jahrCent: number;
  /** Jahreskosten der Einheit vor CO2-Abzug */
  einheitCent: number;
  /** hochgerechneter CO2-Anteil des Vermieters */
  co2JahrCent: number;
  /** Posten ohne Zeitanteil, nach Tagen hochgerechnet (Regel 2) */
  nachTagen: string[];
  /** „So gerechnet“ */
  soGerechnet: string;
}

// Brüche können Dezimalzahlen sein (Anteile aus der Hausgeldabrechnung): auf Tausendstel gerundet ganzzahlig machen.
const ganz = (x: number) => Math.round(x * 1000);

function einheitDesPostens(p: VorschlagsPosten, e: Pick<VorschlagsEingabe, "zeitraumTage" | "mietzeitTage">): { cent: number; nachTagen: boolean } {
  const zeitOk = p.zeit && p.zeit.nenner > 0 && p.zeit.zaehler > 0;
  if (p.gesamtbetragCent !== null && p.anteil && p.anteil.nenner > 0) {
    const einheit = anteilCent(p.gesamtbetragCent, ganz(p.anteil.zaehler), ganz(p.anteil.nenner));
    const passt = !zeitOk || Math.abs(anteilCent(einheit, ganz(p.zeit!.zaehler), ganz(p.zeit!.nenner)) - p.betragCent) <= 2;
    // Ohne Zeitanteil ist offen, ob der Betrag schon der des Mieters ist: dann Ersatzweg unten.
    if (p.zeit && passt) return { cent: einheit, nachTagen: false };
  }
  if (zeitOk) return { cent: anteilCent(p.betragCent, ganz(p.zeit!.nenner), ganz(p.zeit!.zaehler)), nachTagen: false };
  if (p.zeit && p.zeit.zaehler === 0) return { cent: p.betragCent, nachTagen: false };
  if (e.mietzeitTage <= 0 || e.zeitraumTage <= 0) return { cent: p.betragCent, nachTagen: true };
  return { cent: anteilCent(p.betragCent, e.zeitraumTage, e.mietzeitTage), nachTagen: e.zeitraumTage !== e.mietzeitTage };
}

/** Regeln 1–4; null ohne Kosten. */
export function neueVorauszahlung(e: VorschlagsEingabe): NeueVorauszahlung | null {
  const posten = e.posten.filter((p) => p.umlagefaehig);
  let einheitCent = 0;
  let heizEinheit = 0;
  let heizMieter = 0;
  const nachTagen: string[] = [];
  for (const p of posten) {
    const r = einheitDesPostens(p, e);
    einheitCent += r.cent;
    if (r.nachTagen) nachTagen.push(p.bezeichnung);
    if (istHeizOderWarmwasser(p.kostenart)) {
      heizEinheit += r.cent;
      heizMieter += p.betragCent;
    }
  }
  const co2JahrCent = e.co2AnteilCent > 0 ? (heizMieter > 0 ? anteilCent(e.co2AnteilCent, heizEinheit, heizMieter) : e.co2AnteilCent) : 0;
  const jahrCent = einheitCent - co2JahrCent;
  if (jahrCent <= 0) return null;
  const monatEuro = anteilCent(jahrCent, 1, 1200);
  const teile = [
    `Jahreskosten der Einheit ${euroText(einheitCent)} (Kosten der Einheit im ganzen Abrechnungszeitraum, vor der Aufteilung auf Mietzeiten)`,
    co2JahrCent > 0 ? `− CO2-Anteil des Vermieters aufs Jahr ${euroText(co2JahrCent)} = ${euroText(jahrCent)}` : null,
    `÷ 12 = ${euroText(anteilCent(jahrCent, 1, 12))} im Monat, auf volle Euro gerundet: ${euroText(monatEuro * 100)}.`,
    nachTagen.length ? `Ohne Angaben zur Aufteilung nach Tagen hochgerechnet: ${nachTagen.join(", ")}.` : null,
  ].filter(Boolean);
  return { monatCent: monatEuro * 100, jahrCent, einheitCent, co2JahrCent, nachTagen, soGerechnet: teile.join(" ") };
}

export const MELDUNG_VORSCHLAG_BEENDET = "Das Mietverhältnis ist beendet; eine neue Vorauszahlung gibt es nicht.";

/** Grund bei eingetragenem Ende in der Zukunft (gekündigt). */
export function meldungVorschlagEndet(ende: Date): string {
  return `Das Mietverhältnis endet am ${formatiereDatum(ende)}; eine neue Vorauszahlung schlägt die App nicht mehr vor.`;
}

/** Regel 5: Grund, warum es keinen Vorschlag gibt (Ende eingetragen), sonst null. */
export function vorschlagEntfaellt(ende: Date | null, zeitraumBis: Date, heute: Date): string | null {
  if (ende === null) return null;
  return ende.getTime() <= zeitraumBis.getTime() || ende.getTime() < heute.getTime() ? MELDUNG_VORSCHLAG_BEENDET : meldungVorschlagEndet(ende);
}
