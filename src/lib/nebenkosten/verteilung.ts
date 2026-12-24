// Kosten einer Einheit auf ihre Zeiträume verteilen (Paket „nebenkosten“): Mieterwechsel, Leerstand,
// Selbstnutzung. Reine Funktionen in Cent.
//
// Regeln (§ 9b HeizkostenV, nachgelesen am 22.12.2026; Entscheidung des Eigentümers: verbrauchsabhängige Kosten
// nach Zählern, ersatzweise Heizkosten nach Gradtagen, feste Kosten nach Tagen):
// 1. Die Kosten einer Einheit im Abrechnungszeitraum werden auf alle ihre Zeiträume (Mietverhältnisse, Leerstand,
//    Selbstnutzung) zugleich geteilt, damit die Summe der Teile genau den Betrag ergibt (`teileNachGewichten`).
//    Leerstand und Selbstnutzung trägt der Vermieter.
// 2. Gewichte: Tage → Tage je Zeitraum; Gradtage → Gradtag-Einheiten je Zeitraum (`zeit.ts`); Zähler → Verbrauch je
//    Mietverhältnis, Rest des Verbrauchs auf die übrigen Zeiträume nach Tagen (`verbrauch.ts`).
// 3. Fehlt bei „Zähler“ ein brauchbarer Stand, gilt der Ersatz (Heizung 4 und 6: Gradtage, sonst Tage) mit Vermerk,
//    der im Schreiben erscheint. Besteht der Zeitraum nur aus einem Mietverhältnis, braucht es keine Aufteilung.
// 4. „Ganz“: der Betrag betrifft nur das eine Mietverhältnis (z. B. eine Einzelabrechnung des Messdienstes für den
//    Nutzer); keine Aufteilung.
//
// Beispiel: Grundsteuer 365,00 € der Einheit 2025, Mieter A 01.01.–31.03. (90 Tage), Mieter B 01.04.–31.12. (275
// Tage) → A 90,00 €, B 275,00 €. Heizung 1.000,00 € ohne Zwischenablesung → nach Gradtagen A 450,00 €, B 550,00 €.

import { aufteilungVorgabe, rueckfallOhneZaehler, zaehlerArtenFuer, type Aufteilung } from "./kostenarten";
import type { Bruch } from "./schluessel";
import { teileNachGewichten } from "./teilen";
import { verbrauchIm, zaehlerGewichte, type ZaehlerMitStaenden } from "./verbrauch";
import { gradtagEinheiten, type Periode, type Zeitraum } from "./zeit";

/** Anfang des Vermerks, wenn statt der Zähler der Ersatz gilt (Regel 3). */
export const ERSATZ_VERMERK = "ohne brauchbare Zwischenablesung";

export interface ZeitTeil {
  periode: Periode;
  betragCent: number;
  /** Anteil dieses Zeitraums an der Einheit (Gewicht / Summe der Gewichte) */
  zeit: Bruch;
}

export interface ZeitAufteilung {
  /** gewünschte Art */
  gewuenscht: Aufteilung;
  /** tatsächlich angewandte Art (nach Ersatz) */
  art: Aufteilung;
  teile: ZeitTeil[];
  /** Mengeneinheit des Verbrauchs (nur „Zähler“) */
  einheit?: string | null;
  /** Vermerk für Schreiben und Verteilung, z. B. „ohne Zwischenablesung nach Gradtagen (kein Stand am 31.03.2025)“ */
  vermerk: string | null;
}

export interface AufteilungsKontext {
  zeitraum: Zeitraum;
  kostenart: number | null;
  /** verfeinert Vorgabe und Zählerarten (Regel 5 in `kostenarten.ts`) */
  bezeichnung?: string | null;
  zaehler?: readonly ZaehlerMitStaenden[];
  /** Zählerarten, wenn nicht aus der Kostenart (z. B. Schlüssel Verbrauch mit gewählter Zählerart) */
  zaehlerArten?: readonly string[];
}

function mitGewichten(betragCent: number, perioden: readonly Periode[], gewichte: number[]): ZeitTeil[] {
  const summe = gewichte.reduce((s, g) => s + g, 0);
  const betraege = teileNachGewichten(betragCent, gewichte);
  return perioden.map((p, i) => ({ periode: p, betragCent: betraege[i], zeit: { zaehler: gewichte[i], nenner: summe } }));
}

/** Teilt den Betrag der Einheit auf ihre Zeiträume (Regeln 1–3). `art` leer = Vorgabe der Kostenart. */
export function teileAufZeitraeume(
  betragCent: number,
  perioden: readonly Periode[],
  art: Aufteilung | null,
  k: AufteilungsKontext,
): ZeitAufteilung {
  const gewuenscht = art ?? aufteilungVorgabe(k.kostenart, k.bezeichnung);
  if (gewuenscht === "GANZ" || perioden.length <= 1) {
    return {
      gewuenscht,
      art: gewuenscht,
      teile: perioden.map((p) => ({ periode: p, betragCent, zeit: { zaehler: 1, nenner: 1 } })),
      vermerk: null,
    };
  }
  if (gewuenscht === "TAGE") return { gewuenscht, art: "TAGE", teile: mitGewichten(betragCent, perioden, perioden.map((p) => p.tage)), vermerk: null };
  if (gewuenscht === "GRADTAGE") {
    return { gewuenscht, art: "GRADTAGE", teile: mitGewichten(betragCent, perioden, perioden.map((p) => gradtagEinheiten(p))), vermerk: null };
  }
  const arten = k.zaehlerArten?.length ? k.zaehlerArten : zaehlerArtenFuer(k.kostenart, k.bezeichnung);
  const z = zaehlerGewichte(k.zaehler ?? [], arten, k.zeitraum, perioden);
  if (z.ok) {
    return {
      gewuenscht,
      art: "ZAEHLER",
      // Der Zeitanteil eines Mieters ist sein Verbrauch im Verhältnis zum Verbrauch der Einheit (gleicher Bruch wie die
      // Gewichte, aber in der Menge, die im Schreiben steht).
      teile: mitGewichten(betragCent, perioden, z.gewichte).map((t, i) => (z.mieter[i] === null ? t : { ...t, zeit: { zaehler: z.mieter[i]!, nenner: z.gesamt } })),
      einheit: z.einheit,
      vermerk: z.vermerke.length > 0 ? z.vermerke.join("; ") : null,
    };
  }
  const ersatz = rueckfallOhneZaehler(k.kostenart);
  const teile =
    ersatz === "GRADTAGE"
      ? mitGewichten(betragCent, perioden, perioden.map((p) => gradtagEinheiten(p)))
      : mitGewichten(betragCent, perioden, perioden.map((p) => p.tage));
  return {
    gewuenscht,
    art: ersatz,
    teile,
    vermerk: `${ERSATZ_VERMERK} ${ersatz === "GRADTAGE" ? "nach Gradtagen" : "nach Tagen"} aufgeteilt (${z.grund})`,
  };
}

/**
 * Welche Aufteilung an einem gespeicherten Posten gewollt ist (Paket „schreiben2“); null = Vorgabe der Kostenart. Gespeichert
 * ist die angewandte Art. War sie nur der Ersatz (Vermerk), bleibt „nach Zählern“ gewollt: Kommen Zählerstände später dazu,
 * gelten sie beim nächsten „Verteilung aktualisieren“. Gleicht die Art der Vorgabe, ist nichts eigens gewählt; sonst gilt sie
 * als bewusste Wahl.
 * Beispiel: Wasser, gespeichert „Tage“ mit Vermerk „ohne brauchbare Zwischenablesung …“ → null (Zähler, ersatzweise Tage);
 * Wasser, „Tage“ ohne Vermerk → „Tage“.
 */
export function gewuenschteAufteilung(p: { aufteilung: Aufteilung | null; aufteilungVermerk: string | null; kostenart: number | null; bezeichnung: string }): Aufteilung | null {
  const vorgabe = aufteilungVorgabe(p.kostenart, p.bezeichnung);
  if (p.aufteilungVermerk?.startsWith(ERSATZ_VERMERK)) return vorgabe === "ZAEHLER" || zaehlerArtenFuer(p.kostenart).length > 0 ? null : "ZAEHLER";
  return p.aufteilung === vorgabe ? null : p.aufteilung;
}

/** Verbrauch einer Einheit im Zeitraum (für den Schlüssel „Verbrauch“ im Haus), null mit Grund wenn er fehlt. */
export function verbrauchDerEinheit(zaehler: readonly ZaehlerMitStaenden[], arten: readonly string[], zeitraum: Zeitraum) {
  return verbrauchIm(zaehler, arten, zeitraum);
}
