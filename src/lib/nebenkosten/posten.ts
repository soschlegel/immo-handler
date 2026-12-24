// Posten einer Nebenkostenabrechnung aus einer Kostenquelle (Paket „nebenkosten“): Anteil eines Mietverhältnisses
// an den Kosten seiner Einheit. Reine Funktionen in Cent.
//
// Regeln:
// 1. Eine Kostenquelle nennt den Betrag der Einheit im Abrechnungszeitraum (Posten der Hausgeldabrechnung, Buchung,
//    Anteil an den Hauskosten oder eigene Angabe: Gesamtbetrag × Anteil), dazu Kostenart, Schlüssel und
//    Gesamtbetrag der Abrechnungseinheit (Haus bzw. WEG; ohne Angabe der Betrag der Einheit).
// 2. Der Teil des Mietverhältnisses entsteht über `teileAufZeitraeume` (alle Zeiträume der Einheit zugleich, Summe
//    genau). Liegt das Mietverhältnis nicht im Zeitraum, gibt es keinen Posten.
// 3. Der Freitext-Schlüssel älterer Posten wird aus dem Schlüssel gesetzt, damit ältere Anzeigen ihn weiter zeigen.
//
// Beispiel: Gebäudeversicherung 480,00 € (Buchung am Haus, Fall Einfamilienhaus), Mieter ab 01.04.2025 →
// 480,00 € × 275/365 Tage = 361,64 €; die übrigen 118,36 € trägt der Vermieter (Leerstand).

import type { Aufteilung } from "./kostenarten";
import { SCHLUESSEL_TEXT, type Bruch, type Umlageschluessel } from "./schluessel";
import { teileAufZeitraeume, type AufteilungsKontext } from "./verteilung";
import type { Periode } from "./zeit";

export interface Kostenquelle {
  bezeichnung: string;
  kostenart: number | null;
  /** Betrag der Einheit im Abrechnungszeitraum */
  betragEinheitCent: number;
  /** Gesamtbetrag der Abrechnungseinheit (Haus, WEG); null = Betrag der Einheit */
  gesamtbetragCent: number | null;
  anteil: Bruch | null;
  /** Einheit der Mengen im Anteil, z. B. „m³“ */
  mengenEinheit?: string | null;
  umlageschluessel: Umlageschluessel;
  /** null = Vorgabe der Kostenart */
  aufteilung: Aufteilung | null;
}

export interface MieterPosten {
  bezeichnung: string;
  betragCent: number;
  umlagefaehig: true;
  schluessel: string;
  kostenart: number | null;
  umlageschluessel: Umlageschluessel;
  gesamtbetragCent: number;
  /** Betrag der Einheit im ganzen Abrechnungszeitraum */
  einheitBetragCent: number;
  anteil: Bruch;
  mengenEinheit: string | null;
  aufteilung: Aufteilung;
  zeit: Bruch;
  /** Einheit des Verbrauchs im Zeitanteil (nur nach Zählern) */
  zeitEinheit: string | null;
  aufteilungVermerk: string | null;
}

/** Posten des Mietverhältnisses `mietverhaeltnisId` aus einer Kostenquelle (Regeln 1–3); null außerhalb der Mietzeit. */
export function postenFuerMieter(
  q: Kostenquelle,
  perioden: readonly Periode[],
  mietverhaeltnisId: string,
  k: AufteilungsKontext,
): MieterPosten | null {
  const a = teileAufZeitraeume(q.betragEinheitCent, perioden, q.aufteilung, { bezeichnung: q.bezeichnung, ...k });
  const teil = a.teile.find((t) => t.periode.mietverhaeltnisId === mietverhaeltnisId);
  if (!teil) return null;
  return {
    bezeichnung: q.bezeichnung,
    betragCent: teil.betragCent,
    umlagefaehig: true,
    schluessel: SCHLUESSEL_TEXT[q.umlageschluessel],
    kostenart: q.kostenart,
    umlageschluessel: q.umlageschluessel,
    gesamtbetragCent: q.gesamtbetragCent ?? q.betragEinheitCent,
    einheitBetragCent: q.betragEinheitCent,
    anteil: q.anteil ?? { zaehler: 1, nenner: 1 },
    mengenEinheit: q.mengenEinheit ?? null,
    aufteilung: a.art,
    zeit: teil.zeit,
    zeitEinheit: a.einheit ?? null,
    aufteilungVermerk: a.vermerk,
  };
}
