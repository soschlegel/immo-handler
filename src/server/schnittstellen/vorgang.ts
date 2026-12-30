// Vorgang in REST und MCP (Paket „vorgang“): Feld zum Setzen, Filter der Listen und die Zahlen an den Vorgängen selbst. Außen heißt ein Vorgang
// „art:id“, z. B. „schaden:abc“; die Regeln prüft src/server/vorgang/zuordnen.ts.

import { BEZUG_ARTEN, leseBezug, VORGANG_ARTEN, vorgangSchluessel, type Bezug, type VorgangAngabe } from "@/lib/vorgang/vorgang";
import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { zaehleVorgangsPost } from "@/server/dienste/vorgaenge";
import type { Filter, FilterDef } from "./arten";
import { text } from "./gemeinsam";

const ARTEN = VORGANG_ARTEN.join(", ");

export const VORGANG_BESCHREIBUNG = `Vorgang zusätzlich zum Ort, als „art:id“ (${ARTEN}), z. B. „schaden:<Id>“; höchstens einer, muss zum Ort passen (dasselbe Haus bzw. dieselbe Einheit). Eine Abrechnung ist der Ort (abrechnungId).`;

export const VORGANG_FELD_AENDERN = text().describe(`${VORGANG_BESCHREIBUNG} null löst die Zuordnung; ohne Angabe bleibt sie, außer das Umhängen macht sie unpassend.`);

export const VORGANG_FILTER: FilterDef[] = [
  { name: "vorgang", typ: "text", beschreibung: `Nur, was zu diesem Vorgang gehört, als „art:id“ (${BEZUG_ARTEN.join(", ")}), z. B. „schaden:<Id>“.` },
  { name: "mitVorgang", typ: "boolean", beschreibung: "true: nur mit Vorgang (eine Abrechnung als Ort zählt mit); false: nur ohne." },
];

/** Ungültiges ist ein Fehler, damit nie still ungefiltert geantwortet wird. */
export function vorgangAusFilter(f: Filter): { bezug: Bezug | null; mitVorgang: boolean | undefined } {
  const bezug = f.vorgang === undefined ? null : leseBezug(f.vorgang);
  if (f.vorgang !== undefined && !bezug) {
    const m = `Bitte den Vorgang als „art:id“ angeben (${BEZUG_ARTEN.join(", ")}).`;
    throw new EingabeFehler({ vorgang: m }, m);
  }
  return { bezug, mitVorgang: typeof f.mitVorgang === "boolean" ? f.mitVorgang : undefined };
}

/** null: keiner – oder einer, den die Person nicht sehen darf */
export function vorgangAus(v: VorgangAngabe | null | undefined) {
  return v ? { art: v.art, id: v.id, titel: v.titel } : null;
}

/** Zahlen am Vorgang; die Listen dazu liefern die Filter, seitenweise. */
export async function zugeordnetAus(a: Akteur, bezug: Bezug) {
  const zahl = await zaehleVorgangsPost(a, bezug);
  return { ...zahl, hinweis: `Einzeln: liste_emails bzw. liste_dokumente mit vorgang="${vorgangSchluessel(bezug)}".` };
}
