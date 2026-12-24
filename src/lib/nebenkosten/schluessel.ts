// Umlageschlüssel der Nebenkostenabrechnung (Paket „nebenkosten“). Reine Funktionen.
//
// Stand: § 556a BGB, nachgelesen am 22.12.2026 auf gesetze-im-internet.de: ohne andere Vereinbarung nach dem Anteil
// der Wohnfläche; verbrauchs- oder verursachungsabhängige Kosten nach einem Maßstab, der dem Rechnung trägt; bei
// vermietetem Wohnungseigentum ohne andere Vereinbarung nach dem Verteilungsmaßstab der Wohnungseigentümer.
//
// Regeln:
// 1. Schlüssel: Wohnfläche (Hundertstel m²), Personen (Personen × Tage), Einheiten (je Einheit 1), Verbrauch (Zähler,
//    Tausendstel), Miteigentumsanteil (Bruch aus „125/10.000“), „laut Abrechnung der Hausverwaltung“ (der Betrag ist
//    schon der Anteil der Einheit: 1/1), direkt zugeordnet (1/1) und eigener Anteil als Bruch (Zähler/Nenner).
// 2. Ein Anteil ist ein Bruch aus ganzen Zahlen; Nenner > 0, Zähler ≥ 0. Prozent nur zur Anzeige.
// 3. Wohnfläche fehlt → kein Anteil (Hinweis „Wohnfläche fehlt“), nie still 0.
//
// Beispiel: 65,40 m² von 245,00 m² → 6540/24500 = 26,69 %; Miteigentum „125/10.000“ → 125/10000 = 1,25 %.

import { euroText } from "@/lib/geld";
import { mietsacheWort } from "@/lib/nutzung";

export const UMLAGESCHLUESSEL = [
  "WOHNFLAECHE",
  "PERSONEN",
  "EINHEITEN",
  "VERBRAUCH",
  "MITEIGENTUM",
  "HAUSVERWALTUNG",
  "DIREKT",
  "ANTEIL",
] as const;
export type Umlageschluessel = (typeof UMLAGESCHLUESSEL)[number];

export const SCHLUESSEL_TEXT: Record<Umlageschluessel, string> = {
  WOHNFLAECHE: "Wohnfläche",
  PERSONEN: "Personen",
  EINHEITEN: "Einheiten",
  VERBRAUCH: "Verbrauch",
  MITEIGENTUM: "Miteigentumsanteil",
  HAUSVERWALTUNG: "laut Abrechnung der Hausverwaltung",
  DIREKT: "direkt zugeordnet",
  ANTEIL: "eigener Anteil",
};

/**
 * Erläuterung je Schlüssel für die Aufstellung (eigener Text). Paket „nachzug2“: das Wort für die Mietsache je Art der
 * Einheit (`mietsacheWort`), sonst unverändert.
 */
export function schluesselErlaeuterung(schluessel: Umlageschluessel, art: string | null | undefined): string {
  switch (schluessel) {
    case "WOHNFLAECHE":
      // Entscheidung des Eigentümers (23.12.2026): Ein Stellplatz hat keine Wohnfläche – dort „Fläche der Mietsache“.
      return art === "STELLPLATZ"
        ? `Die Kosten werden im Verhältnis der Fläche ${mietsacheWort(art, "wohnflaeche")} zur Fläche aller beteiligten Einheiten verteilt.`
        : `Die Kosten werden im Verhältnis der Wohnfläche ${mietsacheWort(art, "wohnflaeche")} zur Wohnfläche aller beteiligten Einheiten verteilt.`;
    case "PERSONEN":
      return "Die Kosten werden nach der Zahl der Bewohner und der Tage im Abrechnungszeitraum verteilt (Personentage).";
    case "EINHEITEN":
      return "Jede beteiligte Einheit trägt den gleichen Teil.";
    case "VERBRAUCH":
      return "Die Kosten werden nach dem gemessenen Verbrauch (Zählerstände) verteilt.";
    case "MITEIGENTUM":
      return `Die Kosten werden nach dem Miteigentumsanteil ${mietsacheWort(art, "genitiv")} verteilt, wie in der Gemeinschaft der Wohnungseigentümer.`;
    case "HAUSVERWALTUNG":
      return `Der Betrag ist der Anteil ${mietsacheWort(art, "genitiv")} laut Jahresabrechnung der Hausverwaltung; diese verteilt nach den Maßstäben der Wohnungseigentümergemeinschaft.`;
    case "DIREKT":
      return "Die Kosten betreffen nur die gemietete Einheit und werden ihr ganz zugeordnet.";
    case "ANTEIL":
      return "Die Kosten werden mit dem angegebenen Bruchteil umgelegt.";
  }
}

export function istSchluessel(w: unknown): w is Umlageschluessel {
  return typeof w === "string" && (UMLAGESCHLUESSEL as readonly string[]).includes(w);
}

export interface Bruch {
  zaehler: number;
  nenner: number;
}

export const GANZ_BRUCH: Bruch = { zaehler: 1, nenner: 1 };

/** Miteigentumsanteil „125/10.000“ oder „125 / 10000“ → Bruch; null, wenn nicht lesbar. */
export function leseMiteigentum(text: string | null | undefined): Bruch | null {
  if (!text) return null;
  const m = /^\s*(\d[\d.]*)\s*\/\s*(\d[\d.]*)\s*$/.exec(text);
  if (!m) return null;
  const zaehler = Number(m[1].replace(/\./g, ""));
  const nenner = Number(m[2].replace(/\./g, ""));
  if (!Number.isSafeInteger(zaehler) || !Number.isSafeInteger(nenner) || nenner <= 0 || zaehler > nenner) return null;
  return { zaehler, nenner };
}

/** Wohnfläche (Decimal oder Text mit Punkt) → Hundertstel m²; null ohne Angabe. */
export function flaecheHundertstel(qm: { toString(): string } | number | null | undefined): number | null {
  if (qm === null || qm === undefined) return null;
  const n = Number(qm.toString());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

/** Prozent eines Bruchs mit zwei Nachkommastellen („26,69 %“). */
export function bruchProzentText(b: Bruch): string {
  if (b.nenner <= 0) return "";
  const p = (b.zaehler * 100) / b.nenner;
  return `${p.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0%`;
}

const zahl = (n: number, stellen: number) =>
  n.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

/** Auswahl der Mengeneinheit eines Postens (Paket „schreiben2“); hängt er an einem Zähler, gilt dessen Einheit. */
export const MENGEN_EINHEITEN = ["m³", "kWh", "MWh", "Einheiten", "Liter", "kg"] as const;

export interface AnteilAngaben {
  /** Einheit der Mengen („m³“, „kWh“, „Einheiten“) beim Verbrauch und beim Anteil laut Hausverwaltung */
  einheit?: string | null;
  /**
   * Der Bruch steht in natürlichen Mengen (m², m³: von Hand, REST, Hausgeldabrechnung) statt in den Gewichten der
   * Hausverteilung (Hundertstel m², Tausendstel). Seit Paket „schreiben2“ für alle Posten; nur ältere Posten aus den
   * Hauskosten tragen Gewichte (`istNatuerlich`).
   */
  natuerlich?: boolean;
}

/** Trägt ein gespeicherter Posten natürliche Mengen? Ältere Posten aus den Hauskosten (ohne Betrag der Einheit) nicht. */
export function istNatuerlich(p: { hauskostenpostenId: string | null; einheitBetragCent: number | null }): boolean {
  return p.hauskostenpostenId === null || p.einheitBetragCent !== null;
}

/** Mengen eines Anteils in natürlichen Einheiten (m², m³ …). */
export function mengenBruch(schluessel: Umlageschluessel, b: Bruch, natuerlich = false): Bruch {
  const teiler = natuerlich ? 1 : schluessel === "WOHNFLAECHE" ? 100 : schluessel === "VERBRAUCH" ? 1000 : 1;
  return { zaehler: b.zaehler / teiler, nenner: b.nenner / teiler };
}

/** Zwei Mengen mit gleich vielen Nachkommastellen (nur so viele wie nötig, höchstens drei): „12,5 von 600,0“. */
export function mengenPaar(b: Bruch, mindestStellen = 0): string {
  const noetig = (n: number) => [0, 1, 2].find((s) => Math.abs(n * 10 ** s - Math.round(n * 10 ** s)) < 1e-6) ?? 3;
  const stellen = Math.max(mindestStellen, noetig(b.zaehler), noetig(b.nenner));
  return `${zahl(b.zaehler, stellen)} von ${zahl(b.nenner, stellen)}`;
}

/** Anzeige eines Anteils je Schlüssel, z. B. „65,40 m² von 245,00 m²“, „12,5 von 600,0 m³“. */
export function anteilText(schluessel: Umlageschluessel, b: Bruch | null, a: AnteilAngaben = {}): string {
  if (!b) return "";
  const m = mengenBruch(schluessel, b, a.natuerlich);
  switch (schluessel) {
    case "WOHNFLAECHE":
      return `${zahl(m.zaehler, 2)} m² von ${zahl(m.nenner, 2)} m²`;
    case "PERSONEN":
      return `${zahl(b.zaehler, 0)} von ${zahl(b.nenner, 0)} Personentagen`;
    case "EINHEITEN":
      return `${b.zaehler} von ${b.nenner} Einheiten`;
    case "VERBRAUCH":
      return `${mengenPaar(m)}${a.einheit ? ` ${a.einheit}` : ""}`;
    case "MITEIGENTUM":
    case "ANTEIL":
      return `${zahl(b.zaehler, 0)}/${zahl(b.nenner, 0)}`;
    case "DIREKT":
      // Im Haus: Gewichte sind die Beträge je Einheit in Cent.
      return b.zaehler === b.nenner ? "" : `${euroText(b.zaehler)} von ${euroText(b.nenner)}`;
    case "HAUSVERWALTUNG":
      return b.zaehler === b.nenner ? "" : a.einheit ? `${mengenPaar(b)} ${a.einheit}` : `${zahl(b.zaehler, 0)}/${zahl(b.nenner, 0)}`;
  }
}

/**
 * Spalte „Verteilung“ im Schreiben (Paket „schreiben2“): Maßstab und Mengen in einem Text, z. B. „Wohnfläche 50,00 von
 * 1.200,00 m²“, „Miteigentumsanteil 40 von 1.000“, „Verbrauch 12,5 von 600,0 m³“, „1 von 24 Einheiten im Haus“.
 */
export function verteilungText(schluessel: Umlageschluessel, b: Bruch | null, art: string | null | undefined, a: AnteilAngaben = {}): string {
  const m = b && !(b.zaehler === b.nenner && b.nenner === 1) ? mengenBruch(schluessel, b, a.natuerlich) : null;
  const mitEinheit = a.einheit ? ` ${a.einheit}` : "";
  switch (schluessel) {
    case "WOHNFLAECHE":
      return `${art === "STELLPLATZ" ? "Fläche" : "Wohnfläche"}${m ? ` ${mengenPaar(m, 2)} m²` : ""}`;
    case "PERSONEN":
      return m ? `${mengenPaar(m)} Personentagen` : "Personen";
    case "EINHEITEN":
      return m ? `${mengenPaar(m)} Einheiten im Haus` : "Einheiten im Haus";
    case "VERBRAUCH":
      return `Verbrauch${m ? ` ${mengenPaar(m)}${mitEinheit}` : ""}`;
    case "MITEIGENTUM":
      return `Miteigentumsanteil${m ? ` ${mengenPaar(m)}` : ""}`;
    case "ANTEIL":
      return `Anteil${m ? ` ${mengenPaar(m)}` : ""}`;
    case "DIREKT":
      // Im Haus sind die Gewichte Beträge je Einheit in Cent; sie stehen schon in der Spalte daneben.
      return m && b!.zaehler !== b!.nenner ? "Einzelbetrag laut Abrechnung je Einheit" : "direkt zugeordnet";
    case "HAUSVERWALTUNG":
      return `laut Hausverwaltung${m && b!.zaehler !== b!.nenner ? `: ${mengenPaar(m)}${mitEinheit}` : ""}`;
  }
}
