// Zod-Schemata für Dokumente und Abrechnungen (Eingaben als Texte aus Formularen oder JSON).

import { z } from "zod";
import { leseEuroMitVorzeichen } from "@/lib/abrechnung";
import { ABRECHNUNGS_ROLLEN } from "@/lib/abrechnungs-rolle";
import { leseEuro } from "@/lib/geld";
import { AUFTEILUNGEN } from "@/lib/nebenkosten/kostenarten";
import { VORAUSZAHLUNG_GRUNDLAGEN } from "@/lib/nebenkosten/ergebnis";
import { UMLAGESCHLUESSEL } from "@/lib/nebenkosten/schluessel";
import { STEUERERMAESSIGUNGEN } from "@/lib/steuer-report";
import { datumOpt, dezimalOpt, euroOpt, jaNeinOpt, optText } from "./schemata";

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

/** Ändern: Titel ist Pflicht (beim Anlegen kommt er notfalls aus dem Dateinamen). `loeschenAb`: fehlt = bleibt, leer = ohne Löschdatum. */
export const dokumentAendernSchema = dokumentSchema.extend({
  titel: z.string({ error: "Bitte einen Titel angeben." }).trim().min(1, "Bitte einen Titel angeben.").max(200),
  loeschenAb: datumOpt().optional(),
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

/**
 * Paket „nebenkosten“: optionale Angabe, die beim Ändern erhalten bleibt, wenn sie fehlt (undefined); leer bzw. null
 * entfernt sie. Zahlen als Zahl oder Text („65,4“).
 */
function bleibtOder<T>(lese: (w: string | number) => T | null, meldung: string) {
  return z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((w, ctx): T | null | undefined => {
      if (w === undefined) return undefined;
      if (w === null || w === "") return null;
      const v = lese(w);
      if (v === null) {
        ctx.addIssue({ code: "custom", message: meldung });
        return z.NEVER;
      }
      return v;
    });
}
const ganzVon = (min: number, max: number) => (w: string | number) => {
  const n = typeof w === "number" ? w : Number(w.trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const mengeOpt = () =>
  bleibtOder((w) => {
    const n = typeof w === "number" ? w : Number(w.trim().replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) && n >= 0 && n < 1e15 ? Math.round(n * 1000) / 1000 : null;
  }, "Bitte eine Zahl ≥ 0 mit höchstens drei Nachkommastellen angeben.");
const ausListe = <L extends readonly string[]>(liste: L) => (w: string | number) =>
  (liste as readonly (string | number)[]).includes(w) ? (w as L[number]) : null;

/** Strukturierte Angaben eines Postens (Paket „nebenkosten“); fehlt = bleibt, leer = keine. */
export const postenAngabenFelder = {
  kostenart: bleibtOder(ganzVon(1, 17), "Bitte eine Kostenart 1–17 angeben."),
  umlageschluessel: bleibtOder(ausListe(UMLAGESCHLUESSEL), `Bitte einen Schlüssel angeben: ${UMLAGESCHLUESSEL.join(", ")}.`),
  gesamtbetrag: bleibtOder((w) => (typeof w === "number" ? null : leseEuroMitVorzeichen(w, leseEuro)), "Bitte einen Betrag wie 1.234,56 angeben."),
  anteilZaehler: mengeOpt(),
  anteilNenner: mengeOpt(),
  aufteilung: bleibtOder(ausListe(AUFTEILUNGEN), `Bitte eine Aufteilung angeben: ${AUFTEILUNGEN.join(", ")}.`),
  zeitZaehler: mengeOpt(),
  zeitNenner: mengeOpt(),
  aufteilungVermerk: bleibtOder((w) => (typeof w === "string" && w.trim().length <= 500 ? w.trim() : null), "Höchstens 500 Zeichen."),
  /** Paket „schreiben2“ */
  mengenEinheit: bleibtOder((w) => (typeof w === "string" && w.trim().length <= 20 ? w.trim() : null), "Höchstens 20 Zeichen."),
};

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
  ...postenAngabenFelder,
}).superRefine((p, ctx) => {
  for (const [z1, n1] of [["anteilZaehler", "anteilNenner"], ["zeitZaehler", "zeitNenner"]] as const) {
    if (p[n1] === 0) ctx.addIssue({ code: "custom", path: [n1], message: "Der Nenner muss größer 0 sein." });
    if ((p[z1] === null) !== (p[n1] === null) && p[z1] !== undefined && p[n1] !== undefined) {
      ctx.addIssue({ code: "custom", path: [n1], message: "Bitte Zähler und Nenner angeben oder beide leer lassen." });
    }
  }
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

const MELDUNG_RUECKLAGE = "Bitte einen Betrag ab 0 in Euro angeben, z. B. 780,00.";
/** Euro-Text bzw. Cent als Zahl (REST/MCP nach Umsetzung: Text) → Cent ≥ 0 */
function euroAbNull(w: string | number): number | null {
  const cent = leseEuro(String(w));
  return cent !== null && cent >= 0 ? cent : null;
}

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
  /** Paket „nebenkosten“: fehlt = bleibt */
  personen: bleibtOder(ganzVon(1, 99), "Bitte eine Personenzahl von 1 bis 99 angeben."),
  vorauszahlungGrundlage: bleibtOder(ausListe(VORAUSZAHLUNG_GRUNDLAGEN), `Bitte ${VORAUSZAHLUNG_GRUNDLAGEN.join(", ")} angeben.`),
  /** Paket „steuer“ (nur Hausgeld; fehlt = bleibt, leer = nicht angegeben): Anteil der Einheit in Euro, ≥ 0 */
  ruecklageZufuehrung: bleibtOder(euroAbNull, MELDUNG_RUECKLAGE),
  ruecklageEntnahme: bleibtOder(euroAbNull, MELDUNG_RUECKLAGE),
  ruecklageStand: bleibtOder(euroAbNull, MELDUNG_RUECKLAGE),
  posten: z.array(postenSchema).max(200, "Höchstens 200 Posten.").default([]),
});

export type AbrechnungDaten = z.output<typeof abrechnungSchema>;

export const statusSchema = z.object({
  status: z.enum(ABRECHNUNGS_STATUS, { error: "Bitte einen Status wählen." }),
  // Paket „wegweiser“: Bestätigung einer Abrechnung ohne Kosten, nur aus der Web-Oberfläche
  ohneKosten: jaNeinOpt(),
  ohneKostenStand: optText(2000),
});
