// Unterschriebene Exemplare, Nachträge und Anlagen zum Mietvertrag (Paket „vertrag“). Regeln und Zustand:
// src/lib/mietvertrag/unterschrift.ts.
//
// - Ein Eintrag verknüpft ein Dokument (am Mietverhältnis oder an seiner Einheit) mit einem Vertrag: dem von der App
//   erzeugten (`mietvertragsentwurfId`) oder – ohne Entwurf – dem extern erstellten Vertrag des Mietverhältnisses.
//   Art VERTRAG: das unterschriebene Exemplar (je Vertrag höchstens eins); NACHTRAG, ANLAGE, SONSTIGES beliebig viele.
// - Wege zum Anhängen: Datei hochladen bzw. am Handy fotografieren (neues Dokument der Kategorie Mietvertrag am
//   Mietverhältnis, nie für Mieter freigegeben) oder ein schon abgelegtes Dokument wählen. Das erzeugte PDF (Fassung
//   ohne Unterschrift) und schon verknüpfte Dokumente sind nicht wählbar.
// - Rechte: lesen ab VIEWER, anhängen und ändern ab EDITOR (auch per Key, dann nur mit `dokumentId`), lösen ab EDITOR
//   nur in der Web-Oberfläche. Die Freigabe für Mieter bleibt allein am Dokument (Schalter in der Web-Oberfläche).
// - Wird das Dokument gelöscht, bleibt der Eintrag ohne Verweis: Der Zustand fällt sichtbar auf „erzeugt“ zurück.
// - Ein Nachtrag ändert keine Daten des Mietverhältnisses.
// - Aufhebungsvertrag (Paket „kuendigung“): dieselben Wege mit `aufhebungsvertragId`; Art AUFHEBUNG, Dokument der Kategorie
//   Korrespondenz, nur in der Web-Oberfläche. Listen zum Mietvertrag (auch REST/MCP) zeigen ihn nicht.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, heute } from "@/lib/datum";
import {
  exemplarTitel,
  MELDUNG_SEITE,
  pruefeUnterschriftDatum,
  VERTRAGSDOKUMENT_ARTEN,
  WEITERE_ARTEN,
  type VertragsdokumentArt,
} from "@/lib/mietvertrag/unterschrift";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { pruefeDokumentDatei } from "@/server/dokument-datei";
import { mitAbgelegterDatei } from "./beleg-buchung";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { erzeugeDokument, pruefeNeuesDokument, verlangeDokumentImBereich, type HochgeladeneDatei } from "./dokumente";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumOpt, datumPflicht, optText } from "./schemata";

export const UNBEKANNT = "Dieses Dokument zum Mietvertrag gibt es nicht.";
const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
const ENTWURF_UNBEKANNT = "Diesen Mietvertrag gibt es nicht.";
const AUFHEBUNG_UNBEKANNT = "Diesen Aufhebungsvertrag gibt es nicht.";
export const MELDUNG_QUELLE = "Bitte eine Datei hochladen bzw. fotografieren oder ein abgelegtes Dokument wählen.";
export const MELDUNG_ZWEI_QUELLEN = "Bitte entweder eine Datei hochladen oder ein abgelegtes Dokument wählen, nicht beides.";
export const MELDUNG_ERZEUGTES_PDF =
  "Das ist das von der App erzeugte PDF (Fassung ohne Unterschrift). Bitte den Scan oder das Foto des unterschriebenen Exemplars wählen.";
export const MELDUNG_SCHON_VERKNUEPFT = "Dieses Dokument ist schon mit einem Mietvertrag verknüpft.";
export const MELDUNG_FALSCHER_ORT = "Bitte ein Dokument dieses Mietverhältnisses oder seiner Einheit wählen.";
export const MELDUNG_EXEMPLAR_VORHANDEN = "Für diesen Vertrag ist schon ein unterschriebenes Exemplar verknüpft. Bitte dort ändern.";
export const MELDUNG_NUR_ERZEUGT = "Ein unterschriebenes Exemplar lässt sich erst an einen erzeugten Vertrag hängen.";
export const MELDUNG_AUFHEBUNG_NUR_WEB = "Unterschriften zum Aufhebungsvertrag trägt nur ein Mensch in der Web-Oberfläche ein, kein API-Key oder Assistent.";
const DATEI_FELD = "datei";

/** Ja/Nein aus Formular (letzter Wert, „ja“) oder JSON (true/false). */
const seite = z
  .union([z.boolean(), z.string()], { error: "Bitte true oder false angeben." })
  .nullish()
  .transform((w) => w === true || ["ja", "on", "true", "1"].includes(String(w ?? "").toLowerCase()));

const artFeld = z
  .union([z.enum(VERTRAGSDOKUMENT_ARTEN), z.literal("")], { error: `Bitte eine Art wählen: ${VERTRAGSDOKUMENT_ARTEN.join(", ")}.` })
  .nullish()
  .transform((w) => (w ? w : null));

const angabenSchema = z.object({
  unterschriebenAm: datumPflicht("Bitte das Datum der Unterschrift angeben."),
  vermieterUnterschrieben: seite,
  mieterUnterschrieben: seite,
  bezeichnung: optText(200),
  gueltigAb: datumOpt(),
  notiz: optText(2000),
  dokumentId: optText(60),
  art: artFeld,
});

const anlegenSchema = angabenSchema.extend({
  mietverhaeltnisId: optText(60),
  mietvertragsentwurfId: optText(60),
  aufhebungsvertragId: optText(60),
});

type Angaben = z.output<typeof angabenSchema>;

/** Fachregeln der Angaben (Datum, Seiten, Bezeichnung); sammelt alle Feldfehler. */
function pruefeRegeln(d: Angaben, art: VertragsdokumentArt, stichtag: Date) {
  const f: Record<string, string> = {};
  const datum = pruefeUnterschriftDatum(d.unterschriebenAm, stichtag);
  if (datum) f.unterschriebenAm = datum;
  if (!d.vermieterUnterschrieben && !d.mieterUnterschrieben) f.vermieterUnterschrieben = MELDUNG_SEITE;
  if (art !== "VERTRAG" && art !== "AUFHEBUNG" && !d.bezeichnung) f.bezeichnung = "Bitte eine Bezeichnung angeben, z. B. „Mieterhöhung ab 01.03.2027“.";
  if (Object.keys(f).length > 0) throw new EingabeFehler(f);
}

/** Datei prüfen wie jeder Upload (Typ am Inhalt, Größe; Fotos an den Maßen). */
const pruefeExemplarDatei = (datei: HochgeladeneDatei): string => pruefeDokumentDatei(datei, DATEI_FELD);

/** Paket „kuendigung“: Unterschriften zum Aufhebungsvertrag nie über Keys. */
function verlangeMenschBeiAufhebung(akteur: Akteur, art: VertragsdokumentArt) {
  if (art === "AUFHEBUNG" && akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_AUFHEBUNG_NUR_WEB);
}

/** Ein abgelegtes Dokument, das als Exemplar wählbar ist (am Mietverhältnis bzw. seiner Einheit, nicht erzeugt, frei). */
async function pruefeWaehlbar(tx: Tx | typeof db, mv: { id: string; wohnungId: string }, dokumentId: string, eigeneId?: string) {
  const dok = await tx.dokument.findUnique({
    where: { id: dokumentId },
    select: { id: true, mietverhaeltnisId: true, wohnungId: true, mietvertragsentwuerfe: { select: { id: true }, take: 1 }, aufhebungsvertraege: { select: { id: true }, take: 1 }, vertragsunterschrift: { select: { id: true } } },
  });
  if (!dok) throw new EingabeFehler({ dokumentId: "Dieses Dokument gibt es nicht." });
  if (dok.mietverhaeltnisId !== mv.id && dok.wohnungId !== mv.wohnungId) throw new EingabeFehler({ dokumentId: MELDUNG_FALSCHER_ORT });
  if (dok.mietvertragsentwuerfe.length > 0 || dok.aufhebungsvertraege.length > 0) throw new EingabeFehler({ dokumentId: MELDUNG_ERZEUGTES_PDF });
  if (dok.vertragsunterschrift && dok.vertragsunterschrift.id !== eigeneId) throw new EingabeFehler({ dokumentId: MELDUNG_SCHON_VERKNUEPFT });
}

async function ladeMv(tx: Tx | typeof db, id: string) {
  const mv = await tx.mietverhaeltnis.findUnique({ where: { id }, select: { id: true, wohnungId: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return mv;
}

/** Neues Dokument der Kategorie Mietvertrag am Mietverhältnis aus der Datei (nie für Mieter freigegeben). */
async function legeExemplarDokumentAn(tx: Tx, akteur: Akteur, mvId: string, art: VertragsdokumentArt, d: Angaben, abgelegt: Parameters<typeof erzeugeDokument>[3]) {
  const neu = pruefeNeuesDokument({ titel: exemplarTitel(art, d.bezeichnung), kategorie: art === "AUFHEBUNG" ? "KORRESPONDENZ" : "MIETVERTRAG", datum: datumZuEingabe(d.unterschriebenAm), mietverhaeltnisId: mvId });
  const dok = await erzeugeDokument(tx, akteur, neu, abgelegt, { herkunft: "vertragsdokument" });
  return dok.id;
}

function felder(d: Angaben, art: VertragsdokumentArt) {
  return {
    unterschriebenAm: d.unterschriebenAm,
    vermieterUnterschrieben: d.vermieterUnterschrieben,
    mieterUnterschrieben: d.mieterUnterschrieben,
    // Die Bezeichnung ist außer beim Vertrag Pflicht (CHECK); beim Aufhebungsvertrag steht sie fest.
    bezeichnung: art === "VERTRAG" ? null : art === "AUFHEBUNG" ? "Aufhebungsvertrag" : d.bezeichnung,
    gueltigAb: art === "VERTRAG" || art === "AUFHEBUNG" ? null : d.gueltigAb,
    notiz: d.notiz,
  };
}

export const VERTRAGSDOKUMENT_AUSWAHL = {
  id: true,
  version: true,
  mietverhaeltnisId: true,
  mietvertragsentwurfId: true,
  art: true,
  bezeichnung: true,
  dokumentId: true,
  unterschriebenAm: true,
  vermieterUnterschrieben: true,
  mieterUnterschrieben: true,
  gueltigAb: true,
  notiz: true,
  erstelltAm: true,
  geaendertAm: true,
  dokument: { select: { id: true, titel: true, kategorie: true, datum: true, notiz: true, fuerMieter: true, version: true, mietverhaeltnisId: true, wohnungId: true } },
} as const satisfies Prisma.VertragsunterschriftSelect;
const AUSWAHL = VERTRAGSDOKUMENT_AUSWAHL;

export type Vertragsdokument = Prisma.VertragsunterschriftGetPayload<{ select: typeof AUSWAHL }>;

const fehlerBeiDoppelt = (fehler: unknown) => {
  if (istDoppelt(fehler)) {
    const ziel = String((fehler as { meta?: { target?: unknown } }).meta?.target ?? "");
    if (ziel.includes("dokumentId")) return new EingabeFehler({ dokumentId: MELDUNG_SCHON_VERKNUEPFT });
    return new RegelFehler(MELDUNG_EXEMPLAR_VORHANDEN);
  }
  return fehler;
};

/**
 * Hängt ein unterschriebenes Dokument an: an einen erzeugten Vertrag (`mietvertragsentwurfId`) oder an den extern
 * erstellten Vertrag eines Mietverhältnisses (`mietverhaeltnisId` ohne Entwurf). Mit `datei` entsteht ein neues
 * Dokument, sonst wird `dokumentId` verknüpft.
 */
export async function haengeVertragsdokumentAn(akteur: Akteur, eingabe: unknown, datei: HochgeladeneDatei | null = null) {
  verlangeSchreiben(akteur);
  const d = pruefe(anlegenSchema, eingabe);
  const art: VertragsdokumentArt = d.aufhebungsvertragId ? "AUFHEBUNG" : (d.art ?? "VERTRAG");
  verlangeMenschBeiAufhebung(akteur, art);
  let mvId = d.mietverhaeltnisId;
  if (d.aufhebungsvertragId) {
    if (d.mietvertragsentwurfId) throw new EingabeFehler({ mietvertragsentwurfId: "Bitte entweder einen Mietvertrag oder einen Aufhebungsvertrag angeben." });
    const a = await db.aufhebungsvertrag.findUnique({ where: { id: d.aufhebungsvertragId }, select: { mietverhaeltnisId: true, status: true } });
    if (!a) throw new NichtGefundenFehler(AUFHEBUNG_UNBEKANNT);
    await verlangeOrt(akteur, { mietverhaeltnisId: a.mietverhaeltnisId }, "aendern", AUFHEBUNG_UNBEKANNT);
    if (a.status !== "ERZEUGT") throw new RegelFehler(MELDUNG_NUR_ERZEUGT);
    mvId = a.mietverhaeltnisId;
  }
  if (d.mietvertragsentwurfId) {
    const e = await db.mietvertragsentwurf.findUnique({ where: { id: d.mietvertragsentwurfId }, select: { mietverhaeltnisId: true, status: true } });
    if (!e) throw new NichtGefundenFehler(ENTWURF_UNBEKANNT);
    await verlangeOrt(akteur, { mietverhaeltnisId: e.mietverhaeltnisId }, "aendern", ENTWURF_UNBEKANNT);
    if (mvId && mvId !== e.mietverhaeltnisId) throw new EingabeFehler({ mietverhaeltnisId: "Der Vertrag gehört zu einem anderen Mietverhältnis." });
    if (e.status !== "ERZEUGT") throw new RegelFehler(MELDUNG_NUR_ERZEUGT);
    mvId = e.mietverhaeltnisId;
  }
  if (!mvId) throw new EingabeFehler({ mietverhaeltnisId: "Bitte das Mietverhältnis oder den Vertrag angeben." });
  await verlangeOrt(akteur, { mietverhaeltnisId: mvId }, "aendern", MV_UNBEKANNT);
  pruefeRegeln(d, art, heute());
  if (datei && d.dokumentId) throw new EingabeFehler({ dokumentId: MELDUNG_ZWEI_QUELLEN });
  if (!datei && !d.dokumentId) throw new EingabeFehler({ [DATEI_FELD]: MELDUNG_QUELLE, dokumentId: MELDUNG_QUELLE });
  if (d.dokumentId) await verlangeDokumentImBereich(akteur, d.dokumentId, "lesen");
  const mietverhaeltnisId = mvId;
  const entwurfId = d.mietvertragsentwurfId;
  const { aufhebungsvertragId } = d;

  const arbeit = async (tx: Tx, dokumentId: string | null) => {
    const mv = await ladeMv(tx, mietverhaeltnisId);
    if (art === "VERTRAG") {
      const schon = await tx.vertragsunterschrift.count({ where: { art: "VERTRAG", mietverhaeltnisId, mietvertragsentwurfId: entwurfId } });
      if (schon > 0) throw new RegelFehler(MELDUNG_EXEMPLAR_VORHANDEN);
    }
    if (aufhebungsvertragId && (await tx.vertragsunterschrift.count({ where: { aufhebungsvertragId } })) > 0) throw new RegelFehler(MELDUNG_EXEMPLAR_VORHANDEN);
    if (d.dokumentId) await pruefeWaehlbar(tx, mv, d.dokumentId);
    const neu = await tx.vertragsunterschrift.create({
      data: { mietverhaeltnisId, mietvertragsentwurfId: entwurfId, aufhebungsvertragId, art, dokumentId: dokumentId ?? d.dokumentId, ...felder(d, art) },
      select: AUSWAHL,
    });
    await auditEintrag(tx, akteur, "anhaengen", "Vertragsunterschrift", neu.id, {
      mietverhaeltnisId,
      mietvertragsentwurfId: entwurfId,
      ...(aufhebungsvertragId ? { aufhebungsvertragId } : {}),
      art,
      dokumentId: neu.dokumentId,
      neuesDokument: dokumentId !== null,
      vermieter: d.vermieterUnterschrieben,
      mieter: d.mieterUnterschrieben,
    });
    return neu;
  };

  try {
    if (datei) {
      const mimeTyp = pruefeExemplarDatei(datei);
      return await mitAbgelegterDatei(datei, mimeTyp, async (tx, abgelegt) => arbeit(tx, await legeExemplarDokumentAn(tx, akteur, mietverhaeltnisId, art, d, abgelegt)));
    }
    return await db.$transaction((tx) => arbeit(tx, null));
  } catch (fehler) {
    throw fehlerBeiDoppelt(fehler);
  }
}

async function ladeEintrag(id: string) {
  const e = await db.vertragsunterschrift.findUnique({ where: { id }, select: { mietverhaeltnisId: true, art: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  return e;
}

/**
 * Ändert Datum, Unterzeichner, Bezeichnung, „gilt ab“, Notiz (alle Felder werden ersetzt) und – mit `datei` oder
 * `dokumentId` – das verknüpfte Dokument; ohne beides bleibt es. Die Art VERTRAG bleibt; Nachtrag, Anlage und
 * Sonstiges lassen sich untereinander ändern.
 */
export async function aendereVertragsdokument(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown, datei: HochgeladeneDatei | null = null) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(angabenSchema, eingabe);
  const alt = await ladeEintrag(id);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", UNBEKANNT);
  verlangeMenschBeiAufhebung(akteur, alt.art);
  let art: VertragsdokumentArt = alt.art;
  if (d.art && d.art !== alt.art) {
    if (alt.art === "VERTRAG" || alt.art === "AUFHEBUNG" || !(WEITERE_ARTEN as readonly string[]).includes(d.art)) {
      throw new EingabeFehler({ art: "Das unterschriebene Exemplar des Vertrags bleibt ein Vertrag; Nachtrag, Anlage und Sonstiges lassen sich untereinander ändern." });
    }
    art = d.art;
  }
  pruefeRegeln(d, art, heute());
  if (datei && d.dokumentId) throw new EingabeFehler({ dokumentId: MELDUNG_ZWEI_QUELLEN });
  if (d.dokumentId) await verlangeDokumentImBereich(akteur, d.dokumentId, "lesen");

  const arbeit = async (tx: Tx, neuesDokument: string | null) => {
    const mv = await ladeMv(tx, alt.mietverhaeltnisId);
    if (d.dokumentId) await pruefeWaehlbar(tx, mv, d.dokumentId, id);
    const dokumentId = neuesDokument ?? d.dokumentId;
    const { count } = await tx.vertragsunterschrift.updateMany({
      where: { id, version },
      data: { ...felder(d, art), art, ...(dokumentId ? { dokumentId } : {}), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.vertragsunterschrift.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Vertragsunterschrift", id, {
      art,
      ...(dokumentId ? { dokumentId, neuesDokument: neuesDokument !== null } : {}),
      vermieter: d.vermieterUnterschrieben,
      mieter: d.mieterUnterschrieben,
    });
    return tx.vertragsunterschrift.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
  };

  try {
    if (datei) {
      const mimeTyp = pruefeExemplarDatei(datei);
      return await mitAbgelegterDatei(datei, mimeTyp, async (tx, abgelegt) => arbeit(tx, await legeExemplarDokumentAn(tx, akteur, alt.mietverhaeltnisId, art, d, abgelegt)));
    }
    return await db.$transaction((tx) => arbeit(tx, null));
  } catch (fehler) {
    throw fehlerBeiDoppelt(fehler);
  }
}

/** Löst die Verknüpfung (das Dokument bleibt). Nur ab EDITOR in der Web-Oberfläche. */
export async function loeseVertragsdokument(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  const alt = await ladeEintrag(id);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const e = await tx.vertragsunterschrift.findUnique({ where: { id }, select: { dokumentId: true, mietvertragsentwurfId: true, art: true } });
    if (!e) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.vertragsunterschrift.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loesen", "Vertragsunterschrift", id, { mietverhaeltnisId: alt.mietverhaeltnisId, ...e });
    return { mietverhaeltnisId: alt.mietverhaeltnisId, mietvertragsentwurfId: e.mietvertragsentwurfId };
  });
}

/** Erinnerung „noch nicht unterschrieben“ am erzeugten Vertrag ab- oder wieder einschalten (ab EDITOR). */
export async function setzeUnterschriftErinnerung(akteur: Akteur, entwurfId: string, aus: boolean) {
  verlangeSchreiben(akteur);
  const e = await db.mietvertragsentwurf.findUnique({ where: { id: entwurfId }, select: { mietverhaeltnisId: true, status: true } });
  if (!e) throw new NichtGefundenFehler(ENTWURF_UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: e.mietverhaeltnisId }, "aendern", ENTWURF_UNBEKANNT);
  if (e.status !== "ERZEUGT") throw new RegelFehler(MELDUNG_NUR_ERZEUGT);
  return db.$transaction(async (tx) => {
    await tx.mietvertragsentwurf.update({ where: { id: entwurfId }, data: { unterschriftErinnerungAus: aus } });
    await auditEintrag(tx, akteur, aus ? "erinnerung-aus" : "erinnerung-an", "Mietvertragsentwurf", entwurfId, { unterschriftErinnerungAus: aus });
    return { mietverhaeltnisId: e.mietverhaeltnisId };
  });
}

/** Alle Dokumente zum Mietvertrag eines Mietverhältnisses, nach Datum der Unterschrift (ab VIEWER). */
export async function listeVertragsdokumente(akteur: Akteur, mietverhaeltnisId: string, blatt?: Blatt) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  // Paket „kuendigung“: Exemplare von Aufhebungsverträgen gehören nicht zum Mietvertrag.
  const where = { mietverhaeltnisId, art: { not: "AUFHEBUNG" as const } };
  await zaehleFuerBlatt(blatt, () => db.vertragsunterschrift.count({ where }));
  return db.vertragsunterschrift.findMany({
    where,
    select: AUSWAHL,
    orderBy: [{ unterschriebenAm: "asc" }, { erstelltAm: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

export async function holeVertragsdokument(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const alt = await ladeEintrag(id);
  if (alt.art === "AUFHEBUNG") throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "lesen", UNBEKANNT);
  return db.vertragsunterschrift.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
}

/**
 * Dokumente, die sich als Exemplar wählen lassen (am Mietverhältnis und an seiner Einheit, ohne erzeugte PDFs und
 * ohne schon verknüpfte): Kategorie Mietvertrag zuerst, dann die neuesten. Ab EDITOR (für die Auswahl im Dialog).
 */
export async function waehlbareVertragsdokumente(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const mv = await ladeMv(db, mietverhaeltnisId);
  const liste = await db.dokument.findMany({
    where: { OR: [{ mietverhaeltnisId }, { wohnungId: mv.wohnungId }], mietvertragsentwuerfe: { none: {} }, aufhebungsvertraege: { none: {} }, vertragsunterschrift: { is: null } },
    select: { id: true, titel: true, kategorie: true, datum: true, erstelltAm: true, mietverhaeltnisId: true },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
    take: 200,
  });
  return liste.sort((a, b) => Number(b.kategorie === "MIETVERTRAG") - Number(a.kategorie === "MIETVERTRAG"));
}
