// Suche über REST (GET /api/v1/suche) und MCP (Werkzeug „suche“): Parameter lesen und den Dienst `suche`
// aufrufen. Auszüge sind Listen von Abschnitten `{ text, treffer }` (fremde Inhalte, nie als HTML ausgeben).

import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { suche, type SuchEingabe } from "@/server/dienste/suche";
import { SUCH_ORT_ARTEN, type SuchOrt } from "@/server/suche/orte";
import { QUELLEN_INFO } from "@/server/suche/quellen";

export const SUCH_PARAMETER = ["q", "quelle", "anzahl", ...SUCH_ORT_ARTEN] as const;

const MELDUNG_ORT = `Höchstens einer der Filter ${SUCH_ORT_ARTEN.join(", ")}.`;

/** Parameter (Texte oder Zahlen) → Eingabe des Dienstes; Unbekanntes ist ein Fehler. */
export function leseSuchParameter(roh: Record<string, unknown>): SuchEingabe {
  const unbekannt = Object.keys(roh).filter((k) => !(SUCH_PARAMETER as readonly string[]).includes(k));
  if (unbekannt.length > 0) throw new EingabeFehler(Object.fromEntries(unbekannt.map((k) => [k, "Unbekannter Parameter."])));
  const orte = SUCH_ORT_ARTEN.filter((a) => typeof roh[a] === "string" && (roh[a] as string).trim() !== "");
  if (orte.length > 1) throw new EingabeFehler({ [orte[1]]: MELDUNG_ORT }, MELDUNG_ORT);
  const ort: SuchOrt | null = orte[0] ? { art: orte[0], id: (roh[orte[0]] as string).trim() } : null;
  return { q: roh.q ?? "", quelle: roh.quelle, anzahl: roh.anzahl, ort };
}

export async function sucheUeberApi(akteur: Akteur, roh: Record<string, unknown>) {
  return suche(akteur, leseSuchParameter(roh));
}

export const QUELLEN_NAMEN = QUELLEN_INFO.map((q) => q.name);
