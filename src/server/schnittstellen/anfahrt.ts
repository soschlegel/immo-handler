// „Anfahrt erfassen“ für REST (POST /api/v1/wohnungen/{id}/anfahrt) und MCP (erfasse_anfahrt), Paket „steuer2“. Nur
// Eingabe und Ausgabe; Regeln im Dienst `src/server/dienste/anfahrten.ts` (dieselbe Funktion wie in der Web-Oberfläche).

import { z } from "zod";
import { ANFAHRT_GRUENDE } from "@/lib/fahrten/anfahrt";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { erfasseAnfahrt } from "@/server/dienste/anfahrten";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { pruefeEingabe, type Felder } from "./eingabe";
import { datum, mitAussenNamen, tag, text } from "./gemeinsam";

export const ANFAHRT_FELDER: Felder = {
  datum: datum().describe("Tag der Fahrt, JJJJ-MM-TT."),
  grund: z.enum(ANFAHRT_GRUENDE, { error: `Bitte einen Grund angeben: ${ANFAHRT_GRUENDE.join(", ")}.` }).describe(`Anlass: ${ANFAHRT_GRUENDE.join(", ")}.`),
  naeheres: text().describe("Optional, kurz; bei SONSTIGES Pflicht, z. B. „Schlüssel abgeholt“."),
  entfernungKm: z
    .number({ error: "Bitte die Entfernung in Kilometern als Zahl angeben, z. B. 23." })
    .nullable()
    .optional()
    .describe("Einfache Entfernung in Kilometern (höchstens eine Nachkommastelle). Ohne Angabe gilt entfernungKm des Wohnobjekts; fehlt sie dort, Fehler."),
  hinUndZurueck: z.boolean({ error: "Bitte true oder false angeben." }).optional().describe("Hin- und Rückfahrt (Vorgabe true): einfache Entfernung × 2."),
  entfernungSpeichern: z.boolean({ error: "Bitte true oder false angeben." }).optional().describe("true: entfernungKm als Vorgabe am Wohnobjekt speichern."),
  weitereWohnungIds: z
    .array(z.string().max(50), { error: "Bitte eine Liste von Ids angeben." })
    .max(200)
    .optional()
    .describe("Weitere Einheiten desselben Wohnobjekts, für die die Fahrt auch war: Der Betrag wird gleichmäßig aufgeteilt, nicht doppelt gezählt."),
};

export const ANFAHRT_BESCHREIBUNG =
  "Erfasst EINE Fahrt zu einer Einheit als normale Buchung (AUSGABE, FAHRTKOSTEN): Strecke × Kilometersatz des Jahres (Einstellungen › Steuer, Vorgabe 0,30 € je gefahrenem Kilometer). Der Betrag ergibt sich immer aus Strecke und Satz; die Antwort nennt den Rechenweg. Ist für das Jahr kein Satz eingetragen, gilt der letzte bekannte, und hinweis sagt das – bitte an den Nutzer weitergeben. Bei mehreren Einheiten eine Buchung je Einheit mit ihrem Teil. Keine eigene Fahrtenliste: Vorher mit liste_buchungen (kategorie=FAHRTKOSTEN) prüfen, ob die Fahrt schon erfasst ist. Ob statt des Kilometersatzes nur die Entfernungspauschale gilt (sehr regelmäßige Fahrten), entscheidet die App nicht.";

const AUSSEN = (feld: string) => ({ entfernung: "entfernungKm", weitereEinheiten: "weitereWohnungIds" })[feld] ?? feld;

/** Die Einheit wird vor der Eingabe geprüft (fremd → 404); `eingabe` darf erst danach gelesen werden (REST-Rumpf). */
export async function erfasseAnfahrtAussen(a: Akteur, wohnungId: string, eingabe: unknown | (() => Promise<unknown>)) {
  verlangeSchreiben(a);
  await holeWohnung(a, wohnungId);
  const { entfernungKm, weitereWohnungIds, ...rest } = pruefeEingabe(ANFAHRT_FELDER, typeof eingabe === "function" ? await (eingabe as () => Promise<unknown>)() : eingabe);
  const r = await mitAussenNamen(
    () => erfasseAnfahrt(a, wohnungId, { ...rest, entfernung: typeof entfernungKm === "number" ? String(entfernungKm) : null, weitereEinheiten: weitereWohnungIds }),
    AUSSEN,
  );
  return {
    betragCent: r.betragCent,
    rechenweg: r.rechenweg,
    hinweis: r.hinweis,
    entfernungGespeichert: r.entfernungGespeichert,
    buchungen: r.buchungen.map((b) => ({
      id: b.id,
      wohnungId: b.wohnungId,
      betragCent: b.betragCent,
      datum: tag(b.datum),
      beschreibung: b.beschreibung,
      steuerrelevant: b.steuerrelevant,
    })),
  };
}
