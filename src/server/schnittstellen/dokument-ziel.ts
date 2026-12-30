// Ziel und Metadaten eines hochgeladenen bzw. zugeordneten Dokuments (MCP-Werkzeuge und REST „zuordnen“).
// Die Freigabe für Mieter gibt es hier bewusst nicht: Neues über die Schnittstellen ist erst einmal nur für die
// Verwaltung sichtbar; freigeben wie bisher in der Web-Oberfläche (oder `update_dokument`).

import { z } from "zod";
import { ABRECHNUNGS_ROLLEN } from "@/lib/abrechnungs-rolle";
import { KATEGORIEN } from "@/server/dienste/dokument-schemata";
import type { Felder } from "./eingabe";
import { VORGANG_BESCHREIBUNG } from "./vorgang";

const ORT = "Ziel: genau einer von wohnobjektId, wohnungId, mietverhaeltnisId, abrechnungId (Ids aus liste_wohnobjekte, liste_wohnungen, liste_mietverhaeltnisse, liste_abrechnungen).";
const id = () => z.string({ error: "Bitte eine Id angeben." }).min(1).max(50).optional().describe(ORT);

/** Ort und Metadaten; `kategorie` ist mit Ort Pflicht (prüft der Dienst). */
export const ZIEL_FELDER: Felder = {
  wohnobjektId: id(),
  wohnungId: id(),
  mietverhaeltnisId: id(),
  abrechnungId: id(),
  titel: z.string({ error: "Bitte einen Text angeben." }).max(200).optional().describe("Titel; ohne Angabe bildet die App einen lesbaren aus Kategorie, Jahr bzw. Datum und Ort, z. B. „Nebenkostenabrechnung 2024 – WE 12“."),
  kategorie: z
    .enum(KATEGORIEN, { error: `Bitte eine Kategorie angeben: ${KATEGORIEN.join(", ")}.` })
    .optional()
    .describe(`Pflicht mit Ziel. Eine von ${KATEGORIEN.join(", ")}.`),
  datum: z
    .string({ error: "Bitte ein Datum als JJJJ-MM-TT angeben." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum als JJJJ-MM-TT angeben.")
    .optional()
    .describe("Datum des Dokuments (JJJJ-MM-TT), z. B. Rechnungsdatum."),
  notiz: z.string({ error: "Bitte einen Text angeben." }).max(2000).optional().describe("Notiz zum Dokument."),
  abrechnungsRolle: z
    .enum(ABRECHNUNGS_ROLLEN, { error: `Bitte eine Rolle angeben: ${ABRECHNUNGS_ROLLEN.join(", ")}.` })
    .optional()
    .describe(`Nur mit abrechnungId: ${ABRECHNUNGS_ROLLEN.join(", ")}.`),
  vorgang: z.string({ error: "Bitte einen Text angeben." }).max(80).optional().describe(`Nur mit Ziel. ${VORGANG_BESCHREIBUNG}`),
};
