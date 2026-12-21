// Zod-Schemata für Dokumente und Abrechnungen (Eingaben als Texte aus Formularen oder JSON).

import { z } from "zod";
import { leseEuroMitVorzeichen } from "@/lib/abrechnung";
import { ABRECHNUNGS_ROLLEN } from "@/lib/abrechnungs-rolle";
import { leseEuro } from "@/lib/geld";
import { STEUERERMAESSIGUNGEN } from "@/lib/steuer-report";
import { datumOpt, dezimalOpt, euroOpt, optText } from "./schemata";

export const KATEGORIEN = [
  "KAUFVERTRAG",
  "MIETVERTRAG",
  "KORRESPONDENZ",
  "ABRECHNUNG",
  "RECHNUNG",
  "PROTOKOLL",
  "SONSTIGES",
  // Paket „Exposé“: Fotos (nur Bilder) und Grundriss (Bild oder PDF) einer Einheit, erzeugtes Exposé
  "FOTO",
  "GRUNDRISS",
  "EXPOSE",
  // Paket „kauf2“: Verkaufs-Exposé eines Kaufkandidaten (Auslesen), Mietspiegel (Vergleichsmiete)
  "KAUFEXPOSE",
  "MIETSPIEGEL",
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

/**
 * Rolle in der Abrechnung: fehlt sie, bleibt der gespeicherte Wert beim Ändern; leer oder null = keine Rolle.
 */
export const rolleOpt = () =>
  z
    .union([z.enum(ABRECHNUNGS_ROLLEN), z.literal(""), z.null()], { error: "Bitte eine gültige Rolle wählen." })
    .optional()
    .transform((w) => (w === "" ? null : w));

export const dokumentSchema = z.object({
  titel: optText(200),
  kategorie,
  datum: datumOpt(),
  notiz: optText(2000),
  fuerMieter: freigabeOpt(),
  abrechnungsRolle: rolleOpt(),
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
  /** Id eines vorhandenen Postens (beim Ändern); leer = neuer Posten. */
  id: optText(50),
  /**
   * Herkunft (Dokument derselben Abrechnung). Fehlt sie, bleibt sie bei vorhandenen Posten erhalten;
   * leer = keine Herkunft.
   */
  dokumentId: z.string().trim().max(50).nullish(),
  bezeichnung: z
    .string({ error: "Bitte eine Bezeichnung angeben." })
    .trim()
    .min(1, "Bitte eine Bezeichnung angeben.")
    .max(200, "Höchstens 200 Zeichen."),
  betrag: euroMitVorzeichenOpt().refine((c) => c !== null, "Bitte den Betrag angeben."),
  umlagefaehig: wahr,
  schluessel: optText(100),
  /**
   * § 35a EStG (Paket „Häuser“): HAUSHALTSNAHE_DIENSTLEISTUNG, HANDWERKERLEISTUNG oder leer (keine). Fehlt das
   * Feld, bleibt der gespeicherte Wert eines vorhandenen Postens; ebenso beim Lohnanteil.
   */
  steuerermaessigung: z
    .union([z.enum(STEUERERMAESSIGUNGEN), z.literal("")], { error: "Bitte haushaltsnahe Dienstleistung, Handwerkerleistung oder nichts wählen." })
    .nullish()
    .transform((w) => (w === undefined ? undefined : w || null)),
  lohnanteil: z
    .string()
    .trim()
    .max(30)
    .nullish()
    .transform((s, ctx) => {
      if (s === undefined) return undefined;
      if (!s) return null;
      const cent = leseEuro(s);
      if (cent === null) {
        ctx.addIssue({ code: "custom", message: "Bitte einen Betrag wie 120 oder 1.234,56 angeben." });
        return z.NEVER;
      }
      return cent;
    }),
}).superRefine((p, ctx) => {
  if (p.lohnanteil && p.steuerermaessigung === null) {
    ctx.addIssue({ code: "custom", path: ["lohnanteil"], message: "Einen Lohnanteil gibt es nur mit Kennzeichen nach § 35a." });
  }
  if (p.lohnanteil && p.betrag !== null && p.betrag >= 0 && p.lohnanteil > p.betrag) {
    ctx.addIssue({ code: "custom", path: ["lohnanteil"], message: "Der Lohnanteil kann nicht größer als der Betrag sein." });
  }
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
  messdienst: optText(100),
  co2Kosten: euroOpt(),
  /** Prozent 0–100 mit höchstens zwei Nachkommastellen, Ausgabe „40.5“. */
  co2AnteilProzent: dezimalOpt(2, 100),
  co2Anteil: euroOpt(),
  notiz: optText(2000),
  posten: z.array(postenSchema).max(200, "Höchstens 200 Posten.").default([]),
});

export type AbrechnungDaten = z.output<typeof abrechnungSchema>;

export const statusSchema = z.object({ status: z.enum(ABRECHNUNGS_STATUS, { error: "Bitte einen Status wählen." }) });
