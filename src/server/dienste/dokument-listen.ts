// Listen der Dokumente und Orte zum Umhängen (Paket „pflege3“: aus dokumente.ts gelöst). Sicht nur über sicht.ts,
// Bestand nur über bestand.ts.

import { ORT_FELD, ortGibtEsNicht, ortFelder, type Ort, type OrtArt } from "@/lib/dokument-ort";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { fassungsSchluessel, gruppiereFassungen } from "@/lib/dokumente/fassungen";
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
import { amOrtBedingung } from "@/server/dokumente/am-ort";
import { filterBedingung, type DokumentFilter as OrteFilter } from "@/server/dokumente/filter";
import { EINTRAG_AUSWAHL, NEUESTE_ZUERST, zuEintraegen, type EintragRoh } from "@/server/dokumente/eintrag";
import { titelVorschlaegeFuer } from "@/server/dokumente/titel";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { VORGANG_SPALTEN } from "@/lib/vorgang/vorgang";
import { vorgangsAngabenFuer } from "@/server/vorgang/laden";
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
  geschuetzt: true,
  mitUnterschriftsbild: true,
  loeschenAb: true,
} as const;

/** Ohne die Bezüge, aus denen `eintrag` entsteht. */
function ohneBezuege<T extends EintragRoh>(d: T) {
  const weg = ["wohnobjekt", "wohnung", "mietverhaeltnis", "abrechnung", "vertragsunterschrift", "mietvertragsentwuerfe", "aufhebungsvertraege", "buchungen", "schadenId", "schadenRolle"] as const;
  return Object.fromEntries(Object.entries(d).filter(([k]) => !(weg as readonly string[]).includes(k))) as Omit<T, (typeof weg)[number]>;
}

/**
 * Dokumente genau eines Orts. Paket „steuer“ (Entscheidung des Eigentümers): Mit `mitSchreiben` an einem
 * Mietverhältnis auch die Schreiben (Rolle „Anschreiben“) seiner Nebenkostenabrechnungen – dasselbe Dokument, keine
 * Kopie; es bleibt an der Abrechnung (`anAbrechnung` nennt Id und Jahr für den Verweis). Paket „dokumente2“: `eintrag` für
 * Abschnitte, Stand und Fassungen, `titelVorschlag`, wenn der Titel nach Dateiname aussieht.
 */
export async function listeDokumente(akteur: Akteur, ort: Ort, optionen: { mitSchreiben?: boolean } = {}) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, ortFelder(ort), "lesen", ortGibtEsNicht(ort.art));
  const liste = await db.dokument.findMany({
    where: undBereich(amOrtBedingung(ort, optionen.mitSchreiben), dokumentImBereich(await ladeSicht(akteur))),
    select: { ...LISTEN_FELDER, ...EINTRAG_AUSWAHL, version: true },
    orderBy: [...NEUESTE_ZUERST],
  });
  const eintraege = await zuEintraegen(db, liste);
  const vorschlaege = await titelVorschlaegeFuer(db, ort, eintraege.filter((d) => d.ort?.id === ort.id));
  return liste.map((d, i) => ({
    ...ohneBezuege(d),
    anAbrechnung: optionen.mitSchreiben && ort.art === "mietverhaeltnis" && d.abrechnung ? { id: d.abrechnung.id, jahr: d.abrechnung.jahr } : null,
    eintrag: eintraege[i],
    titelVorschlag: vorschlaege.get(d.id) ?? null,
  }));
}

export interface DokumentFilter extends Omit<OrteFilter, "kategorie"> {
  kategorie?: (typeof KATEGORIEN)[number];
  /** Seite: ab Eintrag `offset`, höchstens `anzahl` (Standard und Grenze 200). */
  offset?: number;
  anzahl?: number;
}

/**
 * Dokumente über alle Orte mit optionalen Filtern (REST und MCP), neueste zuerst, ohne Text: eine Seite und die
 * Gesamtzahl der Treffer, je Dokument mit `eintrag` (Dokumentauswahl, Abschnitt, Fassungen). Sortierung stabil (Id zuletzt), damit beim Blättern nichts doppelt kommt oder fehlt.
 */
export async function listeDokumenteGefiltert(akteur: Akteur, filter: DokumentFilter = {}) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const where = undBereich(filterBedingung(filter), dokumentImBereich(s));
  const [zeilen, gesamt] = await Promise.all([
    db.dokument.findMany({
      where,
      select: {
        ...LISTEN_FELDER,
        ...EINTRAG_AUSWAHL,
        version: true,
        geaendertAm: true,
        emailId: true,
        ...VORGANG_SPALTEN,
      },
      orderBy: [...NEUESTE_ZUERST],
      skip: Math.max(Math.floor(filter.offset ?? 0), 0),
      take: Math.min(Math.max(filter.anzahl ?? 200, 1), 200),
    }),
    db.dokument.count({ where }),
  ]);
  const eintraege = await zuEintraegen(db, zeilen);
  const vorgaenge = await vorgangsAngabenFuer(db, s, zeilen);
  return { eintraege: zeilen.map((d, i) => ({ ...ohneBezuege(d), eintrag: eintraege[i], zuVorgang: vorgaenge.get(d.id) ?? null })), gesamt };
}

/** Id der neuesten Fassung (null: das Dokument ist die neueste oder steht für sich) und die Ids der älteren. */
export interface FassungsAngabe {
  fassungVon: string | null;
  aeltereFassungen: string[];
}

/**
 * Paket „dokumente2“: Fassungen zu Dokumenten einer Seite (REST und MCP), Regel in `src/lib/dokumente/fassungen.ts`. Verglichen
 * wird mit allen Dokumenten derselben Orte im Bereich der Person, nicht nur mit denen der Seite.
 */
export async function fassungenFuer(akteur: Akteur, eintraege: readonly DokumentEintrag[]): Promise<Map<string, FassungsAngabe>> {
  verlangeLesen(akteur);
  const orte = new Map<OrtArt, Set<string>>();
  for (const d of eintraege) {
    if (!d.ort || fassungsSchluessel(d) === null) continue;
    orte.set(d.ort.art, (orte.get(d.ort.art) ?? new Set()).add(d.ort.id));
  }
  if (orte.size === 0) return new Map();
  const zeilen = await db.dokument.findMany({
    where: undBereich({ OR: [...orte].map(([art, ids]) => ({ [ORT_FELD[art]]: { in: [...ids] } })) }, dokumentImBereich(await ladeSicht(akteur))),
    select: EINTRAG_AUSWAHL,
    orderBy: [...NEUESTE_ZUERST],
  });
  return new Map(
    gruppiereFassungen(await zuEintraegen(db, zeilen)).flatMap(({ neueste, aeltere }): [string, FassungsAngabe][] =>
      aeltere.length === 0
        ? []
        : [[neueste.id, { fassungVon: null, aeltereFassungen: aeltere.map((d) => d.id) }], ...aeltere.map((d): [string, FassungsAngabe] => [d.id, { fassungVon: neueste.id, aeltereFassungen: [] }])],
    ),
  );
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
        wohnungId: true,
        beginn: true,
        ende: true,
        wohnung: { select: { bezeichnung: true } },
        mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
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
