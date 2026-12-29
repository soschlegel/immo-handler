// Entwürfe zu abgelegten Dateien (Paket „pdfversand“): Mietangebot bzw. Vertragsentwurf an einen Interessenten und ein beliebiges Dokument an frei
// eingegebene Adressen. Wie in mail-entwuerfe.ts wird hier nie etwas gesendet; Vorschau, Klick und `sendeMail` sind für alle Arten dieselben.
//
// Rechte: nur Menschen in der Web-Oberfläche ab EDITOR, mit Änderungsrecht an der Einheit des Interessenten bzw. am Dokument und seinem Ort.
// Geschützte Dokumente (Selbstauskunft, Nachweise) nie, ebenso Nachweise eines Interessenten (sie sind keine Dokumente).

import { istMailAdresse, MAX_BETREFF, MAX_EMPFAENGER, leseEmpfaenger, ohneSteuerzeichen } from "@/lib/mail/regeln";
import { dokumentMail, interessentMail } from "@/lib/mail/texte";
import { personName, phaseErlaubt } from "@/lib/interessenten/regeln";
import { anredeZeile } from "@/lib/schreiben/anrede";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, undBereich, verlangeOrt, verlangeTreffer } from "@/server/access/sicht";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { bezugDesDokuments, DOKUMENT_ORT } from "@/server/mail/dokument-bezug";
import { beginne, legeEntwurfAn, offenerEntwurf, verlangeWegwahl } from "@/server/mail/entwurf";
import { entwirfSchreibenMail, MELDUNG_GESCHUETZT } from "./mail-entwuerfe";
import { mailbareSchreiben, MELDUNG_OHNE_ORT } from "./mail-listen";

const SCHREIBEN_UNBEKANNT = "Dieses Schreiben gibt es nicht.";
const DOKUMENT_UNBEKANNT = "Dieses Dokument gibt es nicht.";
export const MELDUNG_INTERESSENT_STAND = "Mietangebot und Entwurf fürs Amt gehen nur an Interessenten mit dem Stand „will anmieten“ oder „ausgewählt“.";

/** Mietangebot oder Vertragsentwurf an die Adressen des Interessenten. */
export async function entwirfInteressentMail(akteur: Akteur, interessentId: string, schreibenId: string): Promise<{ id: string }> {
  beginne(akteur);
  const x = await db.interessentSchreiben.findFirst({
    where: { id: schreibenId, interessentId },
    select: {
      id: true,
      art: true,
      dateiname: true,
      groesse: true,
      interessent: { select: { stand: true, wohnungId: true, wohnung: { select: { bezeichnung: true } }, personen: { select: { anrede: true, vorname: true, name: true, email: true }, orderBy: { reihenfolge: "asc" } } } },
    },
  });
  if (!x) throw new NichtGefundenFehler(SCHREIBEN_UNBEKANNT);
  const { stand, wohnungId, wohnung, personen } = x.interessent;
  await verlangeOrt(akteur, { wohnungId }, "aendern", SCHREIBEN_UNBEKANNT);
  if (!phaseErlaubt("ANMIETUNG", stand)) throw new RegelFehler(MELDUNG_INTERESSENT_STAND);
  const { vorbelegtId: versandwegId } = await verlangeWegwahl(akteur, { interessentId });
  const an = leseEmpfaenger(personen.map((p) => p.email?.trim() ?? "").filter(istMailAdresse).slice(0, MAX_EMPFAENGER).join(","));
  const text = interessentMail({
    art: x.art,
    anrede: anredeZeile(personen.map((p) => ({ name: personName(p), anrede: p.anrede, anredeNachname: p.name }))),
    einheit: wohnung.bezeichnung,
    vermieter: (await vermieterDerEinheit(db, wohnungId)).vermieter,
  });
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mail-entwurf:${akteur.nutzer.id}`}))`;
    const offen = await offenerEntwurf(tx, akteur, "INTERESSENT", { interessentId, anhaenge: { some: { interessentSchreibenId: x.id } } });
    if (offen) return offen;
    return legeEntwurfAn(tx, akteur, { art: "INTERESSENT", versandwegId, interessentId, an: an.ok ? an.adressen : [], betreff: text.betreff.slice(0, MAX_BETREFF), text: text.text }, [
      { interessentSchreibenId: x.id, name: x.dateiname, mimeTyp: "application/pdf", groesse: x.groesse },
    ]);
  });
}

/**
 * Ein abgelegtes Dokument per E-Mail. Die App weiß nicht, an wen: Der Empfänger bleibt leer, die Seite des Entwurfs schlägt Adressen des Orts vor.
 * Hat die App es als Schreiben an die Mieter erzeugt, öffnet sich der Entwurf dafür (Empfänger und Anrede vorbelegt).
 */
export async function entwirfDokumentMail(akteur: Akteur, dokumentId: string): Promise<{ id: string }> {
  beginne(akteur);
  const d = await db.dokument.findUnique({ where: { id: dokumentId }, select: { id: true, titel: true, dateiname: true, mimeTyp: true, groesse: true, geschuetzt: true, ...DOKUMENT_ORT } });
  if (!d) throw new NichtGefundenFehler(DOKUMENT_UNBEKANNT);
  await verlangeTreffer(akteur, "aendern", (s, r) => db.dokument.count({ where: undBereich({ id: d.id }, dokumentBedingung(s, r)) }), DOKUMENT_UNBEKANNT);
  if (d.geschuetzt) throw new VerbotenFehler(MELDUNG_GESCHUETZT);
  const bezug = bezugDesDokuments(d);
  if (!bezug) throw new RegelFehler(MELDUNG_OHNE_ORT);
  if ((await mailbareSchreiben(akteur, [d.id])).has(d.id)) return entwirfSchreibenMail(akteur, d.id);
  const { vorbelegtId: versandwegId } = await verlangeWegwahl(akteur, bezug);
  const text = dokumentMail(ohneSteuerzeichen(d.titel), akteur.nutzer.name);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mail-entwurf:${akteur.nutzer.id}`}))`;
    const offen = await offenerEntwurf(tx, akteur, "DOKUMENT", { ...bezug, anhaenge: { some: { dokumentId: d.id } } });
    if (offen) return offen;
    return legeEntwurfAn(tx, akteur, { art: "DOKUMENT", versandwegId, ...bezug, an: [], betreff: text.betreff.slice(0, MAX_BETREFF), text: text.text }, [{ dokumentId: d.id, name: d.dateiname, mimeTyp: d.mimeTyp, groesse: d.groesse }]);
  });
}
