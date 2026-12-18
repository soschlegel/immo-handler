// Zod-Schema der Kontakte (Eingaben als Texte aus Formularen oder JSON). Der Ort steht nicht im Schema:
// Er wird beim Anlegen getrennt übergeben und ist danach fest.

import { z } from "zod";
import { KONTAKT_ROLLEN } from "@/lib/kontakt-rolle";
import { freigabeOpt } from "./dokument-schemata";
import { optEmail, optText } from "./schemata";

export const MELDUNG_NAME_ODER_FIRMA = "Bitte einen Namen oder eine Firma angeben.";

export const kontaktSchema = z
  .object({
    rolle: z.enum(KONTAKT_ROLLEN, { error: "Bitte eine Rolle wählen." }),
    bezeichnung: optText(200),
    name: optText(200),
    firma: optText(200),
    email: optEmail(),
    telefon: optText(50),
    mobil: optText(50),
    anschrift: optText(500),
    notiz: optText(2000),
    fuerMieter: freigabeOpt(),
  })
  .superRefine((k, ctx) => {
    if (!k.name && !k.firma) ctx.addIssue({ code: "custom", path: ["name"], message: MELDUNG_NAME_ODER_FIRMA });
  })
  // In der Datenbank ist `name` Pflicht; ohne Namen (nur Firma) wird ein leerer Text gespeichert.
  .transform(({ name, ...rest }) => ({ ...rest, name: name ?? "" }));

export type KontaktDaten = z.output<typeof kontaktSchema>;
