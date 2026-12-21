// Daten der Vorschläge des Pakets „kauf3“ (geprüftes JSON am `Auslesevorschlag`):
// - SANIERUNG: je Bauteil vorgeschlagener Zustand mit Begründung, Fundstelle und Sicherheit – von der KI aus einem
//   Exposé oder Foto bzw. von einem Assistenten. Keine Kosten (die kommen aus den Richtwerten).
// - WEG_PRUEFUNG: Warnzeichen aus Protokollen, Wirtschaftsplan oder Hausgeldabrechnung, je Fund mit Zitat und Stelle.
// Ein Vorschlag ändert nichts; ein Mensch übernimmt im Prüf-Dialog.

import { z } from "zod";
import { BAUTEIL_KENNUNGEN } from "./bauteile";

export const SICHERHEITEN = ["NIEDRIG", "MITTEL", "HOCH"] as const;
export type Sicherheit = (typeof SICHERHEITEN)[number];
export const SICHERHEIT_TEXT: Record<Sicherheit, string> = { NIEDRIG: "niedrig", MITTEL: "mittel", HOCH: "hoch" };

/** Zustände, die ein Vorschlag setzen kann („unbekannt“ schlägt niemand vor). */
export const VORSCHLAG_ZUSTAENDE = ["GUT", "MITTELFRISTIG", "FAELLIG", "ERNEUERT"] as const;

const text = (max: number) => z.string().trim().min(1).max(max);
const textOpt = (max: number) => z.string().trim().max(max).nullable().catch(null).default(null).transform((s) => s || null);

export const sanierungPositionSchema = z.object({
  bauteil: z.enum(BAUTEIL_KENNUNGEN),
  zustand: z.enum(VORSCHLAG_ZUSTAENDE),
  /** Jahr der letzten Erneuerung, nur wenn genannt */
  erneuertJahr: z.number().int().min(1800).max(2200).nullable().catch(null).default(null),
  begruendung: text(500),
  /** wörtliches Zitat aus dem Exposé bzw. „auf dem Foto zu sehen: …“ */
  fundstelle: text(300),
  sicherheit: z.enum(SICHERHEITEN).catch("NIEDRIG").default("NIEDRIG"),
});
export type SanierungPosition = z.infer<typeof sanierungPositionSchema>;

export const sanierungVorschlagSchema = z.object({
  bauteile: z.array(sanierungPositionSchema).max(40),
  hinweis: textOpt(1000),
});
export type SanierungVorschlag = z.infer<typeof sanierungVorschlagSchema>;

export const HINWEIS_ARTEN = ["SONDERUMLAGE", "MASSNAHME", "RUECKLAGE", "STREIT", "RUECKSTAND", "SONSTIGES"] as const;
export type HinweisArt = (typeof HINWEIS_ARTEN)[number];
export const HINWEIS_ART_TEXT: Record<HinweisArt, string> = {
  SONDERUMLAGE: "Sonderumlage",
  MASSNAHME: "Größere Maßnahme",
  RUECKLAGE: "Rücklage",
  STREIT: "Streit / Klage",
  RUECKSTAND: "Hausgeldrückstände",
  SONSTIGES: "Auffälligkeit",
};

export const wegFundSchema = z.object({
  art: z.enum(HINWEIS_ARTEN),
  text: text(500),
  zitat: text(500),
  /** Stelle im Dokument, z. B. „TOP 5, Seite 3“ */
  stelle: textOpt(200),
  jahr: z.number().int().min(1900).max(2200).nullable().catch(null).default(null),
  /** Betrag in Cent (z. B. Sonderumlage gesamt bzw. Anteil, wie genannt) */
  betragCent: z.number().int().min(0).max(10_000_000_000).nullable().catch(null).default(null),
});
export type WegFund = z.infer<typeof wegFundSchema>;

export const wegPruefungSchema = z.object({
  funde: z.array(wegFundSchema).max(60),
  hinweis: textOpt(1000),
});
export type WegPruefung = z.infer<typeof wegPruefungSchema>;

/** Gespeicherte Daten lesen; fehlerhafte Einträge fallen weg, je Bauteil der erste. */
export function leseSanierungVorschlag(roh: unknown): SanierungVorschlag {
  const o = roh !== null && typeof roh === "object" ? (roh as Record<string, unknown>) : {};
  const gesehen = new Set<string>();
  const bauteile = (Array.isArray(o.bauteile) ? o.bauteile : []).flatMap((b) => {
    const p = sanierungPositionSchema.safeParse(b);
    if (!p.success || gesehen.has(p.data.bauteil)) return [];
    gesehen.add(p.data.bauteil);
    return [p.data];
  });
  const h = typeof o.hinweis === "string" && o.hinweis.trim() ? o.hinweis.trim().slice(0, 1000) : null;
  return { bauteile, hinweis: h };
}

export function leseWegPruefung(roh: unknown): WegPruefung {
  const o = roh !== null && typeof roh === "object" ? (roh as Record<string, unknown>) : {};
  const funde = (Array.isArray(o.funde) ? o.funde : []).flatMap((f) => {
    const p = wegFundSchema.safeParse(f);
    return p.success ? [p.data] : [];
  });
  const h = typeof o.hinweis === "string" && o.hinweis.trim() ? o.hinweis.trim().slice(0, 1000) : null;
  return { funde, hinweis: h };
}
