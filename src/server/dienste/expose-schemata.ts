// Zod-Schemata des Pakets „Exposé“: Angaben fürs Exposé einer Einheit und Energieausweis-Angaben. Eingaben als
// Formular-Texte oder JSON; Ausgaben fertig für Prisma (Cent, Date, Dezimal als Text mit Punkt).

import { z } from "zod";
import {
  EFFIZIENZKLASSEN,
  ENERGIEAUSWEIS_ARTEN,
  freieMerkmaleAusText,
  istMerkmal,
  MERKMAL_SCHLUESSEL,
  pruefeRundgangUrl,
} from "@/lib/expose";
import { datumOpt, dezimalOpt, euroOpt, ganzzahlOpt, jaNeinOpt, optEmail, optText } from "./schemata";

/** Liste aus JSON-Array oder Formular-Text (Komma- bzw. zeilengetrennt). */
function liste(trenner: RegExp) {
  return z
    .union([z.array(z.string({ error: "Bitte Texte angeben." })), z.string(), z.null()], { error: "Bitte eine Liste angeben." })
    .optional()
    .transform((w) => (w === undefined ? undefined : w === null ? [] : Array.isArray(w) ? w : w.split(trenner)))
    .transform((w) => (w === undefined ? undefined : w.map((s) => s.trim()).filter(Boolean)));
}

const merkmale = liste(/,/).superRefine((w, ctx) => {
  const falsch = (w ?? []).filter((m) => !istMerkmal(m));
  if (falsch.length) ctx.addIssue({ code: "custom", message: `Unbekannte Merkmale: ${falsch.join(", ")}. Erlaubt: ${MERKMAL_SCHLUESSEL.join(", ")}.` });
});

const freieMerkmale = z
  .union([z.array(z.string()), z.string(), z.null()], { error: "Bitte eine Liste oder einen Text (ein Punkt je Zeile) angeben." })
  .optional()
  .transform((w) => (w === undefined ? undefined : w === null ? [] : freieMerkmaleAusText(Array.isArray(w) ? w.join("\n") : w)))
  .superRefine((w, ctx) => {
    if (w && w.length > 30) ctx.addIssue({ code: "custom", message: "Höchstens 30 freie Punkte." });
    if (w?.some((p) => p.length > 100)) ctx.addIssue({ code: "custom", message: "Je Punkt höchstens 100 Zeichen." });
  });

const rundgang = optText(500).transform((s, ctx) => {
  if (s === null) return null;
  const r = pruefeRundgangUrl(s);
  if (!r.ok) {
    ctx.addIssue({ code: "custom", message: r.meldung });
    return z.NEVER;
  }
  return r.url;
});

/** Angaben fürs Exposé. Alle Felder optional: Beim Speichern ändern sich nur die übergebenen. */
export const exposeSchema = z
  .object({
    ueberschrift: optText(150),
    beschreibung: optText(8000),
    ausstattungText: optText(4000),
    lageText: optText(4000),
    sonstiges: optText(4000),
    merkmale,
    freieMerkmale,
    kaltmiete: euroOpt(),
    nebenkosten: euroOpt(),
    kaution: euroOpt(),
    freiAb: datumOpt(),
    kontaktName: optText(200),
    kontaktEmail: optEmail(),
    kontaktTelefon: optText(50),
    rundgangUrl: rundgang,
    titelbildId: optText(50),
    grundrissId: optText(50),
    fotoReihenfolge: liste(/,/).superRefine((w, ctx) => {
      if (w && w.length > 200) ctx.addIssue({ code: "custom", message: "Zu viele Einträge." });
    }),
  })
  .partial();

export type ExposeDaten = z.output<typeof exposeSchema>;

const art = z
  .union([z.enum(ENERGIEAUSWEIS_ARTEN), z.literal(""), z.null()], { error: "Bitte Bedarfs- oder Verbrauchsausweis wählen." })
  .optional()
  .transform((w) => (w === "" || w === undefined ? null : w));

const klasse = z
  .union([z.enum(EFFIZIENZKLASSEN), z.literal(""), z.null()], { error: `Bitte eine Effizienzklasse wählen: ${EFFIZIENZKLASSEN.join(", ")}.` })
  .optional()
  .transform((w) => (w === "" || w === undefined ? null : w));

/** Energieausweis-Angaben; ohne vorliegenden Ausweis fallen alle Angaben daraus weg. */
export const energieausweisSchema = z
  .object({
    liegtVor: jaNeinOpt(),
    art,
    kennwert: dezimalOpt(1, 10_000),
    energietraeger: optText(100),
    baujahr: ganzzahlOpt(1000, 2200, "Bitte ein Jahr wie 1994 angeben."),
    effizienzklasse: klasse,
    gueltigBis: datumOpt(),
    notiz: optText(2000),
  })
  .transform((a) => {
    const liegtVor = a.liegtVor ?? true;
    if (liegtVor) return { ...a, liegtVor };
    return { ...a, liegtVor, art: null, kennwert: null, energietraeger: null, baujahr: null, effizienzklasse: null, gueltigBis: null };
  });

export type EnergieausweisDaten = z.output<typeof energieausweisSchema>;
