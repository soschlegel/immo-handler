// Zod-Schemata der Neuvermietungen (Paket „neuvermietung“). Eingaben als Texte (Formular bzw. REST/MCP nach Umsetzung).

import { z } from "zod";
import { EINKOMMENS_FRAGEN, TIERE } from "@/lib/neuvermietung/angebot";
import { EingabeFehler } from "@/server/access/fehler";
import { leseFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { datumOpt, euroOpt, jaNeinOpt, optText } from "./schemata";

const leerIstNull = (w: unknown) => (w === "" ? null : w);

/** Angebot und Vorgaben für Links; es ändern sich nur die übergebenen Felder. */
export const angebotSchema = z
  .object({
    kaltmiete: euroOpt(),
    kalteNebenkosten: euroOpt(),
    heizkosten: euroOpt(),
    haushaltsstrom: euroOpt(),
    kaution: euroOpt(),
    freiAb: datumOpt(),
    tiere: z.preprocess(leerIstNull, z.enum(TIERE, { error: `Bitte ${TIERE.join(", ")} oder nichts angeben.` }).nullable().optional()),
    linkAnschrift: jaNeinOpt(),
    linkZimmer: jaNeinOpt(),
    linkFlaeche: jaNeinOpt(),
    einkommensFrage: z.enum(EINKOMMENS_FRAGEN, { error: "Bitte wählen, wie nach dem Einkommen gefragt wird." }),
    schwelle: euroOpt(),
    notiz: optText(4000),
  })
  .partial();
export type AngebotEingabe = z.output<typeof angebotSchema>;

export const abschlussSchema = z.object({ mietverhaeltnisId: optText(50) });

export interface NeuvermietungFilter {
  /** Vorgabe „offen“ */
  zustand?: "offen" | "abgeschlossen" | "alle";
  ort?: FinanzOrt;
  seite?: number;
  proSeite?: number;
  offset?: number;
}

/** Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler. */
export function leseNeuvermietungFilter(roh: Record<string, unknown>): NeuvermietungFilter {
  const textAus = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : "");
  const fehler: Record<string, string> = {};
  const f: NeuvermietungFilter = {};
  const zustand = textAus("zustand");
  if (zustand) {
    if (zustand === "offen" || zustand === "abgeschlossen" || zustand === "alle") f.zustand = zustand;
    else fehler.zustand = "Bitte offen, abgeschlossen oder alle angeben.";
  }
  const ort = { ort: textAus("ort"), wohnobjektId: textAus("wohnobjekt"), wohnungId: textAus("wohnung") };
  if (ort.ort || ort.wohnobjektId || ort.wohnungId) {
    try {
      f.ort = leseFinanzOrt(ort);
    } catch {
      fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
    }
  }
  if (/^\d{1,6}$/.test(textAus("seite"))) f.seite = Number(textAus("seite"));
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
