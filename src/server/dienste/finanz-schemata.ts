// Zod-Schemata der Finanzen (Darlehen, Grundsteuer, Buchungen). Eingaben als Texte aus Formularen (Euro-Text,
// Datum, „ja“/„nein“) oder aus REST/MCP nach Umsetzung; Ausgaben mit den Prisma-Feldnamen (…Cent).
// Der Ort steht nicht im Schema: Er wird beim Anlegen getrennt gelesen (finanz-ort.ts) und ist danach fest.

import { z } from "zod";
import { BUCHUNGS_ARTEN, BUCHUNGS_KATEGORIEN, ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG, kategoriePasstZuArt } from "@/lib/finanzen";
import { STEUERERMAESSIGUNGEN } from "@/lib/steuer-report";
import { endeVorBeginn } from "@/lib/zeitraum";
import { freigabeOpt } from "./dokument-schemata";
import { datumOpt, datumPflicht, euroOpt, euroPflicht, optText, pflichtText } from "./schemata";

const MELDUNG_POSITIV = "Bitte einen Betrag größer 0 angeben.";
const MELDUNG_35A = "Bitte haushaltsnahe Dienstleistung, Handwerkerleistung oder nichts wählen.";
export const MELDUNG_JAHR = "Bitte ein Jahr wie 2025 angeben.";

/** Pflichtbetrag in Euro, größer 0 → Cent. */
function betragPflicht(meldung: string) {
  return euroPflicht(meldung).refine((c) => c > 0, MELDUNG_POSITIV);
}

/** Zinssatz in Prozent mit höchstens drei Nachkommastellen (0 bis 99,999) → Text mit Punkt für Decimal(5,3). */
function zinssatzOpt() {
  return optText(20).transform((s, ctx) => {
    if (s === null) return null;
    const text = s.replace(/\s*%$/, "").replace(",", ".");
    if (!/^\d{1,2}(?:\.\d{1,3})?$/.test(text)) {
      ctx.addIssue({ code: "custom", message: "Bitte einen Zinssatz wie 3,25 angeben (Prozent, höchstens drei Nachkommastellen)." });
      return z.NEVER;
    }
    return text;
  });
}

export function jahrPflicht() {
  return pflichtText(MELDUNG_JAHR, 10).transform((s, ctx) => {
    const n = Number(s);
    if (!/^\d{4}$/.test(s) || n < 1900 || n > 2200) {
      ctx.addIssue({ code: "custom", message: MELDUNG_JAHR });
      return z.NEVER;
    }
    return n;
  });
}

export const darlehenSchema = z
  .object({
    bank: pflichtText("Bitte die Bank angeben."),
    darlehensnummer: optText(100),
    betrag: betragPflicht("Bitte den Darlehensbetrag angeben."),
    zinssatz: zinssatzOpt(),
    zinsbindungBis: datumOpt(),
    rate: euroOpt(),
    beginn: datumOpt(),
    ende: datumOpt(),
    restschuld: euroOpt(),
    restschuldStand: datumOpt(),
    notiz: optText(2000),
  })
  .superRefine((d, ctx) => {
    if (d.beginn && endeVorBeginn({ beginn: d.beginn, ende: d.ende })) {
      ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende darf nicht vor dem Beginn liegen." });
    }
  })
  .transform(({ betrag, zinssatz, rate, restschuld, ...rest }) => ({
    ...rest,
    betragCent: betrag,
    zinssatzProzent: zinssatz,
    rateCent: rate,
    restschuldCent: restschuld,
  }));

export const grundsteuerSchema = z
  .object({
    jahr: jahrPflicht(),
    betrag: betragPflicht("Bitte den Jahresbetrag angeben."),
    aktenzeichen: optText(100),
    notiz: optText(2000),
  })
  .transform(({ betrag, ...rest }) => ({ ...rest, betragCent: betrag }));

export const buchungSchema = z
  .object({
    art: z.enum(BUCHUNGS_ARTEN, { error: `Bitte ${ART_BEZEICHNUNG.EINNAHME} oder ${ART_BEZEICHNUNG.AUSGABE} wählen.` }),
    kategorie: z.enum(BUCHUNGS_KATEGORIEN, { error: "Bitte eine Kategorie wählen." }),
    betrag: betragPflicht("Bitte den Betrag angeben."),
    datum: datumPflicht("Bitte das Datum angeben."),
    beschreibung: optText(500),
    /** leer = Vorgabe der Kategorie (src/lib/finanzen.ts) */
    steuerrelevant: freigabeOpt(),
    mietverhaeltnisId: optText(50),
    dokumentId: optText(50),
    /**
     * § 35a EStG (Paket „steuer“): HAUSHALTSNAHE_DIENSTLEISTUNG, HANDWERKERLEISTUNG oder leer; nur bei Ausgaben.
     * Unabhängig von „steuerrelevant“ (Vermietung). Fehlt das Feld, ist es leer (der Dienst ersetzt alle Felder).
     */
    steuerermaessigung: z
      .union([z.enum(STEUERERMAESSIGUNGEN), z.literal("")], { error: MELDUNG_35A })
      .nullish()
      .transform((w) => w || null),
    /** davon Lohnanteil in Euro, nur mit Kennzeichen */
    lohnanteil: euroOpt(),
  })
  .superRefine((b, ctx) => {
    if (b.steuerermaessigung && b.art !== "AUSGABE") {
      ctx.addIssue({ code: "custom", path: ["steuerermaessigung"], message: "Ein Kennzeichen nach § 35a gibt es nur bei Ausgaben." });
    }
    if (b.lohnanteil !== null && !b.steuerermaessigung) {
      ctx.addIssue({ code: "custom", path: ["lohnanteil"], message: "Einen Lohnanteil gibt es nur mit Kennzeichen nach § 35a." });
    }
    if (b.lohnanteil !== null && b.lohnanteil < 0) {
      ctx.addIssue({ code: "custom", path: ["lohnanteil"], message: "Der Lohnanteil kann nicht negativ sein." });
    }
    if (b.lohnanteil !== null && b.betrag > 0 && b.lohnanteil > b.betrag) {
      ctx.addIssue({ code: "custom", path: ["lohnanteil"], message: "Der Lohnanteil kann nicht größer als der Betrag sein." });
    }
    if (!kategoriePasstZuArt(b.kategorie, b.art)) {
      ctx.addIssue({
        code: "custom",
        path: ["kategorie"],
        message: `„${KATEGORIE_BEZEICHNUNG[b.kategorie]}“ passt nicht zu „${ART_BEZEICHNUNG[b.art]}“.`,
      });
    }
  })
  .transform(({ betrag, lohnanteil, steuerermaessigung, ...rest }) => ({
    ...rest,
    betragCent: betrag,
    steuerermaessigung,
    lohnanteilCent: steuerermaessigung ? lohnanteil : null,
  }));

export type DarlehenDaten = z.output<typeof darlehenSchema>;
export type GrundsteuerDaten = z.output<typeof grundsteuerSchema>;
export type BuchungDaten = z.output<typeof buchungSchema>;
