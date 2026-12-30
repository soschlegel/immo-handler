// Mieter-Bereich: Schäden melden, eigene Meldungen lesen und ergänzen (Paket „schaeden“). Der einzige Weg, auf dem Mieter etwas
// in Fachdaten schreiben – deshalb hier alle Prüfungen, nicht in der Oberfläche:
//
// - Nur Rolle MIETER über die Web-Sitzung (`erlaubteMietverhaeltnisse`: aktive Zugänge). Fremde Ids ergeben 404.
// - Melden und Ergänzen nur am eigenen Mietverhältnis, das heute läuft; die Einheit kommt aus dem Mietverhältnis, nie aus der
//   Eingabe. Lesen bleibt nach dem Auszug möglich, bis der Zugang gesperrt wird.
// - Zu sehen sind nur Meldungen aus dem Mieterbereich: der eigene Text, Status, Mitteilungen der Verwaltung, Tag und Zeitfenster
//   des Handwerkertermins, eigene Fotos und ausdrücklich freigegebene Dokumente. Nie: interne Notizen, Dringlichkeit und
//   Kategorie der Verwaltung, wer kommt (Firma, Name, Kontaktdaten), Kosten, Kostenträger, Versicherung, Namen der Verwaltung.
//   Es gibt keinen Weg zum Ändern oder Löschen.
// - „Neues zu Ihrer Meldung“ (Paket „nacharbeit6“): bis das Konto die Meldung geöffnet hat (`SchadenGesehen`, je Konto; ein
//   Lesestand, daher ohne AuditLog). Wer es eingeschaltet hat, bekommt dazu eine neutrale Mitteilung aufs Gerät (Paket
//   „nacharbeit7“, src/server/erinnerungen/mieter-lauf.ts liest `neuesFuerMieterAm`); E-Mails verschickt die App nicht.
// - Begrenzung je Mietverhältnis und 24 Stunden (Sperre in der Transaktion), dazu wenige Bildplätze je Prozess nur für Mieter.
//   Beides wird vor dem Aufbereiten der Fotos geprüft, die Zahl danach noch einmal in der Transaktion.
// - Im Mieter-Image dazu der Platz im Eingang je Mietverhältnis und insgesamt (src/server/mieter-eingang.ts), an denselben beiden Stellen. Text ohne
//   Fotos geht immer, auch bei vollem Eingang.
// - Mitteilungen an die Verwaltung entstehen über den Anlass „Schadensmeldung eines Mieters“ (Erinnerungen, neutraler Text); für
//   einen Notfall wird nach dem Speichern sofort ein Lauf eingeplant (`planeSofortlauf`), ohne die Meldung aufzuhalten.
//
// Nutzt sharp (über schaden-fotos.ts): nicht aus Dateien importieren, die der Worker lädt.

import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";
import { ABGESCHLOSSEN, MAX_ERGAENZUNGEN_JE_TAG, MAX_FOTOS_MELDUNG, MAX_MELDUNGEN_JE_TAG } from "@/lib/schaeden/arten";
import { istMieterImage } from "@/lib/mieter-image";
import { istAbgeschlossen } from "@/lib/schaeden/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeEigeneAnmeldung } from "@/server/access/pruefen";
import { istNurAnsicht, type Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { mitEingangVermerk, pruefeEingangPlatz } from "@/server/mieter-eingang";
import { planeSofortlauf } from "@/server/jobs/sofortlauf";
import { plaetze } from "@/server/last/plaetze";
import { sichtbarerSchaden as sichtbar, sichtbaresDokument, sichtbaresSchadenFoto } from "@/server/mieter-sicht";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { bereiteFotosAuf, legeFotosAbInTx, mitFotos, pruefeFotoAuswahl, type FertigesFoto } from "@/server/schaden-fotos";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { aktuellBedingung, pruefe } from "./gemeinsam";
import { erlaubteMietverhaeltnisse } from "./mieterportal";
import { ergaenzungSchema, meldungSchema } from "./schaeden-schemata";

const UNBEKANNT = "Nicht gefunden.";
export const MELDUNG_NICHT_AKTUELL = "Schäden lassen sich nur melden, solange das Mietverhältnis läuft. Bitte wenden Sie sich direkt an Ihren Vermieter.";
export const MELDUNG_ABGESCHLOSSEN = "Diese Meldung ist abgeschlossen. Bitte melden Sie den Schaden neu, wenn er wieder auftritt.";
export const MELDUNG_ZU_VIELE = `Heute sind schon ${MAX_MELDUNGEN_JE_TAG} Meldungen eingegangen. Bitte wenden Sie sich direkt an Ihren Vermieter.`;
const MELDUNG_ZU_VIELE_ERGAENZUNGEN = "Heute sind schon viele Ergänzungen eingegangen. Bitte wenden Sie sich direkt an Ihren Vermieter.";
const TAG_S = 24 * 60 * 60;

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

/** Bereitet Fotos auf, wenn im Eingang des Mieter-Images Platz ist, und legt sie samt Meldung in einer Transaktion ab (`arbeit`). */
async function mitPlatzFuerFotos<T>(akteur: Akteur, mietverhaeltnisId: string, auswahl: readonly DateiQuelle[], arbeit: (tx: Tx, fotos: readonly FertigesFoto[]) => Promise<T>): Promise<T> {
  const absender = { art: "mietverhaeltnis", id: mietverhaeltnisId } as const;
  return mitEingangVermerk(
    (aktion) => auditEintrag(db, akteur, aktion, "User", akteur.nutzer.id, { mietverhaeltnisId }),
    async () => {
      if (auswahl.length > 0) await pruefeEingangPlatz(db, absender, 0);
      const fotos = await bereiteFotosAuf(auswahl, plaetze.meldungen);
      return mitFotos(fotos, async (tx) => {
        await sperreMelden(tx, mietverhaeltnisId);
        if (fotos.length > 0) await pruefeEingangPlatz(tx, absender, fotos.reduce((n, f) => n + f.inhalt.length, 0));
        return arbeit(tx, fotos);
      });
    },
  );
}

/** Lässt sich an diesem Mietverhältnis heute etwas melden? (Knopf in der Oberfläche; der Dienst prüft beim Melden selbst.) */
export async function darfSchadenMelden(akteur: Akteur, mietverhaeltnisId: string): Promise<boolean> {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  if (istNurAnsicht(akteur)) return false;
  return (await db.mietverhaeltnis.count({ where: { id: mietverhaeltnisId, ...aktuellBedingung(heute()) } })) > 0;
}

/** Meldet einen Schaden; angenommen werden nur Titel, Beschreibung, Raum, Dringlichkeit und Fotos. */
export async function meldeSchaden(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown, quellen: readonly DateiQuelle[] = []): Promise<{ id: string }> {
  verlangeEigeneAnmeldung(akteur);
  const { wohnungId } = await verlangeAktuelles(akteur, mietverhaeltnisId);
  const d = pruefe(meldungSchema, eingabe);
  const auswahl = pruefeFotoAuswahl(quellen, MAX_FOTOS_MELDUNG);
  await begrenzeMeldungen(db, mietverhaeltnisId);
  const notfall = d.dringlichkeit === "NOTFALL";
  const neu = await mitPlatzFuerFotos(akteur, mietverhaeltnisId, auswahl, async (tx, fotos) => {
    await begrenzeMeldungen(tx, mietverhaeltnisId);
    const x = await tx.schaden.create({
      data: { titel: d.titel, beschreibung: d.beschreibung, raum: d.raum, dringlichkeit: d.dringlichkeit, notfallGemeldet: notfall, gemeldetVon: "MIETERBEREICH", gemeldetAm: heute(), mietverhaeltnisId, wohnungId },
      select: { id: true },
    });
    await tx.schadenVerlauf.create({ data: { schadenId: x.id, nachStatus: "GEMELDET", fotos: fotos.length, nutzerId: akteur.nutzer.id }, select: { id: true } });
    await legeFotosAbInTx(tx, x.id, fotos, true);
    await auditEintrag(tx, akteur, "melden", "Schaden", x.id, { mietverhaeltnisId, dringlichkeit: d.dringlichkeit, fotos: fotos.length });
    return x;
  });
  if (notfall) await planeSofortlauf(neu.id);
  return neu;
}

/** Reicht zu einer eigenen offenen Meldung Text und Fotos nach; das Bisherige bleibt unverändert. */
export async function ergaenzeSchaden(akteur: Akteur, mietverhaeltnisId: string, schadenId: string, eingabe: unknown, quellen: readonly DateiQuelle[] = []): Promise<void> {
  verlangeEigeneAnmeldung(akteur);
  await verlangeEigenes(akteur, mietverhaeltnisId);
  const x = await db.schaden.findFirst({ where: { id: schadenId, ...sichtbar([mietverhaeltnisId]) }, select: { status: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeAktuelles(akteur, mietverhaeltnisId);
  if (istAbgeschlossen(x.status)) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
  const { text } = pruefe(ergaenzungSchema, eingabe);
  const auswahl = pruefeFotoAuswahl(quellen, MAX_FOTOS_MELDUNG);
  if (!text && auswahl.length === 0) throw new EingabeFehler({ text: "Bitte etwas eintragen oder ein Foto auswählen." });
  await begrenzeErgaenzungen(db, mietverhaeltnisId);
  await mitPlatzFuerFotos(akteur, mietverhaeltnisId, auswahl, async (tx, fotos) => {
    await begrenzeErgaenzungen(tx, mietverhaeltnisId);
    const { count } = await tx.schaden.updateMany({ where: { id: schadenId, ...sichtbar([mietverhaeltnisId]), status: { notIn: [...ABGESCHLOSSEN] } }, data: { bewegtAm: new Date() } });
    if (count === 0) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    await tx.schadenVerlauf.create({ data: { schadenId, ergaenzung: text, fotos: fotos.length, nutzerId: akteur.nutzer.id }, select: { id: true } });
    await legeFotosAbInTx(tx, schadenId, fotos, true);
    await auditEintrag(tx, akteur, "ergaenzen", "Schaden", schadenId, { mietverhaeltnisId, fotos: fotos.length, mitText: text !== null });
  });
}

/** Auswahl für „neu“: die letzte Neuigkeit und bis wohin dieses Konto sie gesehen hat. */
const mitLesestand = (akteur: Akteur) => ({ neuesFuerMieterAm: true, gesehen: { where: { nutzerId: akteur.nutzer.id }, select: { bisAm: true } } }) satisfies Prisma.SchadenSelect;

/** Zeitpunkt der Neuigkeit, die dieses Konto noch nicht gesehen hat, sonst null. */
function ungesehen(x: { neuesFuerMieterAm: Date | null; gesehen: { bisAm: Date }[] }): Date | null {
  const bis = x.gesehen[0]?.bisAm;
  return x.neuesFuerMieterAm && (!bis || bis.getTime() < x.neuesFuerMieterAm.getTime()) ? x.neuesFuerMieterAm : null;
}

/** Eigene Meldungen eines Mietverhältnisses, neueste zuerst; `neu` = seit dem letzten Öffnen hat sich etwas getan. */
export async function listeMeineSchaeden(akteur: Akteur, mietverhaeltnisId: string) {
  await verlangeEigenes(akteur, mietverhaeltnisId);
  const liste = await db.schaden.findMany({
    where: sichtbar([mietverhaeltnisId]),
    select: { id: true, titel: true, gemeldetAm: true, status: true, ...mitLesestand(akteur) },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
    take: 200,
  });
  return liste.map(({ neuesFuerMieterAm, gesehen, ...x }) => ({ ...x, neu: ungesehen({ neuesFuerMieterAm, gesehen }) !== null }));
}

/** Eigene Meldungen mit Neuem je Mietverhältnis, jüngste zuerst (Auswahl bei mehreren Mietverhältnissen). */
export async function mietverhaeltnisseMitNeuem(akteur: Akteur): Promise<Map<string, { id: string; titel: string; gemeldetAm: Date }[]>> {
  const liste = await db.schaden.findMany({
    where: { ...sichtbar(await erlaubteMietverhaeltnisse(akteur)), neuesFuerMieterAm: { not: null } },
    select: { id: true, titel: true, gemeldetAm: true, mietverhaeltnisId: true, ...mitLesestand(akteur) },
    orderBy: [{ neuesFuerMieterAm: "desc" }, { id: "asc" }],
  });
  const je = new Map<string, { id: string; titel: string; gemeldetAm: Date }[]>();
  for (const { id, titel, gemeldetAm, mietverhaeltnisId: mv, ...stand } of liste) {
    if (mv && ungesehen(stand)) je.set(mv, [...(je.get(mv) ?? []), { id, titel, gemeldetAm }]);
  }
  return je;
}

/** Hält fest, dass dieses Konto die Meldung gesehen hat – bis zu der Neuigkeit, die auf der Seite stand (`bis`), nie weiter. */
export async function merkeSchadenGesehen(akteur: Akteur, mietverhaeltnisId: string, schadenId: string, bis: unknown): Promise<void> {
  verlangeEigeneAnmeldung(akteur);
  await verlangeEigenes(akteur, mietverhaeltnisId);
  const x = await db.schaden.findFirst({ where: { id: schadenId, ...sichtbar([mietverhaeltnisId]) }, select: { neuesFuerMieterAm: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT);
  const gezeigt = new Date(typeof bis === "string" ? bis : "");
  if (!x.neuesFuerMieterAm || Number.isNaN(gezeigt.getTime())) return;
  const bisAm = gezeigt.getTime() < x.neuesFuerMieterAm.getTime() ? gezeigt : x.neuesFuerMieterAm;
  const schluessel = { schadenId, nutzerId: akteur.nutzer.id };
  await db.schadenGesehen.createMany({ data: { ...schluessel, bisAm }, skipDuplicates: true });
  await db.schadenGesehen.updateMany({ where: { ...schluessel, bisAm: { lt: bisAm } }, data: { bisAm } });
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
      terminAm: true,
      terminVon: true,
      terminBis: true,
      ...mitLesestand(akteur),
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
  const { neuesFuerMieterAm, gesehen, ...meldung } = x;
  /** `neuBis`: die Neuigkeit, die mit dieser Ansicht gesehen ist (für `merkeSchadenGesehen`), sonst null */
  return { ...meldung, neuBis: ungesehen({ neuesFuerMieterAm, gesehen }), dokumente };
}

/** In der Verwaltung liegt ein Upload aus dem Mieter-Image erst nach der Übernahme. */
const NUR_UEBERNOMMEN = { imEingang: false };

/** Prüfung vor jedem Abruf: eigenes Foto einer eigenen Meldung (über alle eigenen Mietverhältnisse), Fotos der Verwaltung ergeben 404. Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function meinSchadenFotoAngaben(akteur: Akteur, schadenId: string, fotoId: string) {
  const ids = await erlaubteMietverhaeltnisse(akteur);
  const f = await db.schadenFoto.findFirst({
    where: { id: fotoId, schadenId, ...sichtbaresSchadenFoto(ids), ...(istMieterImage() ? {} : NUR_UEBERNOMMEN) },
    select: { sha256: true, mimeTyp: true, dateiname: true },
  });
  if (!f || !(await dateiVorhanden(f.sha256))) throw new NichtGefundenFehler(UNBEKANNT);
  return f;
}

/** Datei eines selbst hochgeladenen Fotos. */
export async function ladeMeinSchadenFoto(akteur: Akteur, schadenId: string, fotoId: string) {
  const f = await meinSchadenFotoAngaben(akteur, schadenId, fotoId);
  return { inhalt: await leseAbgelegteDatei(f.sha256), mimeTyp: f.mimeTyp, dateiname: f.dateiname };
}
