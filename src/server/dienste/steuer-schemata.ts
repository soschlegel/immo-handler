// Zod-Schemata des Pakets „steuer“: Abschreibungsreihen und geplante Zuführung zur Erhaltungsrücklage. Eingaben als
// Texte aus Formularen (Euro-Text, Prozent, Datum) oder aus REST/MCP nach Umsetzung; Ausgaben mit Prisma-Feldnamen.

import { z } from "zod";
import { leseProzentInBp } from "@/lib/prozent";
import { endeVorBeginn } from "@/lib/zeitraum";
import { datumOpt, datumPflicht, euroOpt, euroPflicht, optText, pflichtText } from "./schemata";
import { jahrPflicht } from "./finanz-schemata";

export const MELDUNG_SATZ = "Bitte einen Satz in Prozent wie 2 oder 2,5 angeben (größer 0, höchstens 100).";

/** Satz in Prozent („2“, „2,5 %“) → Basispunkte (1 bis 10 000). */
function satzPflicht() {
  return pflichtText(MELDUNG_SATZ, 20).transform((s, ctx) => {
    const bp = leseProzentInBp(s, { min: 1, max: 10_000, punktOhneStellen: true });
    if (bp === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_SATZ });
      return z.NEVER;
    }
    return bp;
  });
}

export const abschreibungSchema = z
  .object({
    bezeichnung: pflichtText("Bitte eine Bezeichnung angeben, z. B. „Kauf 2024“.", 200),
    bemessung: euroPflicht("Bitte die Bemessungsgrundlage angeben (Gebäudeanteil der Anschaffungskosten).").refine((c) => c > 0, "Bitte einen Betrag größer 0 angeben."),
    satz: satzPflicht(),
    beginn: datumPflicht("Bitte den Beginn angeben (Monat der Anschaffung bzw. Fertigstellung)."),
    ende: datumOpt(),
    notiz: optText(2000),
  })
  .superRefine((d, ctx) => {
    if (endeVorBeginn({ beginn: d.beginn, ende: d.ende })) {
      ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende darf nicht vor dem Beginn liegen." });
    }
  })
  .transform(({ bemessung, satz, ...rest }) => ({ ...rest, bemessungCent: bemessung, satzBp: satz }));

export type AbschreibungDaten = z.output<typeof abschreibungSchema>;

/** Geplante Zuführung laut Wirtschaftsplan; ein leerer Betrag löscht den Eintrag. */
export const ruecklagenplanSchema = z.object({
  jahr: jahrPflicht(),
  betrag: euroOpt().refine((c) => c === null || c >= 0, "Bitte einen Betrag ab 0 angeben, z. B. 780,00."),
  notiz: optText(500),
});
