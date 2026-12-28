// Zod-Schemata für Übergabeprotokolle: Eingaben der Aufnahme (Formular bzw. Aufrufe der Oberfläche) und das Lesen der
// gespeicherten Json-Felder (Räume, Schlüssel, Zählerangaben). Gespeichertes wird nachsichtig gelesen: Ungültiges
// fällt weg, statt die Seite zu verhindern.

import { z } from "zod";
import {
  MAX_PAPIER_HINWEIS,
  MAX_RAEUME,
  MAX_SCHLUESSEL,
  RAUM_ZUSTAENDE,
  UEBERGABE_ARTEN,
  type Raum,
  type Schluessel,
  type Zaehlerangabe,
} from "@/lib/uebergabe";
import { MAX_SCHLUESSEL_ANZAHL, MAX_SCHLUESSEL_ART } from "@/lib/schluessel";
import { leseStand, MELDUNG_STAND } from "@/lib/zaehler";
import { datumOpt, datumPflicht, optText, pflichtText } from "./schemata";

const ID = /^[A-Za-z0-9_-]{1,50}$/;

export const neuesProtokollSchema = z.object({
  art: z.enum(UEBERGABE_ARTEN, { error: "Bitte Einzug oder Auszug wählen." }),
  /** leer = heute */
  datum: datumOpt(),
});

const raumSchema = z.object({
  name: pflichtText("Bitte den Raum benennen.", 80),
  zustand: z.enum(RAUM_ZUSTAENDE, { error: "Bitte einen Zustand wählen." }),
  beschreibung: optText(2000),
  /** Index des Raums vor dieser Änderung (für die Zuordnung der Fotos); leer = neuer Raum */
  herkunft: z
    .union([z.number().int().min(0).max(1000), z.string().regex(/^\d{1,4}$/).transform(Number), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});

const schluesselSchema = z.object({
  art: pflichtText("Bitte die Art des Schlüssels angeben.", MAX_SCHLUESSEL_ART),
  anzahl: z.coerce
    .number({ error: "Bitte eine Anzahl angeben." })
    .int("Bitte eine ganze Zahl angeben.")
    .min(0, "Bitte eine Anzahl ab 0 angeben.")
    .max(MAX_SCHLUESSEL_ANZAHL, `Höchstens ${MAX_SCHLUESSEL_ANZAHL}.`),
  notiz: optText(200),
});

const zaehlerangabeSchema = z.object({
  zaehlerId: z.string().regex(ID, "Unbekannter Zähler."),
  /** leer = nicht abgelesen (entfällt) */
  stand: optText(30).transform((s, ctx) => {
    if (s === null) return null;
    const stand = leseStand(s);
    if (stand === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_STAND });
      return z.NEVER;
    }
    return stand;
  }),
  notiz: optText(500),
});

/** Teile der Aufnahme; was fehlt (undefined), bleibt unverändert. */
export const protokollAenderungSchema = z.object({
  datum: datumPflicht("Bitte das Datum der Übergabe angeben.").optional(),
  anwesende: optText(500).optional(),
  bemerkungen: optText(4000).optional(),
  raeume: z.array(raumSchema).max(MAX_RAEUME, `Höchstens ${MAX_RAEUME} Räume.`).optional(),
  schluessel: z.array(schluesselSchema).max(MAX_SCHLUESSEL, `Höchstens ${MAX_SCHLUESSEL} Schlüsselarten.`).optional(),
  zaehlerangaben: z.array(zaehlerangabeSchema).max(100).optional(),
  keineZaehler: z.boolean().optional(),
});

export type ProtokollAenderung = z.output<typeof protokollAenderungSchema>;

/** Inhalte beim Anlegen (wie beim Ändern, ohne Datum – das steht in `neuesProtokollSchema`). */
export const protokollInhaltSchema = protokollAenderungSchema.omit({ datum: true });

/** Abschluss mit Unterschriften auf Papier: Hinweis Pflicht, Datum (leer = Datum der Übergabe), Scan optional. */
export const papierSchema = z.object({
  hinweis: pflichtText("Bitte angeben, wo und von wem auf Papier unterschrieben wurde.", MAX_PAPIER_HINWEIS),
  am: datumOpt(),
  dokumentId: z
    .union([z.string().regex(ID, "Unbekanntes Dokument."), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v : null)),
});

export const unterschriftSchema = z.object({
  rolle: z.enum(["vermieter", "mieter"], { error: "Unbekannte Rolle." }),
  name: optText(120),
  /** PNG als Data-URL aus dem Zeichenfeld; leer = Unterschrift entfernen */
  bild: z.string().max(4_000_000, "Die Unterschrift ist zu groß.").nullish(),
});

export const fotoAngabenSchema = z.object({
  raumIndex: z
    .union([z.number().int().min(0).max(1000), z.string().regex(/^\d{1,4}$/).transform(Number), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  beschriftung: optText(200),
});

// ---------------------------------------------------------------------------
// Gespeichertes lesen
// ---------------------------------------------------------------------------

function liste<T>(json: unknown, schema: z.ZodType<T>): T[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((e) => {
    const r = schema.safeParse(e);
    return r.success ? [r.data] : [];
  });
}

const gespeicherterRaum = z.object({
  name: z.string(),
  zustand: z.enum(RAUM_ZUSTAENDE),
  beschreibung: z.string().nullable().catch(null),
});
const gespeicherterSchluessel = z.object({ art: z.string(), anzahl: z.number().int(), notiz: z.string().nullable().catch(null) });
const gespeicherteAngabe = z.object({
  zaehlerId: z.string(),
  stand: z.string(),
  notiz: z.string().nullable().catch(null),
  art: z.string().optional(),
  nummer: z.string().optional(),
  einheit: z.string().optional(),
  lage: z.string().nullable().optional(),
});

export const leseRaeume = (json: unknown): Raum[] => liste(json, gespeicherterRaum);
export const leseSchluessel = (json: unknown): Schluessel[] => liste(json, gespeicherterSchluessel);
export const leseZaehlerangaben = (json: unknown): Zaehlerangabe[] => liste(json, gespeicherteAngabe);
