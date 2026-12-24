// Zod-Schemata des Pakets „steuer“: Abschreibungsreihen und geplante Zuführung zur Erhaltungsrücklage. Eingaben als
// Texte aus Formularen (Euro-Text, Prozent, Datum) oder aus REST/MCP nach Umsetzung; Ausgaben mit Prisma-Feldnamen.

import { z } from "zod";
import { leseProzentInBp } from "@/lib/prozent";
import { endeVorBeginn } from "@/lib/zeitraum";
import { MAX_NUTZUNGSDAUER } from "@/lib/steuer/bewegliche";
import { datumOpt, datumPflicht, euroOpt, euroPflicht, ganzzahlOpt, optText, pflichtText } from "./schemata";
import { jahrPflicht } from "./finanz-schemata";

export const MELDUNG_SATZ = "Bitte einen Satz in Prozent wie 2 oder 2,5 angeben (größer 0, höchstens 100).";

/** Satz in Prozent („2“, „2,5 %“) → Basispunkte (1 bis 10 000); leer = null (Pflicht nur bei Gebäuden). */
function satzOpt() {
  return optText(20).transform((s, ctx) => {
    if (s === null) return null;
    const bp = leseProzentInBp(s, { min: 1, max: 10_000, punktOhneStellen: true });
    if (bp === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_SATZ });
      return z.NEVER;
    }
    return bp;
  });
}

const MELDUNG_NUTZUNGSDAUER = `Bitte die Nutzungsdauer in ganzen Jahren angeben (1 bis ${MAX_NUTZUNGSDAUER}).`;

/**
 * Paket „steuer2“: Gebäude mit Satz, bewegliches Wirtschaftsgut (`art` BEWEGLICH) mit Nutzungsdauer – nie beides. Fehlt
 * `art`, gilt Gebäude (bisherige Formulare). `dokumentId` fehlt = bleibt, leer = kein Beleg. Bei BEWEGLICH steht `satzBp`
 * gerundet zur Auskunft (Pflichtspalte); gerechnet wird mit der Nutzungsdauer (`src/lib/steuer/bewegliche.ts`).
 */
export const abschreibungSchema = z
  .object({
    art: z
      .union([z.enum(["GEBAEUDE", "BEWEGLICH"]), z.literal("")], { error: "Bitte GEBAEUDE oder BEWEGLICH angeben." })
      .nullish()
      .transform((a) => a || ("GEBAEUDE" as const)),
    bezeichnung: pflichtText("Bitte eine Bezeichnung angeben, z. B. „Kauf 2024“.", 200),
    bemessung: euroPflicht("Bitte den Betrag angeben (Gebäude: Gebäudeanteil der Anschaffungskosten; bewegliches Wirtschaftsgut: Kaufpreis).").refine((c) => c > 0, "Bitte einen Betrag größer 0 angeben."),
    satz: satzOpt(),
    nutzungsdauer: ganzzahlOpt(1, MAX_NUTZUNGSDAUER, MELDUNG_NUTZUNGSDAUER),
    beginn: datumPflicht("Bitte den Beginn angeben (Monat der Anschaffung bzw. Fertigstellung)."),
    ende: datumOpt(),
    dokumentId: optText(50).optional(),
    notiz: optText(2000),
  })
  .superRefine((d, ctx) => {
    if (d.art === "BEWEGLICH") {
      if (d.nutzungsdauer === null) ctx.addIssue({ code: "custom", path: ["nutzungsdauer"], message: MELDUNG_NUTZUNGSDAUER });
      if (d.satz !== null) ctx.addIssue({ code: "custom", path: ["satz"], message: "Bei beweglichen Wirtschaftsgütern gilt die Nutzungsdauer, kein Satz." });
    } else {
      if (d.satz === null) ctx.addIssue({ code: "custom", path: ["satz"], message: MELDUNG_SATZ });
      if (d.nutzungsdauer !== null) ctx.addIssue({ code: "custom", path: ["nutzungsdauer"], message: "Eine Nutzungsdauer gibt es nur bei beweglichen Wirtschaftsgütern; beim Gebäude gilt der Satz." });
    }
    if (endeVorBeginn({ beginn: d.beginn, ende: d.ende })) {
      ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende darf nicht vor dem Beginn liegen." });
    }
  })
  .transform(({ bemessung, satz, nutzungsdauer, ...rest }) => ({
    ...rest,
    bemessungCent: bemessung,
    nutzungsdauerJahre: nutzungsdauer,
    satzBp: nutzungsdauer !== null ? Math.round(10_000 / nutzungsdauer) : (satz as number),
  }));

export type AbschreibungDaten = z.output<typeof abschreibungSchema>;

/** Geplante Zuführung laut Wirtschaftsplan; ein leerer Betrag löscht den Eintrag. */
export const ruecklagenplanSchema = z.object({
  jahr: jahrPflicht(),
  betrag: euroOpt().refine((c) => c === null || c >= 0, "Bitte einen Betrag ab 0 angeben, z. B. 780,00."),
  notiz: optText(500),
});
