// Nutzung einer Einheit (Paket „Häuser“): vermietet, selbst genutzt oder leer – zu einem Stichtag und als
// Tage je Kalenderjahr. Mietverhältnisse und Selbstnutzungen sind Zeiträume (Beginn und Ende zählen mit, leeres
// Ende = offen) und überschneiden sich je Einheit nicht (Prüfung in den Diensten). Reine Funktionen.

import { TAG_MS, tageImJahr } from "./datum";
import { aktuelles, type Zeitraum } from "./zeitraum";

export const EINHEIT_ARTEN = ["WOHNUNG", "HAUS", "STELLPLATZ"] as const;
export type EinheitArt = (typeof EINHEIT_ARTEN)[number];

/** Bezeichnung je Art; neutral (alle Arten) heißt es „Einheit“. */
export const EINHEIT_ART_TEXT: Record<EinheitArt, string> = {
  WOHNUNG: "Wohnung",
  HAUS: "Haus",
  STELLPLATZ: "Stellplatz",
};

/** Mehrzahl je Art. */
export const EINHEIT_ART_MEHRZAHL: Record<EinheitArt, string> = {
  WOHNUNG: "Wohnungen",
  HAUS: "Häuser",
  STELLPLATZ: "Stellplätze",
};

/** Mit Artikel im Nominativ: „die Wohnung“, „das Haus“, „der Stellplatz“. */
export const EINHEIT_ART_ARTIKEL: Record<EinheitArt, string> = {
  WOHNUNG: "die Wohnung",
  HAUS: "das Haus",
  STELLPLATZ: "der Stellplatz",
};

/**
 * Wort für die Mietsache in Schreiben an Mieter (Paket „nachzug2“), je Art in der nötigen Form. Eine Stelle für alle
 * Schreiben (Nebenkosten, Zahlungserinnerung, Mahnung, Kaution); der Mietvertrag hat seinen eigenen Wortlaut.
 * - `akkusativ`: „die Wohnung“, „das Haus“, „den Stellplatz“
 * - `genitiv`: „der Wohnung“, „des Hauses“, „des Stellplatzes“
 * - `ihr`: „Ihrer Wohnung“, „Ihres Hauses“, „Ihres Stellplatzes“ (Genitiv/Dativ mit „Ihr“)
 * - `wohnflaeche` (Bezug von „Wohnfläche …“): „Ihrer Wohnung“, „Ihres Hauses“; beim Stellplatz, der keine Wohnfläche
 *   hat, neutral „der Mietsache“
 * Unbekannte Werte (sollte es nicht geben) gelten als Wohnung.
 */
const MIETSACHE_WORT: Record<EinheitArt, Record<"akkusativ" | "genitiv" | "ihr" | "wohnflaeche", string>> = {
  WOHNUNG: { akkusativ: "die Wohnung", genitiv: "der Wohnung", ihr: "Ihrer Wohnung", wohnflaeche: "Ihrer Wohnung" },
  HAUS: { akkusativ: "das Haus", genitiv: "des Hauses", ihr: "Ihres Hauses", wohnflaeche: "Ihres Hauses" },
  STELLPLATZ: { akkusativ: "den Stellplatz", genitiv: "des Stellplatzes", ihr: "Ihres Stellplatzes", wohnflaeche: "der Mietsache" },
};
export type MietsachenForm = keyof (typeof MIETSACHE_WORT)["WOHNUNG"];

export function mietsacheWort(art: string | null | undefined, form: MietsachenForm): string {
  return MIETSACHE_WORT[istEinheitArt(art) ? art : "WOHNUNG"][form];
}

export function istEinheitArt(wert: unknown): wert is EinheitArt {
  return typeof wert === "string" && (EINHEIT_ARTEN as readonly string[]).includes(wert);
}

/** Text zur Art; unbekannte Werte (sollte es nicht geben) gelten als Wohnung. */
export function einheitText(art: string | null | undefined): string {
  return istEinheitArt(art) ? EINHEIT_ART_TEXT[art] : EINHEIT_ART_TEXT.WOHNUNG;
}

export const NUTZUNGEN = ["vermietet", "selbst", "leer"] as const;
export type Nutzung = (typeof NUTZUNGEN)[number];

export const NUTZUNG_TEXT: Record<Nutzung, string> = {
  vermietet: "vermietet",
  selbst: "selbst genutzt",
  leer: "leer",
};

/**
 * Zustand einer Einheit am Stichtag: „vermietet“, wenn ein Mietverhältnis läuft; sonst „selbst“, wenn eine
 * Selbstnutzung läuft; sonst „leer“. Überschneiden sich beide doch (Altdaten), gewinnt das Mietverhältnis.
 */
export function nutzungAm(mietverhaeltnisse: readonly Zeitraum[], selbstnutzungen: readonly Zeitraum[], stichtag: Date): Nutzung {
  if (aktuelles([...mietverhaeltnisse], stichtag)) return "vermietet";
  if (aktuelles([...selbstnutzungen], stichtag)) return "selbst";
  return "leer";
}

/** Tage des Zeitraums im Kalenderjahr (Beginn und Ende zählen mit); 0, wenn er das Jahr nicht berührt. */
export function tageImJahrVon(z: Zeitraum, jahr: number): number {
  const von = Math.max(z.beginn.getTime(), Date.UTC(jahr, 0, 1));
  const bis = Math.min(z.ende === null ? Number.POSITIVE_INFINITY : z.ende.getTime(), Date.UTC(jahr, 11, 31));
  return bis < von ? 0 : Math.round((bis - von) / TAG_MS) + 1;
}

export interface JahresAnteil {
  /** Tage im Jahr ohne Selbstnutzung (vermietet oder leer) */
  tage: number;
  /** Tage selbst genutzt */
  selbstTage: number;
  /** 365 bzw. 366 */
  jahrestage: number;
}

/**
 * Aufteilung eines Kalenderjahres einer Einheit nach Tagen: selbst genutzt vs. nicht selbst genutzt (vermietet
 * oder leer). Selbstnutzungen einer Einheit überschneiden sich nicht, daher genügt die Summe.
 */
export function jahresAnteil(selbstnutzungen: readonly Zeitraum[], jahr: number): JahresAnteil {
  const jahrestage = tageImJahr(jahr);
  const selbstTage = Math.min(
    jahrestage,
    selbstnutzungen.reduce((s, z) => s + tageImJahrVon(z, jahr), 0),
  );
  return { tage: jahrestage - selbstTage, selbstTage, jahrestage };
}

/** Betrag × Tage / Jahrestage, kaufmännisch auf ganze Cent gerundet (halbe Cent vom Betrag weg). */
export function anteiligCent(betragCent: number, a: Pick<JahresAnteil, "tage" | "jahrestage">): number {
  if (a.tage >= a.jahrestage) return betragCent;
  if (a.tage <= 0) return 0;
  const vorzeichen = betragCent < 0 ? -1 : 1;
  const betrag = Math.abs(betragCent);
  return vorzeichen * Math.floor((2 * betrag * a.tage + a.jahrestage) / (2 * a.jahrestage));
}

/** „3 Wohnungen“, „1 Haus“, „2 Wohnungen · 1 Stellplatz“; ohne Einheiten „keine Einheit“. */
export function einheitenText(arten: readonly string[]): string {
  const teile = EINHEIT_ARTEN.map((art) => {
    const n = arten.filter((a) => (istEinheitArt(a) ? a : "WOHNUNG") === art).length;
    return n === 0 ? null : `${n} ${n === 1 ? EINHEIT_ART_TEXT[art] : EINHEIT_ART_MEHRZAHL[art]}`;
  }).filter((t): t is string => t !== null);
  return teile.length === 0 ? "keine Einheit" : teile.join(" · ");
}
