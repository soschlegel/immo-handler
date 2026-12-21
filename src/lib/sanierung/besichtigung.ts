// Besichtigung eines Kaufkandidaten (Paket „kauf3“): Standardfragen als Daten und der Inhalt eines Entwurfs als
// geprüftes JSON (Muster Übergabeprotokoll: Positionen und Fragen sind Inhalt des Entwurfs).
//
// Regeln:
// - Positionen je Bauteil der Sanierungsliste: schneller Zustand (wie in „Zustand und Sanierung“), Notiz, Fotos
//   (Dokument-Ids der Kategorie FOTO am Objekt, ohne Fremdschlüssel; gelöschte fallen beim Lesen weg).
// - Fragen: die Standardfragen (Schlüssel) und eigene (ohne Schlüssel) mit Antwort.
// - Abschließen überträgt – je Bauteil abwählbar – Zustände außer „unbekannt“ in „Zustand und Sanierung“.

import { z } from "zod";
import { BAUTEIL_KENNUNGEN } from "./bauteile";
import { ZUSTAENDE } from "./schaetzung";

export interface Standardfrage {
  schluessel: string;
  frage: string;
  /** nur bei Objekten mit WEG */
  weg?: boolean;
}

export const STANDARDFRAGEN: readonly Standardfrage[] = [
  { schluessel: "verkaufsgrund", frage: "Warum wird verkauft?" },
  { schluessel: "ruecklage", frage: "Wie hoch ist die Erhaltungsrücklage, und wie hat sie sich entwickelt?", weg: true },
  { schluessel: "sonderumlagen", frage: "Gibt es beschlossene oder absehbare Sonderumlagen?", weg: true },
  { schluessel: "modernisierungen", frage: "Welche Modernisierungen gab es zuletzt (mit Jahr)?" },
  { schluessel: "mietverhaeltnis", frage: "Mietverhältnis: seit wann, letzte Mieterhöhung, Rückstände?" },
  { schluessel: "hausgeld", frage: "Wie hoch ist das Hausgeld, und wie viel davon ist nicht umlagefähig?", weg: true },
  { schluessel: "heizung", frage: "Welche Heizung, aus welchem Jahr, wann zuletzt gewartet?" },
  { schluessel: "feuchtigkeit", frage: "Gab es Feuchtigkeit oder Schimmel?" },
  { schluessel: "laerm", frage: "Wie ist es mit Lärm (Straße, Nachbarn)?" },
  { schluessel: "stellplatz", frage: "Gehört ein Stellplatz dazu (Kosten)?" },
  { schluessel: "uebergabe", frage: "Wann wäre die Übergabe möglich?" },
];

export function standardfragenFuer(weg: boolean): Standardfrage[] {
  return STANDARDFRAGEN.filter((f) => !f.weg || weg);
}

export const MAX_FOTOS_BESICHTIGUNG = 40;
export const MAX_FRAGEN = 40;

export const positionSchema = z.object({
  bauteil: z.enum(BAUTEIL_KENNUNGEN),
  zustand: z.enum(ZUSTAENDE).catch("UNBEKANNT").default("UNBEKANNT"),
  notiz: z.string().trim().max(2000).nullable().catch(null).default(null),
  fotoIds: z.array(z.string().max(50)).max(MAX_FOTOS_BESICHTIGUNG).catch([]).default([]),
});
export type BesichtigungPosition = z.infer<typeof positionSchema>;

export const frageSchema = z.object({
  schluessel: z.string().max(40).nullable().catch(null).default(null),
  frage: z.string().trim().min(1).max(300),
  antwort: z.string().trim().max(2000).nullable().catch(null).default(null),
});
export type BesichtigungFrage = z.infer<typeof frageSchema>;

/** Liest gespeicherte Positionen (fehlerhafte Einträge fallen weg, je Bauteil höchstens eine). */
export function lesePositionen(roh: unknown): BesichtigungPosition[] {
  if (!Array.isArray(roh)) return [];
  const gesehen = new Set<string>();
  const liste: BesichtigungPosition[] = [];
  for (const r of roh) {
    const p = positionSchema.safeParse(r);
    if (p.success && !gesehen.has(p.data.bauteil)) {
      gesehen.add(p.data.bauteil);
      liste.push(p.data);
    }
  }
  return liste;
}

export function leseFragen(roh: unknown): BesichtigungFrage[] {
  if (!Array.isArray(roh)) return [];
  return roh.flatMap((r) => {
    const f = frageSchema.safeParse(r);
    return f.success ? [f.data] : [];
  });
}

/** Fragen eines neuen Entwurfs: die Standardfragen nach Art des Objekts, ohne Antwort. */
export function neueFragen(weg: boolean): BesichtigungFrage[] {
  return standardfragenFuer(weg).map((f) => ({ schluessel: f.schluessel, frage: f.frage, antwort: null }));
}

/** Positionen eines neuen Entwurfs: alle Bauteile mit dem bisherigen Zustand am Objekt (sonst unbekannt). */
export function neuePositionen(bisher: ReadonlyMap<string, string>): BesichtigungPosition[] {
  return BAUTEIL_KENNUNGEN.map((b) => positionSchema.parse({ bauteil: b, zustand: bisher.get(b) ?? "UNBEKANNT" }));
}

/** Was beim Abschließen übertragen würde: Positionen mit Zustand außer „unbekannt“, die sich vom Bestand unterscheiden. */
export function uebertragbar(positionen: readonly BesichtigungPosition[], bisher: ReadonlyMap<string, string>): BesichtigungPosition[] {
  return positionen.filter((p) => p.zustand !== "UNBEKANNT" && bisher.get(p.bauteil) !== p.zustand);
}
