// Filter über Dokumente mehrerer Orte (REST, MCP und die Liste „Alle Dokumente“): eine Bedingung für alle. Den Bereich der Person hängt
// der Dienst an (`dokumentBedingung` aus sicht.ts).

import type { DokumentKategorie, Prisma } from "@/generated/prisma/client";
import { dokumentImJahrBedingung } from "@/lib/belege/jahr-bedingung";
import { ORT_FELD, type Ort } from "@/lib/dokument-ort";
import type { Bezug } from "@/lib/vorgang/vorgang";
import { bezugBedingung, mitVorgangBedingung } from "@/server/vorgang/laden";

export interface DokumentFilter {
  /** Nur Dokumente genau an diesem Ort (mit `mitUntergeordneten` auch an den untergeordneten Orten). */
  ort?: Ort | null;
  /**
   * Bei Wohnobjekt, Wohnung oder Mietverhältnis auch die Dokumente der untergeordneten Orte (Wohnungen,
   * Mietverhältnisse, Abrechnungen). Standard: nein.
   */
  mitUntergeordneten?: boolean;
  kategorie?: DokumentKategorie;
  /** Jahr nach der Regel der Jahresmappe, Sicht „angefallen“ (`jahr-bedingung.ts`) */
  jahr?: number | null;
  /** Datum des Dokuments ab bzw. bis (einschließlich); Dokumente ohne Datum fallen dann heraus. */
  von?: Date | null;
  bis?: Date | null;
  /** true: nur Dokumente ohne Datum („ohne Belegdatum“ der Jahresmappe) */
  ohneBelegdatum?: boolean;
  /** true: nur für Mieter freigegebene */
  fuerMieter?: boolean;
  /** true: nur Dokumente ohne ausgelesenen Text (z. B. Scans); false: nur mit Text */
  ohneText?: boolean;
  /** true: nur E-Mail-Anhänge; false: nur andere */
  ausEmail?: boolean;
  /** Paket „vorgang“: alles an diesem Vorgang bzw. dieser Abrechnung */
  bezug?: Bezug | null;
  /** true: nur mit Vorgang (eine Abrechnung als Ort zählt mit); false: nur ohne */
  mitVorgang?: boolean;
  /** Teil von Titel oder Dateiname (ohne Groß-/Kleinschreibung) */
  suche?: string;
}

/** Bedingung für einen Ort; `mitUntergeordneten`: auch Dokumente an Wohnungen, Mietverhältnissen und Abrechnungen darunter. */
function ortBedingung(ort: Ort, mitUntergeordneten: boolean): Prisma.DokumentWhereInput {
  const direkt = { [ORT_FELD[ort.art]]: ort.id };
  if (!mitUntergeordneten) return direkt;
  if (ort.art === "wohnobjekt") {
    const w = { wohnobjektId: ort.id };
    return { OR: [direkt, { wohnung: w }, { mietverhaeltnis: { wohnung: w } }, { abrechnung: { wohnung: w } }] };
  }
  if (ort.art === "wohnung") return { OR: [direkt, { mietverhaeltnis: { wohnungId: ort.id } }, { abrechnung: { wohnungId: ort.id } }] };
  if (ort.art === "mietverhaeltnis") return { OR: [direkt, { abrechnung: { mietverhaeltnisId: ort.id } }] };
  return direkt;
}

function enthaelt(text: string): Prisma.StringFilter {
  return { contains: text.slice(0, 200).replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
}

export function filterBedingung(filter: DokumentFilter): Prisma.DokumentWhereInput {
  const und: Prisma.DokumentWhereInput[] = [];
  if (filter.ort) und.push(ortBedingung(filter.ort, filter.mitUntergeordneten === true));
  if (filter.kategorie) und.push({ kategorie: filter.kategorie });
  if (filter.jahr) und.push(dokumentImJahrBedingung(filter.jahr));
  if (filter.von) und.push({ datum: { gte: filter.von } });
  if (filter.bis) und.push({ datum: { lte: filter.bis } });
  if (filter.ohneBelegdatum === true) und.push({ datum: null });
  if (filter.fuerMieter === true) und.push({ fuerMieter: true });
  if (filter.ohneText === true) und.push({ OR: [{ text: null }, { text: "" }] });
  if (filter.ohneText === false) und.push({ AND: [{ text: { not: null } }, { text: { not: "" } }] });
  if (filter.ausEmail === true) und.push({ emailId: { not: null } });
  if (filter.ausEmail === false) und.push({ emailId: null });
  if (filter.bezug) und.push(bezugBedingung(filter.bezug).dokument);
  if (filter.mitVorgang !== undefined) und.push(mitVorgangBedingung(filter.mitVorgang));
  const suche = filter.suche?.trim();
  if (suche) und.push({ OR: [{ titel: enthaelt(suche) }, { dateiname: enthaelt(suche) }] });
  return und.length ? { AND: und } : {};
}
