// Zod-Schema der Kontakte (Eingaben als Texte aus Formularen oder JSON). Der Ort steht nicht im Schema: Er wird beim Anlegen
// getrennt gelesen (kontakte.ts) und danach nur über die Zuordnungen geändert (kontakt-objekte.ts).

import { z } from "zod";
import { KONTAKT_ROLLEN } from "@/lib/kontakt-rolle";
import { GEWERKE, hatGewerke } from "@/lib/kontakte/gewerk";
import { freigabeOpt } from "./dokument-schemata";
import { optEmail, optText } from "./schemata";

export const MELDUNG_NAME_ODER_FIRMA = "Bitte einen Namen oder eine Firma angeben.";
export const MELDUNG_GEWERK_ROLLE = "Gewerke und „bevorzugt“ gibt es nur bei Handwerkern und Versorgern.";

/** Liste („[…]“ aus JSON) oder Ankreuzfelder des Formulars („gewerke.0.wert“); fehlt sie, ist sie leer. */
const gewerkeListe = z.preprocess(
  (w) => (Array.isArray(w) ? w.map((x) => (typeof x === "object" && x !== null && "wert" in x ? x.wert : x)) : (w ?? [])),
  z.array(z.enum(GEWERKE, { error: `Bitte Gewerke aus der Liste wählen: ${GEWERKE.join(", ")}.` }), { error: "Bitte eine Liste von Gewerken angeben." }).transform((l) => GEWERKE.filter((g) => l.includes(g))),
);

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
    gewerke: gewerkeListe,
    bevorzugt: freigabeOpt().transform((w) => w ?? false),
    fuerMieter: freigabeOpt(),
  })
  .superRefine((k, ctx) => {
    if (!k.name && !k.firma) ctx.addIssue({ code: "custom", path: ["name"], message: MELDUNG_NAME_ODER_FIRMA });
    if (!hatGewerke(k.rolle) && (k.gewerke.length > 0 || k.bevorzugt)) ctx.addIssue({ code: "custom", path: ["gewerke"], message: MELDUNG_GEWERK_ROLLE });
  })
  // In der Datenbank ist `name` Pflicht; ohne Namen (nur Firma) wird ein leerer Text gespeichert.
  .transform(({ name, ...rest }) => ({ ...rest, name: name ?? "" }));

export type KontaktDaten = z.output<typeof kontaktSchema>;
