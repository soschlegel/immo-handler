// Vorschläge beim Tippen und Schnellziele der Suchseite (Paket „suche“): Einheiten, Wohnobjekte, Mieter, Interessenten und Kontakte mit
// kurzen Verweisen daneben, dazu Funktionen der App („Schlüssel eintragen“). Lesen ab VIEWER; Mieter werden abgelehnt.
//
// - Quellen, Bedingungen und eingeschränkte Sicht sind dieselben wie in `suche`; Dokumente und E-Mails sucht erst die volle Suche.
// - Nichts wird gespeichert oder protokolliert, auch nicht der Suchbegriff.
// - Funktionen: `src/lib/such-funktionen.ts`. Braucht eine einen Ort, nennt der Dienst passende Einheiten bzw. Mieter – aus den übrigen
//   Wörtern der Eingabe („Schlüssel WE 1“), ohne solche die Einheiten im Bestand, wenn es wenige sind.

import { ansichtVon, sichtbarFuer } from "@/lib/ansicht/bereiche";
import { heute as heuteBerechnen } from "@/lib/datum";
import { bereiteSuchanfrageAuf } from "@/lib/suche";
import { findeFunktionen, type FunktionsTreffer } from "@/lib/such-funktionen";
import { funktionenZuerst, istZielQuelle, nurGenannte, ordneZiele } from "@/lib/such-rang";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, darfVerwalten, type Akteur } from "@/server/access/regeln";
import { BESTAND_WOHNUNG } from "@/server/access/bestand";
import { istEingeschraenkt, ladeSicht, undBereich, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { aktuellBedingung } from "./gemeinsam";
import { benenneOrte, ortSchluessel } from "@/server/suche/orte";
import { QUELLEN, type RohTreffer, type SuchKontext } from "@/server/suche/quellen";
import { ladeOrtsstaende, schnellzieleDerEinheit, schnellzieleDesMieters, sprungort, type Schnellziel } from "@/server/suche/schnellziele";
import { suchSicht } from "@/server/suche/such-sicht";

export type { Schnellziel } from "@/server/suche/schnellziele";

const MAX_ZIELE = 8;
const MAX_FUNKTIONEN = 4;
/** Orte je Funktion zu einem genannten Ort bzw. zur Auswahl ohne genannten Ort */
const MAX_ORTE = 3;
const MAX_AUSWAHL = 8;

export interface ZielVorschlag {
  quelle: string;
  id: string;
  titel: string;
  untertitel: string | null;
  link: string;
  schnellziele: Schnellziel[];
}

export interface FunktionsVorschlag {
  id: string;
  titel: string;
  /** Seite der Funktion bzw. Liste, in der man den Ort wählt */
  link: string;
  /** wo die Funktion steht, wenn sie einen Ort braucht („an der Einheit, Überblick“) */
  wo: string | null;
  /** direkter Sprung an Orte, die zur Eingabe passen */
  orte: Schnellziel[];
  /** Es gibt mehr Einheiten, als hier stehen: Bezeichnung dazuschreiben */
  weitere: boolean;
}

export interface Vorschlaege {
  ziele: ZielVorschlag[];
  funktionen: FunktionsVorschlag[];
  funktionenZuerst: boolean;
}

const LEER: Vorschlaege = { ziele: [], funktionen: [], funktionenZuerst: false };

/** Quellen nacheinander: kleine Abfragen, schont den Verbindungs-Pool. */
async function sucheIn(namen: (name: string) => boolean, k: SuchKontext): Promise<(RohTreffer & { quelle: string })[]> {
  const treffer: (RohTreffer & { quelle: string })[] = [];
  for (const q of QUELLEN) if (namen(q.name)) treffer.push(...(await q.suche(k)).map((t) => ({ ...t, quelle: q.name })));
  return treffer;
}

const mvAus = (t: { quelle: string; ort: RohTreffer["ort"] }) => (t.quelle === "mieter" && t.ort?.art === "mietverhaeltnis" ? t.ort.id : null);

/** Kurze Verweise neben Einheiten und Mietern; Schlüssel ist „quelle:id“ des Treffers. */
export async function schnellzieleFuer(akteur: Akteur, treffer: { quelle: string; id: string; ort: { art: string; id: string } | null }[]): Promise<Map<string, Schnellziel[]>> {
  verlangeLesen(akteur);
  const wohnungen = treffer.filter((t) => t.quelle === "wohnungen").map((t) => t.id);
  const mieter = treffer.flatMap((t) => (t.quelle === "mieter" && t.ort?.art === "mietverhaeltnis" ? [{ id: t.id, mv: t.ort.id }] : []));
  const staende = await ladeOrtsstaende(await ladeSicht(akteur), { wohnungen, mietverhaeltnisse: mieter.map((m) => m.mv) });
  const sichtbar = sichtbarFuer(akteur);
  const heute = heuteBerechnen();
  const ziele = new Map<string, Schnellziel[]>();
  for (const o of staende) if (wohnungen.includes(o.wohnungId)) ziele.set(`wohnungen:${o.wohnungId}`, schnellzieleDerEinheit(o, heute, sichtbar));
  if (sichtbar("mietverhaeltnisse")) {
    for (const m of mieter) {
      const o = staende.find((s) => s.mietverhaeltnisse.some((x) => x.id === m.mv));
      if (o) ziele.set(`mieter:${m.id}`, schnellzieleDesMieters(m.mv, o, sichtbar));
    }
  }
  return ziele;
}

/**
 * Einheiten (und Mieter) zu den Wörtern, die nicht zur Funktion gehören; ohne Wörter die ersten Einheiten im Bestand, für Funktionen am
 * Mieter nur bewohnte.
 */
async function orteZu(akteur: Akteur, rest: string, amMieter: boolean): Promise<{ wohnungen: string[]; mieter: string[]; gesamt: number }> {
  if (!rest) {
    const bewohnt = amMieter ? { mietverhaeltnisse: { some: aktuellBedingung(heuteBerechnen()) } } : {};
    const wo = undBereich({ ...BESTAND_WOHNUNG, ...bewohnt }, wohnungBedingung(await ladeSicht(akteur)));
    const liste = await db.wohnung.findMany({ where: wo, select: { id: true }, orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }, { id: "asc" }], take: MAX_AUSWAHL + 1 });
    return { wohnungen: liste.slice(0, MAX_AUSWAHL).map((w) => w.id), mieter: [], gesamt: liste.length };
  }
  const kontext = { text: rest, woerter: rest.toLowerCase().split(" "), bereich: null, sicht: await suchSicht(akteur), zeilen: MAX_ORTE * 2 };
  const treffer = nurGenannte(rest, ordneZiele(rest, await sucheIn((n) => n === "wohnungen" || n === "mieter", kontext), MAX_ORTE));
  return {
    wohnungen: treffer.filter((t) => t.quelle === "wohnungen").map((t) => t.id),
    mieter: treffer.flatMap((t) => mvAus(t) ?? []),
    gesamt: treffer.length,
  };
}

async function mitOrten(akteur: Akteur, treffer: FunktionsTreffer[]): Promise<FunktionsVorschlag[]> {
  const heute = heuteBerechnen();
  const sicht = await ladeSicht(akteur);
  // Je Wortrest eine Suche; die Auswahl ohne genannten Ort nur bei der besten Funktion, sonst würde die Liste lang.
  const gefunden = new Map<string, { staende: Awaited<ReturnType<typeof ladeOrtsstaende>>; wohnungen: string[]; mieter: string[]; gesamt: number }>();
  const vorschlaege: FunktionsVorschlag[] = [];
  for (const [nr, t] of treffer.entries()) {
    const f = t.funktion;
    if (f.braucht === undefined) {
      vorschlaege.push({ id: f.id, titel: f.titel, link: f.href, wo: null, orte: [], weitere: false });
      continue;
    }
    const orte: Schnellziel[] = [];
    let weitere = false;
    if (t.rest || (nr === 0 && t.genau)) {
      let g = gefunden.get(t.rest);
      if (!g) {
        const o = await orteZu(akteur, t.rest, f.braucht === "mietverhaeltnis");
        g = { ...o, staende: await ladeOrtsstaende(sicht, { wohnungen: o.wohnungen, mietverhaeltnisse: o.mieter }) };
        gefunden.set(t.rest, g);
      }
      const { staende } = g;
      const gemeint = [
        ...g.wohnungen.flatMap((id) => staende.filter((s) => s.wohnungId === id).map((s) => ({ s, mv: undefined }))),
        ...g.mieter.flatMap((mv) => staende.filter((s) => s.mietverhaeltnisse.some((m) => m.id === mv)).map((s) => ({ s, mv }))),
      ];
      for (const { s, mv } of gemeint) {
        if (f.rolle && !(f.braucht === "wohnobjekt" ? s.objektAendern : s.aendern)) continue;
        if (s.kandidat && f.braucht === "mietverhaeltnis") continue;
        const ort = sprungort(s, heute, mv);
        const href = f.sprung(ort);
        if (!href || orte.some((x) => x.href === href)) continue;
        const namen = f.braucht === "mietverhaeltnis" ? s.mietverhaeltnisse.find((m) => m.id === ort.mietverhaeltnisId)?.namen : null;
        orte.push({ text: f.braucht === "wohnobjekt" ? s.objektName : [s.bezeichnung, namen || s.objektName].join(" · "), href });
      }
      weitere = !t.rest && g.gesamt > MAX_AUSWAHL;
    }
    vorschlaege.push({ id: f.id, titel: f.titel, link: f.auswahl, wo: f.wo, orte, weitere });
  }
  return vorschlaege;
}

/** Funktionen der App zur Eingabe, mit direkten Sprüngen an genannte Orte. */
export async function funktionenFuer(akteur: Akteur, q: unknown, ziele: readonly { quelle: string; titel: string }[] = []): Promise<{ funktionen: FunktionsVorschlag[]; zuerst: boolean }> {
  verlangeLesen(akteur);
  const a = bereiteSuchanfrageAuf(q);
  if (!a.ok) return { funktionen: [], zuerst: false };
  const sicht = { schreiben: darfSchreiben(akteur), verwalten: darfVerwalten(akteur), eingeschraenkt: istEingeschraenkt(akteur), ansicht: ansichtVon(akteur) };
  const treffer = findeFunktionen(a.text, sicht, MAX_FUNKTIONEN);
  const funktionen = await mitOrten(akteur, treffer);
  // Mit übrigen Wörtern zählt eine Funktion nur, wenn sie zu einem Ort führt – oder nichts anderes passt.
  const passend = funktionen.filter((f, i) => !treffer[i].rest || f.orte.length > 0);
  const zeige = passend.length > 0 || ziele.length > 0 ? passend : funktionen;
  const beste = treffer.find((t) => t.funktion.id === zeige[0]?.id);
  return { funktionen: zeige, zuerst: funktionenZuerst(a.text, ziele, !!beste && (beste.genau || zeige[0].orte.length > 0)) };
}

/** Vorschläge beim Tippen. Zu kurze oder zu lange Eingaben ergeben nichts, keinen Fehler. */
export async function schlageVor(akteur: Akteur, q: unknown): Promise<Vorschlaege> {
  verlangeLesen(akteur);
  const a = bereiteSuchanfrageAuf(q);
  if (!a.ok) return LEER;
  const sicht = await suchSicht(akteur);
  const roh = await sucheIn(istZielQuelle, { text: a.text, woerter: a.woerter, bereich: null, sicht, zeilen: MAX_ZIELE });
  const treffer = ordneZiele(a.text, roh, MAX_ZIELE);
  const [orte, schnellziele, f] = await Promise.all([
    benenneOrte(treffer.flatMap((t) => (t.ort ? [t.ort] : []))),
    schnellzieleFuer(akteur, treffer),
    funktionenFuer(akteur, q, treffer),
  ]);
  return {
    ziele: treffer.map((t) => ({
      quelle: t.quelle,
      id: t.id,
      titel: t.titel,
      untertitel: [t.quelle === "mieter" ? null : t.untertitel, t.ort ? orte.get(ortSchluessel(t.ort))?.bezeichnung : null].filter(Boolean).join(" · ") || null,
      link: t.link,
      schnellziele: schnellziele.get(`${t.quelle}:${t.id}`) ?? [],
    })),
    funktionen: f.funktionen,
    funktionenZuerst: f.zuerst,
  };
}
