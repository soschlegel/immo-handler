// Listen der Dokumente und Orte zum Umhängen (Paket „pflege3“: aus dokumente.ts gelöst). Sicht nur über sicht.ts,
// Bestand nur über bestand.ts.

import type { Prisma } from "@/generated/prisma/client";
import { ORT_BEZEICHNUNG, ORT_FELD, ortFelder, type Ort } from "@/lib/dokument-ort";
import { auswahlObjektBedingung, auswahlWohnungBedingung } from "@/server/access/bestand";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  anWohnungBedingung,
  dokumentBedingung as dokumentImBereich,
  ladeSicht,
  objektEintraegeBedingung,
  undBereich,
  verlangeOrt,
  wohnungBedingung,
} from "@/server/access/sicht";
import { db } from "@/server/db";
import type { KATEGORIEN } from "./dokument-schemata";

/** Felder für Listen (ohne Text und KI-Ergebnis). */
const LISTEN_FELDER = {
  id: true,
  titel: true,
  kategorie: true,
  datum: true,
  dateiname: true,
  mimeTyp: true,
  groesse: true,
  kiStatus: true,
  textQuelle: true,
  ocrStatus: true,
  fuerMieter: true,
  abrechnungsRolle: true,
  notiz: true,
  erstelltAm: true,
} as const;


/**
 * Dokumente genau eines Orts. Paket „steuer“ (Entscheidung des Eigentümers): Mit `mitSchreiben` an einem
 * Mietverhältnis auch die Schreiben (Rolle „Anschreiben“) seiner Nebenkostenabrechnungen – dasselbe Dokument, keine
 * Kopie; es bleibt an der Abrechnung (`anAbrechnung` nennt Id und Jahr für den Verweis).
 */
export async function listeDokumente(akteur: Akteur, ort: Ort, optionen: { mitSchreiben?: boolean } = {}) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, ortFelder(ort), "lesen", `Diese(s) ${ORT_BEZEICHNUNG[ort.art]} gibt es nicht.`);
  const schreiben: Prisma.DokumentWhereInput | null =
    optionen.mitSchreiben && ort.art === "mietverhaeltnis"
      ? { abrechnungsRolle: "ANSCHREIBEN", abrechnung: { art: "NEBENKOSTEN", mietverhaeltnisId: ort.id } }
      : null;
  const liste = await db.dokument.findMany({
    where: undBereich(schreiben ? { OR: [ortFelder(ort), schreiben] } : ortFelder(ort), dokumentImBereich(await ladeSicht(akteur))),
    select: { ...LISTEN_FELDER, abrechnung: { select: { id: true, jahr: true } } },
    orderBy: [{ datum: { sort: "desc", nulls: "last" } }, { erstelltAm: "desc" }, { id: "asc" }],
  });
  return liste.map(({ abrechnung, ...d }) => ({ ...d, anAbrechnung: schreiben && abrechnung ? abrechnung : null }));
}

export interface DokumentFilter {
  /** Nur Dokumente genau an diesem Ort (mit `mitUntergeordneten` auch an den untergeordneten Orten). */
  ort?: Ort | null;
  /**
   * Bei Wohnobjekt, Wohnung oder Mietverhältnis auch die Dokumente der untergeordneten Orte (Wohnungen,
   * Mietverhältnisse, Abrechnungen). Standard: nein.
   */
  mitUntergeordneten?: boolean;
  kategorie?: (typeof KATEGORIEN)[number];
  /** Datum des Dokuments ab bzw. bis (einschließlich); Dokumente ohne Datum fallen dann heraus. */
  von?: Date | null;
  bis?: Date | null;
  /** true: nur Dokumente ohne ausgelesenen Text (z. B. Scans); false: nur mit Text */
  ohneText?: boolean;
  /** true: nur E-Mail-Anhänge; false: nur andere */
  ausEmail?: boolean;
  /** Teil von Titel oder Dateiname (ohne Groß-/Kleinschreibung) */
  suche?: string;
  /** Seite: ab Eintrag `offset`, höchstens `anzahl` (Standard und Grenze 200). */
  offset?: number;
  anzahl?: number;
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

function dokumentBedingung(filter: DokumentFilter): Prisma.DokumentWhereInput {
  const und: Prisma.DokumentWhereInput[] = [];
  if (filter.ort) und.push(ortBedingung(filter.ort, filter.mitUntergeordneten === true));
  if (filter.kategorie) und.push({ kategorie: filter.kategorie });
  if (filter.von) und.push({ datum: { gte: filter.von } });
  if (filter.bis) und.push({ datum: { lte: filter.bis } });
  if (filter.ohneText === true) und.push({ OR: [{ text: null }, { text: "" }] });
  if (filter.ohneText === false) und.push({ AND: [{ text: { not: null } }, { text: { not: "" } }] });
  if (filter.ausEmail === true) und.push({ emailId: { not: null } });
  if (filter.ausEmail === false) und.push({ emailId: null });
  const suche = filter.suche?.trim();
  if (suche) und.push({ OR: [{ titel: enthaelt(suche) }, { dateiname: enthaelt(suche) }] });
  return und.length ? { AND: und } : {};
}

/**
 * Dokumente über alle Orte mit optionalen Filtern (REST und MCP), neueste zuerst, ohne Text: eine Seite und die
 * Gesamtzahl der Treffer. Sortierung stabil (Id zuletzt), damit beim Blättern nichts doppelt kommt oder fehlt.
 */
export async function listeDokumenteGefiltert(akteur: Akteur, filter: DokumentFilter = {}) {
  verlangeLesen(akteur);
  const where = undBereich(dokumentBedingung(filter), dokumentImBereich(await ladeSicht(akteur)));
  const [eintraege, gesamt] = await Promise.all([
    db.dokument.findMany({
      where,
      select: {
        ...LISTEN_FELDER,
        version: true,
        geaendertAm: true,
        wohnobjektId: true,
        wohnungId: true,
        mietverhaeltnisId: true,
        abrechnungId: true,
        emailId: true,
      },
      orderBy: [{ datum: { sort: "desc", nulls: "last" } }, { erstelltAm: "desc" }, { id: "asc" }],
      skip: Math.max(Math.floor(filter.offset ?? 0), 0),
      take: Math.min(Math.max(filter.anzahl ?? 200, 1), 200),
    }),
    db.dokument.count({ where }),
  ]);
  return { eintraege, gesamt };
}

/**
 * Mögliche Orte zum Umhängen (für die Auswahl im Formular). Paket „kaufrechner“: nur Bestand, mit
 * `auchKandidaten` zusätzlich die Kaufkandidaten.
 */
export async function listeOrte(akteur: Akteur, optionen: { auchKandidaten?: boolean } = {}) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const auch = optionen.auchKandidaten === true;
  const wohnungStatus = auswahlWohnungBedingung(auch);
  const [objekte, wohnungen, mvs, abrechnungen] = await Promise.all([
    db.wohnobjekt.findMany({ where: undBereich(auswahlObjektBedingung(auch), objektEintraegeBedingung(s)), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.wohnung.findMany({
      where: undBereich(wohnungStatus, wohnungBedingung(s)),
      select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } },
      orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    }),
    db.mietverhaeltnis.findMany({
      where: undBereich({ wohnung: wohnungStatus }, anWohnungBedingung(s)),
      select: {
        id: true,
        beginn: true,
        wohnung: { select: { bezeichnung: true } },
        mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
      },
      orderBy: { beginn: "desc" },
    }),
    db.abrechnung.findMany({
      where: undBereich({ wohnung: wohnungStatus }, anWohnungBedingung(s)),
      select: { id: true, art: true, jahr: true, wohnung: { select: { bezeichnung: true } } },
      orderBy: [{ jahr: "desc" }, { art: "asc" }],
    }),
  ]);
  return { objekte, wohnungen, mvs, abrechnungen };
}
