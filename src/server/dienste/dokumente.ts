// Dokumente: Upload in die inhaltsadressierte Ablage, Metadaten, Umhängen, Löschen, Auslieferung,
// KI-Auswertung anstoßen. Genau ein Ort je Dokument (Entwurf Abschnitt 5).

import { auswahlObjektBedingung, auswahlWohnungBedingung } from "@/server/access/bestand";
import type { Prisma } from "@/generated/prisma/client";
import { MELDUNG_ROLLE, rolleErlaubt, rolleNachAenderung } from "@/lib/abrechnungs-rolle";
import { kategorieTypFehler } from "@/lib/expose";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { textJobNoetig } from "@/lib/texterkennung";
import { hatOrtAngabe, leseOrt, ORT_BEZEICHNUNG, ORT_FELD, ortFelder, ortVon, type Ort } from "@/lib/dokument-ort";
import { dokumentFreigabeErlaubt, MELDUNG_FREIGABE_DOKUMENT } from "@/lib/mieter-freigabe";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  anWohnungBedingung,
  dokumentBedingung as dokumentImBereich,
  emailBedingung,
  istEingeschraenkt,
  ladeSicht,
  objektEintraegeBedingung,
  undBereich,
  verlangeOrt,
  verlangeTreffer,
  wohnungBedingung,
  type OrtRecht,
} from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { JOB_KI_AUSWERTUNG, JOB_TEXT_AUSLESEN, JOB_TEXTERKENNUNG, legeJobAn } from "@/server/jobs/warteschlange";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";
import {
  bereinigeDateiname,
  dateiVorhanden,
  entferneAbgelegteDatei,
  legeDateiAb,
  leseAbgelegteDatei,
  pruefeDatei,
  sha256,
} from "@/server/speicher";
import { dokumentAendernSchema, dokumentSchema, type KATEGORIEN } from "./dokument-schemata";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Dieses Dokument gibt es nicht.";
/** Große Felder, die beim Ändern und Löschen nicht gebraucht werden. */
const OHNE_GROSSE_FELDER = { text: true, kiErgebnis: true } as const;
const MELDUNG_ORT = "Bitte genau einen Ort angeben (Wohnobjekt, Wohnung, Mietverhältnis oder Abrechnung).";
export const MELDUNG_FREIGABE_NUR_MENSCH =
  "Die Freigabe für Mieter ändert nur ein Mensch in der Web-Oberfläche, nicht ein API-Key oder Assistent.";

/**
 * Freigabe für Mieter nur durch Menschen (Entscheidung des Eigentümers, 0.2.23): Ein Key-Akteur darf sie weder
 * beim Anlegen setzen noch beim Ändern angeben. 403 statt 400, weil die Eingabe an sich gültig ist und es allein
 * am Akteur liegt (wie „Verwaltung nie über Keys“). Die Schnittstellen kennen das Feld ohnehin nicht mehr.
 */
function verbieteFreigabeUeberKey(akteur: Akteur, angegeben: boolean) {
  if (angegeben && akteur.art === "key") throw new VerbotenFehler(MELDUNG_FREIGABE_NUR_MENSCH);
}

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

/** Sperrt einen Hash bis Transaktionsende, damit Ablegen und Aufräumen derselben Datei nicht kollidieren. */
export async function sperreDatei(tx: Tx, hash: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`datei:${hash}`}))`;
}

/**
 * Prüft, dass der Ort existiert (wirft NichtGefundenFehler), und liefert, ob dort eine Freigabe für Mieter
 * erlaubt ist.
 */
async function pruefeOrt(tx: Tx, ort: Ort): Promise<{ freigabeErlaubt: boolean }> {
  const where = { where: { id: ort.id }, select: { id: true } } as const;
  let abrechnungsArt: string | null = null;
  let gefunden: unknown;
  if (ort.art === "abrechnung") {
    const a = await tx.abrechnung.findUnique({ where: { id: ort.id }, select: { art: true } });
    gefunden = a;
    abrechnungsArt = a?.art ?? null;
  } else {
    gefunden =
      ort.art === "wohnobjekt"
        ? await tx.wohnobjekt.findUnique(where)
        : ort.art === "wohnung"
          ? await tx.wohnung.findUnique(where)
          : await tx.mietverhaeltnis.findUnique(where);
  }
  if (!gefunden) throw new NichtGefundenFehler(`Diese(s) ${ORT_BEZEICHNUNG[ort.art]} gibt es nicht.`);
  return { freigabeErlaubt: dokumentFreigabeErlaubt(ort.art, abrechnungsArt) };
}

/**
 * Eingeschränkte Sicht (Paket „zugang“): das Dokument liegt mit diesem Recht im Bereich (Bedingung aus `sicht.ts`),
 * sonst 404 bzw. 403. Uneingeschränkt: keine Abfrage.
 */
export function verlangeDokumentImBereich(akteur: Akteur, id: string, recht: OrtRecht) {
  return verlangeTreffer(akteur, recht, (s, r) => db.dokument.count({ where: undBereich({ id }, dokumentImBereich(s, r)) }), UNBEKANNT);
}

/** Ziel eines Dokuments (Anlegen, Umhängen, Zuordnen) muss im Bereich mit Änderungsrecht liegen. */
function verlangeZielOrt(akteur: Akteur, ort: Ort) {
  return verlangeOrt(akteur, ortFelder(ort), "aendern", `Diese(s) ${ORT_BEZEICHNUNG[ort.art]} gibt es nicht.`);
}

function alsObjekt(eingabe: unknown): Record<string, unknown> {
  return typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
}

/** Titel aus dem Dateinamen: ohne Endung. */
function titelAusDateiname(name: string): string {
  return name.replace(/\.[^.]{1,5}$/, "").slice(0, 200) || name;
}

export async function listeDokumente(akteur: Akteur, ort: Ort) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, ortFelder(ort), "lesen", `Diese(s) ${ORT_BEZEICHNUNG[ort.art]} gibt es nicht.`);
  return db.dokument.findMany({
    where: undBereich(ortFelder(ort), dokumentImBereich(await ladeSicht(akteur))),
    select: LISTEN_FELDER,
    orderBy: [{ datum: { sort: "desc", nulls: "last" } }, { erstelltAm: "desc" }],
  });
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

/** Nur Titel, Kategorie, Datum und Notiz (Rechte wie Lesen), z. B. zum Ergänzen einer Änderung über REST/MCP. */
export async function holeDokumentAngaben(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeDokumentImBereich(akteur, id, "lesen");
  const dok = await db.dokument.findUnique({ where: { id }, select: { titel: true, kategorie: true, datum: true, notiz: true } });
  if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
  return dok;
}

/** Dokument mit Ort (für Brotkrumen und Links) und der letzten Fehlermeldung der KI-Auswertung. */
export async function holeDokument(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeDokumentImBereich(akteur, id, "lesen");
  const dok = await db.dokument.findUnique({
    where: { id },
    include: {
      wohnobjekt: { select: { id: true, name: true } },
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
      mietverhaeltnis: {
        select: {
          id: true,
          mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
          wohnung: { select: { id: true, bezeichnung: true } },
        },
      },
      abrechnung: { select: { id: true, art: true, jahr: true, wohnung: { select: { id: true, bezeichnung: true } } } },
      email: { select: { id: true, betreff: true } },
    },
  });
  if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
  // Eingeschränkte Sicht: die E-Mail eines Anhangs kann inzwischen an einem fremden Ort hängen – dann ohne Verweis.
  const s = await ladeSicht(akteur);
  if (dok.email && s.bereich && (await db.email.count({ where: undBereich({ id: dok.email.id }, emailBedingung(s)) })) === 0) {
    dok.email = null;
    dok.emailId = null;
  }
  // Gescheitert: Meldung am Dokument. Läuft noch: ggf. Hinweis des Jobs (z. B. Endpunkt nicht erreichbar).
  let kiFehler: string | null = dok.kiStatus === "FEHLER" ? dok.kiFehler : null;
  if ((dok.kiStatus === "FEHLER" && !kiFehler) || dok.kiStatus === "LAEUFT") {
    const job = await db.job.findFirst({
      where: { typ: JOB_KI_AUSWERTUNG, nutzlast: { path: ["objekt"], equals: id } },
      orderBy: { erstelltAm: "desc" },
      select: { fehler: true },
    });
    kiFehler = job?.fehler ?? null;
    // Alte Jobs räumt der Worker nach 30 Tagen weg (Paket „pflege3“): dann ein fester Text statt keiner Meldung.
    if (!kiFehler && dok.kiStatus === "FEHLER") kiFehler = "Die Auswertung ist fehlgeschlagen; Einzelheiten liegen nicht mehr vor.";
  }
  return { ...dok, kiFehler };
}

export interface HochgeladeneDatei {
  name: string;
  inhalt: Uint8Array;
}

/** Bereits geprüfte und abgelegte Datei (Upload oder Eingang). */
export interface AbgelegteDatei {
  hash: string;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
}

/** Prüft Metadaten und Ort eines neuen Dokuments (ohne Datenbank). */
export function pruefeNeuesDokument(eingabe: unknown) {
  const roh = alsObjekt(eingabe);
  const daten = pruefe(dokumentSchema, roh);
  const ort = leseOrt(roh);
  if (!ort) throw new EingabeFehler({ ort: MELDUNG_ORT });
  if (daten.abrechnungsRolle && !rolleErlaubt(ort.art)) throw new EingabeFehler({ abrechnungsRolle: MELDUNG_ROLLE });
  return { daten, ort };
}

/**
 * Prüft Metadaten und Ziel eines künftigen Dokuments vorab (ab EDITOR), ohne etwas anzulegen: Ort vorhanden,
 * Rolle und Freigabe erlaubt. Für Upload-Adressen, damit der Assistent Fehler vor dem Hochladen erfährt.
 */
export async function pruefeDokumentZiel(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const neu = pruefeNeuesDokument(eingabe);
  verbieteFreigabeUeberKey(akteur, neu.daten.fuerMieter === true);
  await verlangeZielOrt(akteur, neu.ort);
  await db.$transaction(async (tx) => {
    const { freigabeErlaubt } = await pruefeOrt(tx, neu.ort);
    if (neu.daten.fuerMieter && !freigabeErlaubt) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_DOKUMENT });
  });
  return neu;
}

/**
 * Legt den Datensatz eines Dokuments zu einer schon abgelegten Datei an, samt Job „Text auslesen“ und AuditLog.
 * In der Transaktion des Aufrufers; der Aufrufer hält die Sperre auf den Hash (`sperreDatei`).
 */
export async function erzeugeDokument(
  tx: Tx,
  akteur: Akteur,
  neu: ReturnType<typeof pruefeNeuesDokument>,
  datei: AbgelegteDatei,
  herkunft?: Record<string, string>,
) {
  const { daten, ort } = neu;
  verbieteFreigabeUeberKey(akteur, daten.fuerMieter === true);
  const { freigabeErlaubt } = await pruefeOrt(tx, ort);
  await verlangeZielOrt(akteur, ort);
  if (daten.fuerMieter && !freigabeErlaubt) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_DOKUMENT });
  const typFehler = kategorieTypFehler(daten.kategorie, datei.mimeTyp);
  if (typFehler) throw new EingabeFehler({ kategorie: typFehler });
  const dok = await tx.dokument.create({
    data: {
      ...daten,
      abrechnungsRolle: daten.abrechnungsRolle ?? null,
      fuerMieter: daten.fuerMieter ?? false,
      titel: daten.titel ?? titelAusDateiname(datei.dateiname),
      ...ortFelder(ort),
      dateiname: datei.dateiname,
      mimeTyp: datei.mimeTyp,
      groesse: datei.groesse,
      sha256: datei.hash,
    },
  });
  if (textJobNoetig(datei.mimeTyp)) {
    await legeJobAn(tx, JOB_TEXT_AUSLESEN, { objekt: dok.id });
  }
  await auditEintrag(tx, akteur, "anlegen", "Dokument", dok.id, {
    titel: dok.titel,
    dateiname: datei.dateiname,
    groesse: dok.groesse,
    ort: `${ort.art}:${ort.id}`,
    ...(dok.abrechnungsRolle ? { abrechnungsRolle: dok.abrechnungsRolle } : {}),
    ...herkunft,
  });
  return dok;
}

/**
 * Legt ein Dokument an: Datei prüfen (Inhalt, Größe), ablegen, Datensatz und Job „Text auslesen“
 * in einer Transaktion.
 */
export async function legeDokumentAn(
  akteur: Akteur,
  eingabe: unknown,
  datei: HochgeladeneDatei | null,
  herkunft?: Record<string, string>,
) {
  verlangeSchreiben(akteur);
  const neu = pruefeNeuesDokument(eingabe);
  if (!datei || datei.inhalt.length === 0) throw new EingabeFehler({ datei: "Bitte eine Datei auswählen." });
  const geprueft = pruefeDatei(datei.inhalt, datei.name);
  if (!geprueft.ok) throw new EingabeFehler({ datei: geprueft.meldung });
  // Ziel im Bereich prüfen, bevor die Datei abgelegt wird (erzeugeDokument prüft es für andere Aufrufer erneut).
  await verlangeZielOrt(akteur, neu.ort);
  const dateiname = bereinigeDateiname(datei.name);
  const hash = sha256(datei.inhalt);

  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      await legeDateiAb(datei.inhalt);
      return erzeugeDokument(tx, akteur, neu, { hash, dateiname, mimeTyp: geprueft.mimeTyp, groesse: datei.inhalt.length }, herkunft);
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}

/**
 * Ändert Metadaten; mit Ortsangabe wird das Dokument zugleich umgehängt. Die Freigabe für Mieter fällt weg,
 * wenn das Dokument an einen Ort kommt, an dem sie nicht erlaubt ist (Wohnung, Hausgeld-Abrechnung).
 */
export async function aendereDokument(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const roh = alsObjekt(eingabe);
  const daten = pruefe(dokumentAendernSchema, roh);
  verbieteFreigabeUeberKey(akteur, daten.fuerMieter !== undefined);
  let ort: Ort | null = null;
  if (hatOrtAngabe(roh)) {
    ort = leseOrt(roh);
    if (!ort) throw new EingabeFehler({ ort: MELDUNG_ORT });
  }
  // Quelle und (beim Umhängen) Ziel im Bereich mit Änderungsrecht.
  await verlangeDokumentImBereich(akteur, id, "aendern");
  if (ort) await verlangeZielOrt(akteur, ort);
  return db.$transaction(async (tx) => {
    // Ohne die großen Felder (ausgelesener Text, KI-Ergebnis): gebraucht werden Ort, Typ, Freigabe und Rolle.
    const alt = await tx.dokument.findUnique({ where: { id }, omit: OHNE_GROSSE_FELDER });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    const typFehler = kategorieTypFehler(daten.kategorie, alt.mimeTyp);
    if (typFehler) throw new EingabeFehler({ kategorie: typFehler });
    const ziel = ort ?? ortVon(alt);
    const { freigabeErlaubt } = ziel ? await pruefeOrt(tx, ziel) : { freigabeErlaubt: false };
    if (daten.fuerMieter && !freigabeErlaubt) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_DOKUMENT });
    const fuerMieter = (daten.fuerMieter ?? alt.fuerMieter) && freigabeErlaubt;
    const vorher = ortVon(alt);
    const umgehaengt = ort && (!vorher || vorher.art !== ort.art || vorher.id !== ort.id);
    const rolle = rolleNachAenderung(daten.abrechnungsRolle, alt.abrechnungsRolle, ziel?.art, !!umgehaengt);
    if (!rolle.ok) throw new EingabeFehler({ abrechnungsRolle: rolle.meldung });
    const abrechnungsRolle = rolle.rolle;
    const { count } = await tx.dokument.updateMany({
      where: { id, version },
      data: { ...daten, abrechnungsRolle, fuerMieter, ...(ort ? ortFelder(ort) : {}), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.dokument.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    // Herkunft von Posten gilt nur innerhalb derselben Abrechnung.
    if (umgehaengt && alt.abrechnungId) {
      await tx.abrechnungsposten.updateMany({ where: { dokumentId: id }, data: { dokumentId: null } });
    }
    await auditEintrag(tx, akteur, umgehaengt ? "umhaengen" : "aendern", "Dokument", id, {
      titel: daten.titel,
      ...(fuerMieter !== alt.fuerMieter ? { fuerMieter } : {}),
      ...(abrechnungsRolle !== alt.abrechnungsRolle ? { abrechnungsRolle } : {}),
      ...(umgehaengt ? { von: vorher ? `${vorher.art}:${vorher.id}` : null, nach: `${ort!.art}:${ort!.id}` } : {}),
    });
    return tx.dokument.findUniqueOrThrow({ where: { id } });
  });
}

/**
 * Entfernt die abgelegte Datei, wenn niemand mehr auf den Hash verweist – weder ein Dokument noch ein Eintrag
 * im Eingang noch ein Foto oder eine Unterschrift eines Übergabeprotokolls. Liefert true, wenn die Datei entfernt wurde.
 */
export async function raeumeDateiAuf(hash: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await sperreDatei(tx, hash);
    const dokumente = await tx.dokument.count({ where: { sha256: hash } });
    const eingang = await tx.eingangsDatei.count({ where: { sha256: hash } });
    const fotos = await tx.protokollFoto.count({ where: { sha256: hash } });
    const unterschriften = await tx.uebergabeprotokoll.count({
      where: { OR: [{ unterschriftVermieterSha: hash }, { unterschriftMieterSha: hash }] },
    });
    if (dokumente + eingang + fotos + unterschriften > 0) return false;
    await entferneAbgelegteDatei(hash);
    return true;
  });
}

/**
 * Löscht ein Dokument samt offener Jobs mit AuditLog in der Transaktion des Aufrufers (Rechte prüft der Aufrufer).
 * Liefert das gelöschte Dokument (null, wenn es nicht existiert); die Datei räumt der Aufrufer danach mit `raeumeDateiAuf` auf.
 */
export async function loescheDokumentInTx(tx: Tx, akteur: Akteur, id: string, herkunft?: Record<string, string>) {
  const dok = await tx.dokument.findUnique({ where: { id }, omit: OHNE_GROSSE_FELDER });
  if (!dok) return null;
  await tx.dokument.delete({ where: { id } });
  await tx.job.deleteMany({
    where: {
      status: "OFFEN",
      typ: { in: [JOB_TEXT_AUSLESEN, JOB_KI_AUSWERTUNG, JOB_TEXTERKENNUNG] },
      nutzlast: { path: ["objekt"], equals: id },
    },
  });
  await auditEintrag(tx, akteur, "loeschen", "Dokument", id, { titel: dok.titel, dateiname: dok.dateiname, ...herkunft });
  return dok;
}

/**
 * Löschen nur ADMIN über die Web-Sitzung; eingeschränkte Bearbeiter an eigenen Orten (Zusatzrecht, Paket „zugang“).
 * Die Datei bleibt, solange ein anderes Dokument sie nutzt.
 */
export async function loescheDokument(akteur: Akteur, id: string) {
  if (istEingeschraenkt(akteur)) await verlangeDokumentImBereich(akteur, id, "zusatz");
  else verlangeVerwalten(akteur);
  const dok = await db.$transaction(async (tx) => {
    const dok = await loescheDokumentInTx(tx, akteur, id);
    if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
    return dok;
  });
  // Erst nach dem Löschen aufräumen; die Sperre auf den Hash schützt vor einem gleichzeitigen Upload.
  await raeumeDateiAuf(dok.sha256);
  return { ort: ortVon(dok) };
}

/** Datei eines Dokuments zur Auslieferung (Rechteprüfung wie Lesen). */
export async function ladeDokumentDatei(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeDokumentImBereich(akteur, id, "lesen");
  const dok = await db.dokument.findUnique({
    where: { id },
    select: { sha256: true, mimeTyp: true, dateiname: true, groesse: true },
  });
  if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
  if (!(await dateiVorhanden(dok.sha256))) throw new NichtGefundenFehler("Die Datei zu diesem Dokument fehlt in der Ablage.");
  const inhalt = await leseAbgelegteDatei(dok.sha256);
  return { inhalt, mimeTyp: dok.mimeTyp, dateiname: dok.dateiname };
}

/** Keine KI eingerichtet (die REST-API antwortet darauf mit 409). */
export class KiNichtEingerichtetFehler extends RegelFehler {
  constructor() {
    super("Die KI-Auswertung ist nicht eingerichtet. Ein Administrator kann sie unter Einstellungen › Automatik › KI einrichten.");
  }
}

/**
 * Stößt die KI-Auswertung an (ab EDITOR): Job anlegen und kiStatus LAEUFT setzen. Was gesendet wird, regelt
 * `planeKiSenden` (Datei, ausgelesener Text oder per Texterkennung gelesener Text); fehlt der nötige Text, kommt ein
 * Hinweis (Texterkennung abwarten bzw. starten) statt eines Jobs, der sicher scheitert.
 */
export async function sendeDokumentAnKi(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  // Eingeschränkte Sicht: KI-Auswertung nur an eigenen Orten (Paket „zugang“).
  await verlangeDokumentImBereich(akteur, id, "ki");
  const ki = await kiAnzeige();
  if (!ki.verfuegbar) throw new KiNichtEingerichtetFehler();
  const faehigkeit = endpunktFaehigkeit(ki.wirksam);
  return db.$transaction(async (tx) => {
    const dok = await tx.dokument.findUnique({
      where: { id },
      select: { id: true, mimeTyp: true, titel: true, kategorie: true, text: true, textQuelle: true, ocrStatus: true },
    });
    if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
    const plan = planeKiSenden(dok, faehigkeit);
    if (!plan.ok) throw new RegelFehler(plan.meldung);
    const job = await legeJobAn(tx, JOB_KI_AUSWERTUNG, { objekt: id });
    await tx.dokument.update({ where: { id }, data: { kiStatus: "LAEUFT", kiFehler: null } });
    await auditEintrag(tx, akteur, "ki_senden", "Dokument", id, { titel: dok.titel, jobId: job.id, grundlage: plan.grundlage });
    return { jobId: job.id, neu: job.neu };
  });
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

/**
 * Systemweg für den Gmail-Abruf (Worker, Paket Gmail): legt einen E-Mail-Anhang als Dokument der Kategorie
 * KORRESPONDENZ ab – gleiche Prüfung am Inhalt wie beim Upload. Ort wie die E-Mail; ohne Ort hängt das Dokument
 * nur an der E-Mail. In der Transaktion des Abrufs aufrufen; schlägt sie fehl, `raeumeDateiAuf(hash)` aufrufen.
 */
export async function legeEmailAnhangAb(
  tx: Tx,
  p: { emailId: string; ort: Ort | null; datei: HochgeladeneDatei; datum: Date | null },
): Promise<{ ok: true; id: string; hash: string } | { ok: false; grund: string }> {
  const geprueft = pruefeDatei(p.datei.inhalt, p.datei.name);
  if (!geprueft.ok) return { ok: false, grund: geprueft.meldung };
  const dateiname = bereinigeDateiname(p.datei.name);
  const hash = sha256(p.datei.inhalt);
  await sperreDatei(tx, hash);
  await legeDateiAb(p.datei.inhalt);
  const dok = await tx.dokument.create({
    data: {
      titel: titelAusDateiname(dateiname),
      kategorie: "KORRESPONDENZ",
      datum: p.datum,
      ...(p.ort ? ortFelder(p.ort) : {}),
      emailId: p.emailId,
      dateiname,
      mimeTyp: geprueft.mimeTyp,
      groesse: p.datei.inhalt.length,
      sha256: hash,
    },
    select: { id: true },
  });
  if (textJobNoetig(geprueft.mimeTyp)) {
    await legeJobAn(tx, JOB_TEXT_AUSLESEN, { objekt: dok.id });
  }
  return { ok: true, id: dok.id, hash };
}
