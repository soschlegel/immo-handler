// Mieter-Bereich: Schäden melden, eigene Meldungen lesen und ergänzen (Paket „schaeden“). Der einzige Weg, auf dem Mieter etwas
// in Fachdaten schreiben – deshalb hier alle Prüfungen, nicht in der Oberfläche:
//
// - Nur Rolle MIETER über die Web-Sitzung (`erlaubteMietverhaeltnisse`: aktive Zugänge). Fremde Ids ergeben 404.
// - Melden und Ergänzen nur am eigenen Mietverhältnis, das heute läuft; die Einheit kommt aus dem Mietverhältnis, nie aus der
//   Eingabe. Lesen bleibt nach dem Auszug möglich, bis der Zugang gesperrt wird.
// - Zu sehen sind nur Meldungen aus dem Mieterbereich: der eigene Text, Status, Mitteilungen der Verwaltung, eigene Fotos und
//   ausdrücklich freigegebene Dokumente. Nie: interne Notizen, Dringlichkeit und Kategorie der Verwaltung, Handwerker, Termin,
//   Kosten, Kostenträger, Versicherung, Namen der Verwaltung. Es gibt keinen Weg zum Ändern oder Löschen.
// - Begrenzung je Mietverhältnis und 24 Stunden (Sperre in der Transaktion), dazu wenige Bildplätze je Prozess nur für Mieter.
//   Beides wird vor dem Aufbereiten der Fotos geprüft, die Zahl danach noch einmal in der Transaktion.
// - Mitteilungen an die Verwaltung entstehen über den Anlass „Schadensmeldung eines Mieters“ (Erinnerungen, neutraler Text).
//
// Nutzt sharp (über schaden-fotos.ts): nicht aus Dateien importieren, die der Worker lädt.

import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";
import { ABGESCHLOSSEN, MAX_ERGAENZUNGEN_JE_TAG, MAX_FOTOS_MELDUNG, MAX_MELDUNGEN_JE_TAG } from "@/lib/schaeden/arten";
import { istAbgeschlossen } from "@/lib/schaeden/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { plaetze } from "@/server/last/plaetze";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { bereiteFotosAuf, legeFotosAbInTx, mitFotos, pruefeFotoAuswahl } from "@/server/schaden-fotos";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { aktuellBedingung, pruefe } from "./gemeinsam";
import { erlaubteMietverhaeltnisse, sichtbaresDokument } from "./mieterportal";
import { ergaenzungSchema, meldungSchema } from "./schaeden-schemata";

const UNBEKANNT = "Nicht gefunden.";
export const MELDUNG_NICHT_AKTUELL = "Schäden lassen sich nur melden, solange das Mietverhältnis läuft. Bitte wenden Sie sich direkt an Ihren Vermieter.";
export const MELDUNG_ABGESCHLOSSEN = "Diese Meldung ist abgeschlossen. Bitte melden Sie den Schaden neu, wenn er wieder auftritt.";
export const MELDUNG_ZU_VIELE = `Heute sind schon ${MAX_MELDUNGEN_JE_TAG} Meldungen eingegangen. Bitte wenden Sie sich direkt an Ihren Vermieter.`;
const MELDUNG_ZU_VIELE_ERGAENZUNGEN = "Heute sind schon viele Ergänzungen eingegangen. Bitte wenden Sie sich direkt an Ihren Vermieter.";
const TAG_S = 24 * 60 * 60;

/** Nur Meldungen aus dem Mieterbereich an den erlaubten Mietverhältnissen. */
const sichtbar = (mvIds: string[]) => ({ gemeldetVon: "MIETERBEREICH", mietverhaeltnisId: { in: mvIds } }) satisfies Prisma.SchadenWhereInput;

async function verlangeEigenes(akteur: Akteur, mietverhaeltnisId: string): Promise<void> {
  if (!(await erlaubteMietverhaeltnisse(akteur)).includes(mietverhaeltnisId)) throw new NichtGefundenFehler(UNBEKANNT);
}

/** Einheit des eigenen Mietverhältnisses, wenn es heute läuft. */
async function verlangeAktuelles(akteur: Akteur, mietverhaeltnisId: string): Promise<{ wohnungId: string }> {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  const mv = await db.mietverhaeltnis.findFirst({ where: { id: mietverhaeltnisId, ...aktuellBedingung(heute()) }, select: { wohnungId: true } });
  if (!mv) throw new RegelFehler(MELDUNG_NICHT_AKTUELL);
  return mv;
}

async function begrenzeMeldungen(tx: Tx | typeof db, mietverhaeltnisId: string): Promise<void> {
  const n = await tx.schaden.count({ where: { ...sichtbar([mietverhaeltnisId]), erstelltAm: { gte: new Date(Date.now() - TAG_S * 1000) } } });
  if (n >= MAX_MELDUNGEN_JE_TAG) throw new ZuVieleAnfragenFehler(TAG_S, MELDUNG_ZU_VIELE);
}

async function begrenzeErgaenzungen(tx: Tx | typeof db, mietverhaeltnisId: string): Promise<void> {
  const seit = new Date(Date.now() - TAG_S * 1000);
  const n = await tx.schadenVerlauf.count({ where: { erstelltAm: { gte: seit }, schaden: sichtbar([mietverhaeltnisId]), OR: [{ ergaenzung: { not: null } }, { fotos: { gt: 0 } }], vonStatus: null, nachStatus: null } });
  if (n >= MAX_ERGAENZUNGEN_JE_TAG) throw new ZuVieleAnfragenFehler(TAG_S, MELDUNG_ZU_VIELE_ERGAENZUNGEN);
}

/** Meldungen eines Mietverhältnisses nacheinander, damit die Begrenzung auch bei gleichzeitigen Anfragen gilt. */
const sperreMelden = (tx: Tx, mietverhaeltnisId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`schaden-melden:${mietverhaeltnisId}`}))`;

/** Lässt sich an diesem Mietverhältnis heute etwas melden? (Knopf in der Oberfläche; der Dienst prüft beim Melden selbst.) */
export async function darfSchadenMelden(akteur: Akteur, mietverhaeltnisId: string): Promise<boolean> {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  return (await db.mietverhaeltnis.count({ where: { id: mietverhaeltnisId, ...aktuellBedingung(heute()) } })) > 0;
}

/** Meldet einen Schaden; angenommen werden nur Titel, Beschreibung, Raum, Dringlichkeit und Fotos. */
export async function meldeSchaden(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, quellen: readonly DateiQuelle[] = []): Promise<{ id: string }> {
  const { wohnungId } = await verlangeAktuelles(akteur, mietverhaeltnisId);
  const d = pruefe(meldungSchema, eingabe);
  const auswahl = pruefeFotoAuswahl(quellen, MAX_FOTOS_MELDUNG);
  await begrenzeMeldungen(db, mietverhaeltnisId);
  const fotos = await bereiteFotosAuf(auswahl, plaetze.meldungen);
  return mitFotos(fotos, async (tx) => {
    await sperreMelden(tx, mietverhaeltnisId);
    await begrenzeMeldungen(tx, mietverhaeltnisId);
    const x = await tx.schaden.create({
      data: { titel: d.titel, beschreibung: d.beschreibung, raum: d.raum, dringlichkeit: d.dringlichkeit, gemeldetVon: "MIETERBEREICH", gemeldetAm: heute(), mietverhaeltnisId, wohnungId },
      select: { id: true },
    });
    await tx.schadenVerlauf.create({ data: { schadenId: x.id, nachStatus: "GEMELDET", fotos: fotos.length, nutzerId: akteur.nutzer.id } });
    await legeFotosAbInTx(tx, x.id, fotos, true);
    await auditEintrag(tx, akteur, "melden", "Schaden", x.id, { mietverhaeltnisId, dringlichkeit: d.dringlichkeit, fotos: fotos.length });
    return x;
  });
}

/** Reicht zu einer eigenen offenen Meldung Text und Fotos nach; das Bisherige bleibt unverändert. */
export async function ergaenzeSchaden(akteur: Akteur, mietverhaeltnisId: string, schadenId: string, eingabe: unknown, quellen: readonly DateiQuelle[] = []): Promise<void> {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  const x = await db.schaden.findFirst({ where: { id: schadenId, ...sichtbar([mietverhaeltnisId]) }, select: { status: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeAktuelles(akteur, mietverhaeltnisId);
  if (istAbgeschlossen(x.status)) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
  const { text } = pruefe(ergaenzungSchema, eingabe);
  const auswahl = pruefeFotoAuswahl(quellen, MAX_FOTOS_MELDUNG);
  if (!text && auswahl.length === 0) throw new EingabeFehler({ text: "Bitte etwas eintragen oder ein Foto auswählen." });
  await begrenzeErgaenzungen(db, mietverhaeltnisId);
  const fotos = await bereiteFotosAuf(auswahl, plaetze.meldungen);
  await mitFotos(fotos, async (tx) => {
    await sperreMelden(tx, mietverhaeltnisId);
    await begrenzeErgaenzungen(tx, mietverhaeltnisId);
    const { count } = await tx.schaden.updateMany({ where: { id: schadenId, ...sichtbar([mietverhaeltnisId]), status: { notIn: [...ABGESCHLOSSEN] } }, data: { bewegtAm: new Date() } });
    if (count === 0) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    await tx.schadenVerlauf.create({ data: { schadenId, ergaenzung: text, fotos: fotos.length, nutzerId: akteur.nutzer.id } });
    await legeFotosAbInTx(tx, schadenId, fotos, true);
    await auditEintrag(tx, akteur, "ergaenzen", "Schaden", schadenId, { mietverhaeltnisId, fotos: fotos.length, mitText: text !== null });
  });
}

/** Eigene Meldungen eines Mietverhältnisses, neueste zuerst. */
export async function listeMeineSchaeden(akteur: Akteur, mietverhaeltnisId: string) {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  return db.schaden.findMany({
    where: sichtbar([mietverhaeltnisId]),
    select: { id: true, titel: true, gemeldetAm: true, status: true },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
    take: 200,
  });
}

/** Eine eigene Meldung mit dem, was der Mieter sehen darf (siehe Dateikopf). */
export async function holeMeinenSchaden(akteur: Akteur, mietverhaeltnisId: string, id: string) {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  const x = await db.schaden.findFirst({
    where: { id, ...sichtbar([mietverhaeltnisId]) },
    select: {
      id: true,
      titel: true,
      beschreibung: true,
      raum: true,
      gemeldetAm: true,
      status: true,
      verlauf: {
        // Einträge nur mit interner Notiz fehlen ganz; `notiz`, Person und Weg stehen nicht in der Auswahl.
        where: { OR: [{ nachStatus: { not: null } }, { mitteilung: { not: null } }, { ergaenzung: { not: null } }, { fotos: { gt: 0 } }] },
        select: { id: true, nachStatus: true, mitteilung: true, ergaenzung: true, fotos: true, erstelltAm: true },
        orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
      },
      fotos: { where: { vomMieter: true }, select: { id: true }, orderBy: { reihenfolge: "asc" } },
    },
  });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT);
  const dokumente = await db.dokument.findMany({
    where: { AND: [{ schadenId: id }, sichtbaresDokument([mietverhaeltnisId])] },
    select: { id: true, titel: true, datum: true },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  return { ...x, dokumente };
}

/** Eigenes Foto einer eigenen Meldung (über alle eigenen Mietverhältnisse); Fotos der Verwaltung ergeben 404. */
export async function ladeMeinSchadenFoto(akteur: Akteur, schadenId: string, fotoId: string) {
  const ids = await erlaubteMietverhaeltnisse(akteur);
  const f = await db.schadenFoto.findFirst({
    where: { id: fotoId, schadenId, vomMieter: true, schaden: sichtbar(ids) },
    select: { sha256: true, mimeTyp: true, dateiname: true },
  });
  if (!f || !(await dateiVorhanden(f.sha256))) throw new NichtGefundenFehler(UNBEKANNT);
  return { inhalt: await leseAbgelegteDatei(f.sha256), mimeTyp: f.mimeTyp, dateiname: f.dateiname };
}
