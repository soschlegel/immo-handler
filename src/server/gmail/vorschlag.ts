// Vorschlag beim Zuordnen einer E-Mail von Hand (Paket „dokumente“). Reine Funktion auf der automatischen Zuordnung (`ordneZu`), damit
// beide dieselben Adressen, dieselbe Reihenfolge und dieselbe Wahl des Mietverhältnisses kennen. Der Unterschied: Wo die Automatik
// mangels Eindeutigkeit keinen Ort setzt (Hausverwaltung oder Kontakt mit mehreren Wohnobjekten), nennt der Vorschlag alle – ein Mensch
// wählt. Zugeordnet wird hier nichts.

import type { Ort } from "@/lib/dokument-ort";
import { massgeblicheAdressen, ordneZu, type MailKopf, type ZuordnungsDaten } from "./zuordnung";

export interface MailOrtsVorschlag {
  ort: Ort;
  grund: string;
}

/** Mehr stehen besser in der Liste als über dem Feld. */
export const MAX_VORSCHLAEGE = 4;

const BEZUG = {
  mieter: "Mieter",
  kontakt: "Kontakt",
  hausverwaltung: "Hausverwaltung",
} as const;

export function schlageOrteVor(mail: MailKopf, daten: ZuordnungsDaten): MailOrtsVorschlag[] {
  const z = ordneZu(mail, daten);
  if (z.stufe === "keine") return [];
  const eigene = massgeblicheAdressen(mail, daten.eigeneAdressen)[0] !== mail.vonAdresse.toLowerCase();
  const grund =
    z.stufe === "regel-adresse" || z.stufe === "regel-domain"
      ? `Regel für ${eigene ? "den Empfänger" : "diesen Absender"}`
      : `${eigene ? "Empfänger" : "Absender"} ist als ${BEZUG[z.stufe]} hinterlegt`;
  const fest: Ort | null = z.mietverhaeltnisId
    ? { art: "mietverhaeltnis", id: z.mietverhaeltnisId }
    : z.wohnungId
      ? { art: "wohnung", id: z.wohnungId }
      : z.wohnobjektId
        ? { art: "wohnobjekt", id: z.wohnobjektId }
        : null;
  if (fest) return [{ ort: fest, grund }];
  const objekte = z.kontaktId
    ? (daten.kontakte.find((k) => k.id === z.kontaktId)?.wohnobjektIds ?? [])
    : (daten.hausverwaltungen.find((h) => h.id === z.hausverwaltungId)?.wohnobjektIds ?? []);
  if (objekte.length > MAX_VORSCHLAEGE) return [];
  return objekte.map((id) => ({ ort: { art: "wohnobjekt", id }, grund }));
}
