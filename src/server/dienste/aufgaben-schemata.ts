// Zod-Schemata für Aufgaben und Verträge. Eingaben als Texte aus Formularen (Datum, Euro-Text, „ja“/„nein“) oder
// aus REST/MCP nach Umsetzung; Ausgaben mit den Prisma-Feldnamen. Der Ort steht nicht im Schema: Er wird beim
// Anlegen getrennt gelesen (finanz-ort.ts) und ist danach fest.

import { z } from "zod";
import {
  AUFGABEN_PRIORITAETEN,
  AUFGABEN_STATUS,
  PRIORITAET_BEZEICHNUNG,
  STATUS_BEZEICHNUNG,
  type AufgabenPrioritaet,
  type AufgabenStatus,
} from "@/lib/aufgaben";
import { VERTRAGS_KATEGORIEN } from "@/lib/vertraege";
import { endeVorBeginn } from "@/lib/zeitraum";
import { freigabeOpt } from "./dokument-schemata";
import { datumOpt, euroOpt, ganzzahlOpt, optText, pflichtText } from "./schemata";

export const MELDUNG_STATUS = `Bitte einen Status wählen: ${AUFGABEN_STATUS.map((s) => STATUS_BEZEICHNUNG[s]).join(", ")}.`;
const MELDUNG_PRIORITAET = `Bitte eine Priorität wählen: ${AUFGABEN_PRIORITAETEN.map((p) => PRIORITAET_BEZEICHNUNG[p]).join(", ")}.`;

/** Wert aus einer festen Liste; leer = nicht angegeben (null). */
function auswahlOpt<T extends string>(werte: readonly T[], meldung: string) {
  return optText(30).transform((s, ctx) => {
    if (s === null) return null;
    if (!(werte as readonly string[]).includes(s)) {
      ctx.addIssue({ code: "custom", message: meldung });
      return z.NEVER;
    }
    return s as T;
  });
}

export const aufgabeSchema = z.object({
  titel: pflichtText("Bitte einen Titel angeben."),
  beschreibung: optText(4000),
  /** leer = OFFEN beim Anlegen, beim Ändern bleibt der gespeicherte Status */
  status: auswahlOpt<AufgabenStatus>(AUFGABEN_STATUS, MELDUNG_STATUS),
  /** leer = MITTEL beim Anlegen, beim Ändern bleibt die gespeicherte Priorität */
  prioritaet: auswahlOpt<AufgabenPrioritaet>(AUFGABEN_PRIORITAETEN, MELDUNG_PRIORITAET),
  kategorie: optText(100),
  faelligAm: datumOpt(),
  mietverhaeltnisId: optText(50),
  kontaktId: optText(50),
  emailId: optText(50),
});

export const aufgabenStatusSchema = z.object({
  status: auswahlOpt<AufgabenStatus>(AUFGABEN_STATUS, MELDUNG_STATUS).refine((s) => s !== null, MELDUNG_STATUS),
});

/** Entscheidungen zum Kündigungstermin (Paket „weiterlaufen“): Fehlt ein Feld, bleibt der gespeicherte Wert; leer bzw. null = nein bzw. kein Termin. */
const VERTRAG_ENTSCHEIDUNGEN = {
  sollWeiterlaufen: z
    .union([z.boolean(), z.string()], { error: "Bitte ja oder nein angeben." })
    .nullish()
    .transform((w) => (w === undefined ? undefined : w === true || ["on", "true", "ja", "1"].includes(String(w).toLowerCase()))),
  nichtKuendigenTermin: datumOpt().optional(),
};

/** Eine der beiden Entscheidungen für sich (Schnellaktion). */
export const vertragEntscheidungSchema = z
  .object(VERTRAG_ENTSCHEIDUNGEN)
  .refine((e) => (e.sollWeiterlaufen === undefined) !== (e.nichtKuendigenTermin === undefined), "Bitte genau eine Entscheidung angeben.");

export const vertragSchema = z
  .object({
    kategorie: z.enum(VERTRAGS_KATEGORIEN, { error: "Bitte eine Kategorie wählen." }),
    name: pflichtText("Bitte einen Namen angeben, z. B. „Wohngebäudeversicherung“."),
    anbieter: optText(),
    vertragsnummer: optText(100),
    beginn: datumOpt(),
    ende: datumOpt(),
    kuendigungsfristMonate: ganzzahlOpt(0, 120, "Bitte die Kündigungsfrist in Monaten angeben (0 bis 120)."),
    verlaengerungMonate: ganzzahlOpt(1, 120, "Bitte die Verlängerung in Monaten angeben (1 bis 120)."),
    jahreskosten: euroOpt(),
    /** reine Angabe; leer = nein */
    umlagefaehig: freigabeOpt(),
    ...VERTRAG_ENTSCHEIDUNGEN,
    notiz: optText(2000),
    dokumentId: optText(50),
  })
  .superRefine((v, ctx) => {
    if (v.beginn && endeVorBeginn({ beginn: v.beginn, ende: v.ende })) {
      ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende darf nicht vor dem Beginn liegen." });
    }
    if (v.verlaengerungMonate !== null && !v.ende) {
      ctx.addIssue({ code: "custom", path: ["ende"], message: "Für eine automatische Verlängerung bitte das Ende angeben." });
    }
  })
  .transform(({ jahreskosten, umlagefaehig, ...rest }) => ({
    ...rest,
    jahreskostenCent: jahreskosten,
    umlagefaehig: umlagefaehig ?? false,
  }));

export type AufgabeDaten = z.output<typeof aufgabeSchema>;
export type VertragDaten = z.output<typeof vertragSchema>;
