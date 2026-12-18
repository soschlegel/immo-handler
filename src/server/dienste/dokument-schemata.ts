// Zod-Schemata für Dokumente und Abrechnungen (Eingaben als Texte aus Formularen oder JSON).

import { z } from "zod";
import { leseEuroMitVorzeichen } from "@/lib/abrechnung";
import { leseEuro } from "@/lib/geld";
import { datumOpt, optText } from "./schemata";

export const KATEGORIEN = [
  "KAUFVERTRAG",
  "MIETVERTRAG",
  "KORRESPONDENZ",
  "ABRECHNUNG",
  "RECHNUNG",
  "PROTOKOLL",
  "SONSTIGES",
] as const;

export const ABRECHNUNGS_ARTEN = ["HAUSGELD", "NEBENKOSTEN"] as const;
export const ABRECHNUNGS_STATUS = ["ENTWURF", "ERHALTEN", "VERSENDET", "ERLEDIGT"] as const;

const kategorie = z.enum(KATEGORIEN, { error: "Bitte eine Kategorie wählen." });

/**
 * Schalter „für Mieter“: true/false oder Formular-Text („ja“, „nein“, „on“ …). Fehlt er (oder null),
 * bleibt der gespeicherte Wert beim Ändern unverändert.
 */
export const freigabeOpt = () =>
  z
    .union([z.boolean(), z.string()], { error: "Bitte ja oder nein angeben." })
    .nullish()
    .transform((w) =>
      w === undefined || w === null ? undefined : w === true || ["on", "true", "ja", "1"].includes(String(w).toLowerCase()),
    );

export const dokumentSchema = z.object({
  titel: optText(200),
  kategorie,
  datum: datumOpt(),
  notiz: optText(2000),
  fuerMieter: freigabeOpt(),
});

/** Ändern: Titel ist Pflicht (beim Anlegen kommt er notfalls aus dem Dateinamen). */
export const dokumentAendernSchema = dokumentSchema.extend({
  titel: z.string({ error: "Bitte einen Titel angeben." }).trim().min(1, "Bitte einen Titel angeben.").max(200),
});

// ---------------------------------------------------------------------------
// Abrechnungen
// ---------------------------------------------------------------------------

const MELDUNG_BETRAG = "Bitte einen Betrag wie 850,00 oder -12,50 angeben.";

/** Euro-Betrag mit optionalem Minus (Guthaben, Gutschriften). */
export function euroMitVorzeichenOpt() {
  return optText(30).transform((s, ctx) => {
    if (s === null) return null;
    const cent = leseEuroMitVorzeichen(s, leseEuro);
    if (cent === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_BETRAG });
      return z.NEVER;
    }
    return cent;
  });
}

const wahr = z
  .union([z.boolean(), z.string()])
  .nullish()
  .transform((w) => w === true || (typeof w === "string" && ["on", "true", "ja", "1"].includes(w.toLowerCase())));

export const postenSchema = z.object({
  bezeichnung: z
    .string({ error: "Bitte eine Bezeichnung angeben." })
    .trim()
    .min(1, "Bitte eine Bezeichnung angeben.")
    .max(200, "Höchstens 200 Zeichen."),
  betrag: euroMitVorzeichenOpt().refine((c) => c !== null, "Bitte den Betrag angeben."),
  umlagefaehig: wahr,
  schluessel: optText(100),
});

const jahr = z
  .union([z.number(), z.string()])
  .transform((w, ctx) => {
    const n = typeof w === "number" ? w : Number(w.trim());
    if (!Number.isInteger(n) || n < 1900 || n > 2200 || (typeof w === "string" && !/^\s*\d{4}\s*$/.test(w))) {
      ctx.addIssue({ code: "custom", message: "Bitte ein Jahr wie 2025 angeben." });
      return z.NEVER;
    }
    return n;
  });

export const abrechnungSchema = z.object({
  art: z.enum(ABRECHNUNGS_ARTEN, { error: "Bitte die Art wählen." }),
  jahr,
  zeitraumVon: datumOpt(),
  zeitraumBis: datumOpt(),
  mietverhaeltnisId: optText(50),
  grundlageId: optText(50),
  status: z.enum(ABRECHNUNGS_STATUS).optional(),
  gesamt: euroMitVorzeichenOpt(),
  umlagefaehig: euroMitVorzeichenOpt(),
  nichtUmlagefaehig: euroMitVorzeichenOpt(),
  vorauszahlungen: euroMitVorzeichenOpt(),
  ergebnis: euroMitVorzeichenOpt(),
  notiz: optText(2000),
  posten: z.array(postenSchema).max(200, "Höchstens 200 Posten.").default([]),
});

export type AbrechnungDaten = z.output<typeof abrechnungSchema>;

export const statusSchema = z.object({ status: z.enum(ABRECHNUNGS_STATUS, { error: "Bitte einen Status wählen." }) });
