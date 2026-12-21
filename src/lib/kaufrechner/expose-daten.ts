// Ausgelesene Angaben eines Verkaufs-Exposés (Paket „kauf2“): dieselbe Form, ob die KI der App sie liefert (nach
// Umrechnung aus Euro, `src/server/ki/expose-auslesen.ts`) oder ein Assistent über MCP/REST sie einträgt. Gespeichert
// als JSON am Vorschlag (`Auslesevorschlag.daten`). Reine Funktionen.
//
// Regeln:
// - Jedes Feld optional; null bzw. fehlend = nicht im Exposé genannt (nichts raten).
// - Geld in ganzen Cent, Prozent in Basispunkten (3,57 % = 357), Flächen in m² mit höchstens zwei Nachkommastellen,
//   Zimmer mit höchstens einer; Kennwert in kWh/(m²·a) mit einer Nachkommastelle.
// - `fundstellen`: je Feld ein kurzes Zitat (höchstens 120 Zeichen) aus dem Exposé, das neben dem Vorschlag steht.
// - Beim Eintragen (Assistent) streng: unbekannte Felder und falsche Werte werden abgelehnt. Beim Lesen gespeicherter
//   Daten nachsichtig: ungültige Felder fallen weg (`leseExposeDaten`).

import { z } from "zod";
import { EFFIZIENZKLASSEN, ENERGIEAUSWEIS_ARTEN } from "@/lib/expose";
import { EINHEIT_ARTEN } from "@/lib/nutzung";
import { BUNDESLAENDER } from "./grunderwerbsteuer";
import { MAX_BETRAG_CENT } from "./eingaben";

const BUNDESLAND_KUERZEL = BUNDESLAENDER.map((b) => b.kuerzel) as [string, ...string[]];

const text = (max: number) => z.string().trim().min(1).max(max).nullable().optional();
const cent = () => z.number().int().min(0).max(MAX_BETRAG_CENT).nullable().optional();
const dezimal = (stellen: number, max: number) =>
  z
    .number()
    .min(0)
    .max(max)
    .refine((x) => Math.abs(Math.round(x * 10 ** stellen) - x * 10 ** stellen) < 1e-6, `Höchstens ${stellen} Nachkommastellen.`)
    .nullable()
    .optional();
const jahr = () => z.number().int().min(1000).max(2200).nullable().optional();

export const EXPOSE_FELDER_SCHEMA = {
  bezeichnung: text(200),
  strasse: text(200),
  plz: z.string().regex(/^\d{5}$/, "Fünfstellige Postleitzahl.").nullable().optional(),
  ort: text(200),
  bundesland: z.enum(BUNDESLAND_KUERZEL).nullable().optional(),
  art: z.enum(EINHEIT_ARTEN).nullable().optional(),
  baujahr: jahr(),
  wohnflaecheQm: dezimal(2, 100_000),
  grundstuecksflaecheQm: dezimal(2, 10_000_000),
  zimmer: dezimal(1, 100),
  lage: text(200),
  kaufpreisCent: cent(),
  provisionBp: z.number().int().min(0).max(2_000).nullable().optional(),
  hausgeldMonatCent: cent(),
  hausgeldNichtUmlagefaehigMonatCent: cent(),
  ruecklageCent: cent(),
  vermietet: z.boolean().nullable().optional(),
  kaltmieteMonatCent: cent(),
  stellplatzPreisCent: cent(),
  energieausweisArt: z.enum(ENERGIEAUSWEIS_ARTEN).nullable().optional(),
  energieKennwert: dezimal(1, 100_000),
  energieEffizienzklasse: z.enum(EFFIZIENZKLASSEN).nullable().optional(),
  energietraeger: text(100),
  heizungBaujahr: jahr(),
  zustand: z.array(z.string().trim().min(1).max(200)).max(15).nullable().optional(),
  freiAb: text(100),
  anbieterName: text(200),
  anbieterFirma: text(200),
  anbieterTelefon: text(50),
  anbieterEmail: z.string().trim().email().max(200).nullable().optional(),
};

export type ExposeFeld = keyof typeof EXPOSE_FELDER_SCHEMA;
export const EXPOSE_FELDER = Object.keys(EXPOSE_FELDER_SCHEMA) as ExposeFeld[];

export const exposeDatenSchema = z
  .object({
    ...EXPOSE_FELDER_SCHEMA,
    fundstellen: z
      .partialRecord(z.enum(EXPOSE_FELDER as [ExposeFeld, ...ExposeFeld[]]), z.string().trim().max(120, "Fundstelle höchstens 120 Zeichen."))
      .optional(),
  })
  .strict();

export type ExposeDaten = z.output<typeof exposeDatenSchema>;

/** Liest gespeicherte Daten; ungültige Felder fallen weg (nie ein Fehler). */
export function leseExposeDaten(roh: unknown): ExposeDaten {
  if (roh === null || typeof roh !== "object" || Array.isArray(roh)) return {};
  const ein = roh as Record<string, unknown>;
  const aus: Record<string, unknown> = {};
  for (const feld of EXPOSE_FELDER) {
    const r = EXPOSE_FELDER_SCHEMA[feld].safeParse(ein[feld]);
    if (r.success && r.data !== undefined && r.data !== null) aus[feld] = r.data;
  }
  const fundstellen: Record<string, string> = {};
  if (ein.fundstellen && typeof ein.fundstellen === "object") {
    for (const [k, v] of Object.entries(ein.fundstellen as Record<string, unknown>)) {
      if ((EXPOSE_FELDER as string[]).includes(k) && typeof v === "string" && v.trim()) fundstellen[k] = v.trim().slice(0, 120);
    }
  }
  return { ...aus, ...(Object.keys(fundstellen).length > 0 ? { fundstellen } : {}) } as ExposeDaten;
}

/** Anzahl der genannten Felder (ohne Fundstellen). */
export function anzahlAngaben(d: ExposeDaten): number {
  return EXPOSE_FELDER.filter((f) => d[f] !== undefined && d[f] !== null && !(Array.isArray(d[f]) && (d[f] as unknown[]).length === 0)).length;
}
