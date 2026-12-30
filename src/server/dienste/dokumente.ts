// Dokumente: Upload in die inhaltsadressierte Ablage, Metadaten, Umhängen, Löschen, Auslieferung. Genau ein Ort je
// Dokument (Entwurf Abschnitt 5). Sperre und Aufräumen der Ablage: dokument-ablage.ts; KI anstoßen:
// dokument-ki.ts; Listen und Orte zum Umhängen: dokument-listen.ts.
//
// Geschützte Dokumente (`geschuetzt`, Paket „interessenten“: Selbstauskunft und Nachweise eines Mieters) legt nur die App an. Kein Job
// „Text auslesen“, keine Texterkennung, KI und Suche, nie für Mieter, nie im Export der Jahresmappe; die Datei gibt es nur für Personen
// mit Schreibrecht am Ort in der Web-Oberfläche, jeder Abruf steht im AuditLog. Freigabe, Text und KI-Ergebnis verhindert zusätzlich ein
// CHECK in der Datenbank. Das Kennzeichen lässt sich nicht ändern, das Dokument nicht umhängen.

import { MELDUNG_ROLLE, rolleErlaubt, rolleNachAenderung } from "@/lib/abrechnungs-rolle";
import { kategorieTypFehler } from "@/lib/expose";
import { textJobNoetig } from "@/lib/texterkennung";
import { hatOrtAngabe, leseOrt, ortFelder, ortGibtEsNicht, ortVon, type Ort } from "@/lib/dokument-ort";
import { datumZuEingabe } from "@/lib/datum";
import { schlageTitelVor, titelAusDateiname } from "@/lib/dokumente/titel";
import { dokumentFreigabeErlaubt, MELDUNG_FREIGABE_DOKUMENT } from "@/lib/mieter-freigabe";
import { gleicherVorgang, vorgangSchluessel, vorgangVon } from "@/lib/vorgang/vorgang";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import {
  dokumentBedingung as dokumentImBereich,
  emailBedingung,
  ladeSicht,
  undBereich,
  verlangeDokumentLoeschen,
  verlangeOrt,
  verlangeTreffer,
  type OrtRecht,
} from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { JOB_KI_AUSWERTUNG, JOB_TEXT_AUSLESEN, JOB_TEXTERKENNUNG, legeJobAn } from "@/server/jobs/warteschlange";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import {
  bereinigeDateiname,
  dateiVorhanden,
  legeDateiAb,
  leseAbgelegteDatei,
  pruefeDatei,
  sha256,
} from "@/server/speicher";
import { ladeTitelOrt } from "@/server/dokumente/titel";
import { vorgangsAngabenFuer } from "@/server/vorgang/laden";
import { bestimmeVorgangInTx, dokumentVorgangFelder, leseVorgangAngabe, merkeBewegungInTx } from "@/server/vorgang/zuordnen";
import { dokumentAendernSchema, dokumentSchema } from "./dokument-schemata";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { ortExistiert } from "./finanz-ort";
import { raeumeDateiAuf, sperreDatei } from "./dokument-ablage";

// Paket „pflege3“: Ablage (Sperre, Aufräumen), KI-Anstoß und Listen stehen in eigenen Dateien; hier weitergereicht.
export { raeumeDateiAuf, sperreDatei } from "./dokument-ablage";
export { KiNichtEingerichtetFehler, sendeDokumentAnKi } from "./dokument-ki";
export { fassungenFuer, listeDokumente, listeDokumenteGefiltert, listeOrte, type DokumentFilter } from "./dokument-listen";

const UNBEKANNT = "Dieses Dokument gibt es nicht.";
/** Große Felder, die beim Ändern und Löschen nicht gebraucht werden. */
const OHNE_GROSSE_FELDER = { text: true, kiErgebnis: true } as const;
const MELDUNG_ORT = "Bitte genau einen Ort angeben (Wohnobjekt, Einheit, Mietverhältnis oder Abrechnung).";
export const MELDUNG_MIT_UNTERSCHRIFT = "Dieses Schreiben enthält das Unterschriftsbild eines Eigentümers: Die Datei gibt es nur in der Web-Oberfläche, nicht mit einem API-Key.";
export const MELDUNG_GESCHUETZT = "Dieses Dokument ist geschützt: Seinen Inhalt gibt es nur in der Web-Oberfläche für Personen, die das Mietverhältnis bearbeiten dürfen.";
export const MELDUNG_GESCHUETZT_ORT = "Dieses Dokument ist geschützt und bleibt am Mietverhältnis.";
export const MELDUNG_GESCHUETZT_VORGANG = "Dieses Dokument ist geschützt und lässt sich keinem Vorgang zuordnen.";
export const MELDUNG_GESCHUETZT_FREIGABE = "Dieses Dokument ist geschützt und lässt sich nicht für Mieter freigeben.";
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

/**
 * Prüft, dass der Ort existiert (wirft NichtGefundenFehler), und liefert, ob dort eine Freigabe für Mieter
 * erlaubt ist.
 */
async function pruefeOrt(tx: Tx, ort: Ort): Promise<{ freigabeErlaubt: boolean }> {
  let abrechnungsArt: string | null = null;
  let gefunden: boolean;
  if (ort.art === "abrechnung") {
    const a = await tx.abrechnung.findUnique({ where: { id: ort.id }, select: { art: true } });
    gefunden = a !== null;
    abrechnungsArt = a?.art ?? null;
  } else {
    gefunden = await ortExistiert(tx, ort.art, ort.id);
  }
  if (!gefunden) throw new NichtGefundenFehler(ortGibtEsNicht(ort.art));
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
  return verlangeOrt(akteur, ortFelder(ort), "aendern", ortGibtEsNicht(ort.art));
}

function alsObjekt(eingabe: unknown): Record<string, unknown> {
  return typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
}

/**
 * Ohne Titel gilt der Vorschlag, den auch das Formular zeigt (Paket „dokumente2“, Regel in `src/lib/dokumente/titel.ts`);
 * angegebene Titel bleiben immer, wie sie sind.
 */
async function titelOhneAngabe(tx: Tx, neu: ReturnType<typeof pruefeNeuesDokument>, dateiname: string): Promise<string> {
  const { kategorie, datum, abrechnungsRolle } = neu.daten;
  const vorschlag = schlageTitelVor({ kategorie, datum: datum ? datumZuEingabe(datum) : null, dateiname, abrechnungsRolle, ort: await ladeTitelOrt(tx, neu.ort) });
  return vorschlag?.titel ?? titelAusDateiname(dateiname);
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
          mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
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
  // Paket „vorgang“: nur, wenn die Person den Vorgang sehen darf
  return { ...dok, kiFehler, zuVorgang: (await vorgangsAngabenFuer(db, s, [dok])).get(id) ?? null };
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

/** Prüft Metadaten, Ort und Vorgang eines neuen Dokuments (ohne Datenbank; ob der Vorgang zum Ort passt, prüft `erzeugeDokument`). */
export function pruefeNeuesDokument(eingabe: unknown) {
  const roh = alsObjekt(eingabe);
  const daten = pruefe(dokumentSchema, roh);
  const ort = leseOrt(roh);
  if (!ort) throw new EingabeFehler({ ort: MELDUNG_ORT });
  if (daten.abrechnungsRolle && !rolleErlaubt(ort.art)) throw new EingabeFehler({ abrechnungsRolle: MELDUNG_ROLLE });
  return { daten, ort, vorgang: leseVorgangAngabe(roh) ?? null };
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
    await bestimmeVorgangInTx(tx, akteur, { bisher: null, ort: neu.ort, ortGeaendert: true, angabe: neu.vorgang });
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
  /** geschütztes Dokument (siehe Dateikopf) mit seinem Löschdatum */
  schutz?: { loeschenAb: Date | null },
) {
  const { daten, ort } = neu;
  verbieteFreigabeUeberKey(akteur, daten.fuerMieter === true);
  const { freigabeErlaubt } = await pruefeOrt(tx, ort);
  await verlangeZielOrt(akteur, ort);
  if (daten.fuerMieter && !freigabeErlaubt) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_DOKUMENT });
  if (schutz && daten.fuerMieter) throw new EingabeFehler({ fuerMieter: MELDUNG_GESCHUETZT_FREIGABE });
  if (schutz && neu.vorgang) throw new EingabeFehler({ vorgang: MELDUNG_GESCHUETZT_VORGANG });
  const typFehler = kategorieTypFehler(daten.kategorie, datei.mimeTyp);
  if (typFehler) throw new EingabeFehler({ kategorie: typFehler });
  const vorgang = await bestimmeVorgangInTx(tx, akteur, { bisher: null, ort, ortGeaendert: true, angabe: neu.vorgang });
  const dok = await tx.dokument.create({
    data: {
      ...daten,
      ...(vorgang ? dokumentVorgangFelder(null, vorgang) : {}),
      abrechnungsRolle: daten.abrechnungsRolle ?? null,
      fuerMieter: daten.fuerMieter ?? false,
      titel: daten.titel ?? (await titelOhneAngabe(tx, neu, datei.dateiname)),
      ...ortFelder(ort),
      dateiname: datei.dateiname,
      mimeTyp: datei.mimeTyp,
      groesse: datei.groesse,
      sha256: datei.hash,
      ...(schutz ? { geschuetzt: true, loeschenAb: schutz.loeschenAb } : {}),
    },
  });
  await merkeBewegungInTx(tx, null, vorgang);
  if (!schutz && textJobNoetig(datei.mimeTyp)) {
    await legeJobAn(tx, JOB_TEXT_AUSLESEN, { objekt: dok.id });
  }
  await auditEintrag(tx, akteur, "anlegen", "Dokument", dok.id, {
    titel: dok.titel,
    dateiname: datei.dateiname,
    groesse: dok.groesse,
    ort: `${ort.art}:${ort.id}`,
    ...(dok.abrechnungsRolle ? { abrechnungsRolle: dok.abrechnungsRolle } : {}),
    ...(vorgang ? { vorgang: vorgangSchluessel(vorgang) } : {}),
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
 * wenn das Dokument an einen Ort kommt, an dem sie nicht erlaubt ist (Wohnung, Hausgeld-Abrechnung). `vorgang` („art:id“, leer = keiner)
 * fehlt = bleibt, solange er zum Ort passt (src/server/vorgang/zuordnen.ts).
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
  const angabe = leseVorgangAngabe(roh);
  // Quelle und (beim Umhängen) Ziel im Bereich mit Änderungsrecht.
  await verlangeDokumentImBereich(akteur, id, "aendern");
  if (ort) await verlangeZielOrt(akteur, ort);
  return db.$transaction(async (tx) => {
    // Ohne die großen Felder (ausgelesener Text, KI-Ergebnis): gebraucht werden Ort, Typ, Freigabe und Rolle.
    const alt = await tx.dokument.findUnique({ where: { id }, omit: OHNE_GROSSE_FELDER });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    if (alt.geschuetzt && akteur.art === "key") throw new VerbotenFehler(MELDUNG_GESCHUETZT);
    if (alt.geschuetzt && daten.fuerMieter) throw new EingabeFehler({ fuerMieter: MELDUNG_GESCHUETZT_FREIGABE });
    const typFehler = kategorieTypFehler(daten.kategorie, alt.mimeTyp);
    if (typFehler) throw new EingabeFehler({ kategorie: typFehler });
    const ziel = ort ?? ortVon(alt);
    const { freigabeErlaubt } = ziel ? await pruefeOrt(tx, ziel) : { freigabeErlaubt: false };
    if (daten.fuerMieter && !freigabeErlaubt) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_DOKUMENT });
    const fuerMieter = (daten.fuerMieter ?? alt.fuerMieter) && freigabeErlaubt;
    const vorher = ortVon(alt);
    const umgehaengt = ort && (!vorher || vorher.art !== ort.art || vorher.id !== ort.id);
    if (alt.geschuetzt && umgehaengt) throw new EingabeFehler({ ort: MELDUNG_GESCHUETZT_ORT });
    const rolle = rolleNachAenderung(daten.abrechnungsRolle, alt.abrechnungsRolle, ziel?.art, !!umgehaengt);
    if (!rolle.ok) throw new EingabeFehler({ abrechnungsRolle: rolle.meldung });
    const abrechnungsRolle = rolle.rolle;
    const vorgangVorher = vorgangVon(alt);
    if (alt.geschuetzt && angabe && !gleicherVorgang(angabe, vorgangVorher)) throw new EingabeFehler({ vorgang: MELDUNG_GESCHUETZT_VORGANG });
    const vorgang = await bestimmeVorgangInTx(tx, akteur, { bisher: vorgangVorher, ort: ziel, ortGeaendert: !!umgehaengt, angabe });
    const vorgangGewechselt = !gleicherVorgang(vorgang, vorgangVorher);
    const { count } = await tx.dokument.updateMany({
      where: { id, version },
      data: { ...daten, abrechnungsRolle, fuerMieter, ...(ort ? ortFelder(ort) : {}), ...(vorgangGewechselt ? dokumentVorgangFelder(alt, vorgang) : {}), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.dokument.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    await merkeBewegungInTx(tx, vorgangVorher, vorgang);
    // Herkunft von Posten gilt nur innerhalb derselben Abrechnung.
    if (umgehaengt && alt.abrechnungId) {
      await tx.abrechnungsposten.updateMany({ where: { dokumentId: id }, data: { dokumentId: null } });
    }
    await auditEintrag(tx, akteur, umgehaengt ? "umhaengen" : "aendern", "Dokument", id, {
      titel: daten.titel,
      ...(fuerMieter !== alt.fuerMieter ? { fuerMieter } : {}),
      ...(abrechnungsRolle !== alt.abrechnungsRolle ? { abrechnungsRolle } : {}),
      ...(daten.loeschenAb !== undefined && daten.loeschenAb?.getTime() !== alt.loeschenAb?.getTime() ? { loeschenAb: daten.loeschenAb ? datumZuEingabe(daten.loeschenAb) : null } : {}),
      ...(umgehaengt ? { von: vorher ? `${vorher.art}:${vorher.id}` : null, nach: `${ort!.art}:${ort!.id}` } : {}),
      ...(vorgangGewechselt ? { vorgangVon: vorgangVorher && vorgangSchluessel(vorgangVorher), vorgangNach: vorgang && vorgangSchluessel(vorgang) } : {}),
    });
    return tx.dokument.findUniqueOrThrow({ where: { id } });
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
 * Geschützte Dokumente löschen auch Bearbeiter am Ort (`verlangeDokumentLoeschen`, Paket „ansicht“).
 * Die Datei bleibt, solange ein anderes Dokument sie nutzt.
 */
export async function loescheDokument(akteur: Akteur, id: string) {
  const schutz = await db.dokument.findUnique({ where: { id }, select: { geschuetzt: true } });
  await verlangeDokumentLoeschen(akteur, schutz?.geschuetzt === true, (recht) => verlangeDokumentImBereich(akteur, id, recht));
  const dok = await db.$transaction(async (tx) => {
    const dok = await loescheDokumentInTx(tx, akteur, id);
    if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
    return dok;
  });
  // Erst nach dem Löschen aufräumen; die Sperre auf den Hash schützt vor einem gleichzeitigen Upload.
  await raeumeDateiAuf(dok.sha256);
  return { ort: ortVon(dok) };
}

/** Prüfung vor jedem Abruf der Datei (wie Lesen; geschützte nur mit Schreibrecht am Ort in der Web-Oberfläche). Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function dokumentDateiAngaben(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeDokumentImBereich(akteur, id, "lesen");
  const dok = await db.dokument.findUnique({
    where: { id },
    select: { sha256: true, mimeTyp: true, dateiname: true, groesse: true, geschuetzt: true, mitUnterschriftsbild: true },
  });
  if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
  if (dok.geschuetzt) {
    if (akteur.art !== "sitzung" || !darfSchreiben(akteur)) throw new VerbotenFehler(MELDUNG_GESCHUETZT);
    await verlangeDokumentImBereich(akteur, id, "aendern");
  }
  if (dok.mitUnterschriftsbild && akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_MIT_UNTERSCHRIFT);
  if (!(await dateiVorhanden(dok.sha256))) throw new NichtGefundenFehler("Die Datei zu diesem Dokument fehlt in der Ablage.");
  return { sha256: dok.sha256, mimeTyp: dok.mimeTyp, dateiname: dok.dateiname, geschuetzt: dok.geschuetzt };
}

/** Datei eines Dokuments zur Auslieferung; der Abruf eines geschützten Dokuments steht im AuditLog. */
export async function ladeDokumentDatei(akteur: Akteur, id: string) {
  const dok = await dokumentDateiAngaben(akteur, id);
  if (dok.geschuetzt) await auditEintrag(db, akteur, "ansehen", "Dokument", id, { geschuetzt: true });
  const inhalt = await leseAbgelegteDatei(dok.sha256);
  return { inhalt, mimeTyp: dok.mimeTyp, dateiname: dok.dateiname };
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
