// Zod-Schemata für Zähler und Zählerstände. Eingaben als Texte (Formular) oder aus REST/MCP nach Umsetzung; Ausgaben
// mit den Prisma-Feldnamen. Der Ort eines Zählers steht nicht im Schema (finanz-ort.ts, danach fest).

import { z } from "zod";
import {
  ERFASSBARE_QUELLEN,
  leseStand,
  MELDUNG_STAND,
  QUELLE_BEZEICHNUNG,
  ZAEHLER_ART_BEZEICHNUNG,
  ZAEHLER_ARTEN,
  type ZaehlerstandQuelle,
} from "@/lib/zaehler";
import { datumOpt, datumPflicht, optText, pflichtText } from "./schemata";

const MELDUNG_ART = `Bitte eine Art wählen: ${ZAEHLER_ARTEN.map((a) => ZAEHLER_ART_BEZEICHNUNG[a]).join(", ")}.`;
export const MELDUNG_QUELLE = `Bitte eine Quelle wählen: ${ERFASSBARE_QUELLEN.map((q) => QUELLE_BEZEICHNUNG[q]).join(", ")}. Stände aus Übergaben entstehen nur über das Übergabeprotokoll.`;

export const zaehlerSchema = z
  .object({
    art: z.enum(ZAEHLER_ARTEN, { error: MELDUNG_ART }),
    nummer: pflichtText("Bitte die Zählernummer angeben.", 60),
    /** leer = Vorgabe je Art */
    einheit: optText(20),
    lage: optText(100),
    eingebautAm: datumOpt(),
    ausgebautAm: datumOpt(),
    notiz: optText(2000),
  })
  .superRefine((v, ctx) => {
    if (v.eingebautAm && v.ausgebautAm && v.ausgebautAm.getTime() < v.eingebautAm.getTime()) {
      ctx.addIssue({ code: "custom", path: ["ausgebautAm"], message: "Der Ausbau darf nicht vor dem Einbau liegen." });
    }
  });

export type ZaehlerDaten = z.output<typeof zaehlerSchema>;

export function standPflicht() {
  return pflichtText(MELDUNG_STAND, 30).transform((s, ctx) => {
    const stand = leseStand(s);
    if (stand === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_STAND });
      return z.NEVER;
    }
    return stand;
  });
}

export const zaehlerstandSchema = z.object({
  datum: datumPflicht("Bitte das Datum der Ablesung angeben."),
  stand: standPflicht(),
  /** leer = MANUELL */
  quelle: optText(20).transform((s, ctx) => {
    if (s === null) return "MANUELL" as ZaehlerstandQuelle;
    if (!(ERFASSBARE_QUELLEN as readonly string[]).includes(s)) {
      ctx.addIssue({ code: "custom", message: MELDUNG_QUELLE });
      return z.NEVER;
    }
    return s as ZaehlerstandQuelle;
  }),
  notiz: optText(1000),
});

export type ZaehlerstandDaten = z.output<typeof zaehlerstandSchema>;
