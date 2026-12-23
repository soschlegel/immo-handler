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

/** Anzeige eines Anteils je Schlüssel, z. B. „65,40 m² von 245,00 m²“. */
export function anteilText(schluessel: Umlageschluessel, b: Bruch | null): string {
  if (!b) return "";
  switch (schluessel) {
    case "WOHNFLAECHE":
      return `${zahl(b.zaehler / 100, 2)} m² von ${zahl(b.nenner / 100, 2)} m²`;
    case "PERSONEN":
      return `${zahl(b.zaehler, 0)} von ${zahl(b.nenner, 0)} Personentagen`;
    case "EINHEITEN":
      return `${b.zaehler} von ${b.nenner} Einheiten`;
    case "VERBRAUCH":
      return `${zahl(b.zaehler / 1000, 3)} von ${zahl(b.nenner / 1000, 3)} (Verbrauch)`;
    case "MITEIGENTUM":
    case "ANTEIL":
      return `${zahl(b.zaehler, 0)}/${zahl(b.nenner, 0)}`;
    case "DIREKT":
      // Im Haus: Gewichte sind die Beträge je Einheit in Cent.
      return b.zaehler === b.nenner ? "" : `${euroText(b.zaehler)} von ${euroText(b.nenner)}`;
    case "HAUSVERWALTUNG":
      return b.zaehler === b.nenner ? "" : `${zahl(b.zaehler, 0)}/${zahl(b.nenner, 0)}`;
  }
}
