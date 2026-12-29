// Entwürfe ausgehender E-Mails (Paket „mailversand“): aus einem erzeugten Schreiben an die Mieter, aus einem Schaden an den Handwerker, als
// Antwort auf eine E-Mail. An Interessenten und zu beliebigen Dokumenten: mail-entwuerfe-dokumente.ts. Hier wird nie etwas gesendet – das tut nur `sendeMail` (mail-versand.ts). Regeln: src/lib/mail/regeln.ts.
//
// Rechte: nur Menschen in der Web-Oberfläche ab EDITOR, mit Änderungsrecht am Bezug (Mietverhältnis, Schaden, E-Mail). Anhängen lässt sich nur,
// was die Person lesen darf, und nie ein geschütztes Dokument. Name und Telefon des Mieters gehen nur mit ausdrücklichem Haken in den Auftrag.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { MELDUNG_IM_EINGANG } from "@/lib/im-eingang";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { absenderAnzeige } from "@/lib/mail/absender";
import { antwortBetreff, antwortKopf, hatSteuerzeichen, istMailAdresse, leseEmpfaenger, mailZustand, MAX_ANHAENGE, MAX_BETREFF, MAX_TEXT } from "@/lib/mail/regeln";
import { antwortText, auftragMail, schreibenMail } from "@/lib/mail/texte";
import { MAX_BESCHREIBUNG } from "@/lib/schaeden/arten";
import { anredeZeile, BRIEF_MIETER_AUSWAHL } from "@/lib/schreiben/anrede";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, emailBedingung, istEingeschraenkt, ladeSicht, undBereich, verlangeOrt, verlangeTreffer } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { mailDokumentWahl } from "@/server/dokumente/auswahl-bedingungen";
import { ladeVorgaenge } from "@/server/dokumente/eintrag";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { beginne, legeEntwurfAn, offenerEntwurf, pruefeAnhaenge, verlangeWegwahl } from "@/server/mail/entwurf";
import { MAIL_UNBEKANNT, verlangeMail } from "@/server/mail/recht";
import { ladeWegwahl, MAIL_BEZUG, ortDerMail } from "@/server/mail/weg";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { schadenOrtDaten } from "@/server/schreiben/schaden-ort";
import { finanzOrtFelder, finanzOrtVon } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { holeSchaden, UNBEKANNT_SCHADEN } from "./schaeden";
import { jaNeinOpt, optText, pflichtText } from "./schemata";

const DOKUMENT_UNBEKANNT = "Dieses Dokument gibt es nicht.";
export const MELDUNG_GESCHUETZT = "Geschützte Dokumente (Selbstauskunft und Nachweise) lassen sich nicht per E-Mail senden.";
export const MELDUNG_KEIN_SCHREIBEN = "Per E-Mail an die Mieter gehen nur Schreiben, die die App als PDF erzeugt hat und die am Mietverhältnis liegen.";
export const MELDUNG_NICHT_ENTWURF = "Diese E-Mail ist kein Entwurf mehr. Gesendet wird ein Entwurf höchstens einmal.";

/** Schreiben an die Mieter: ein von der App erzeugtes PDF am Mietverhältnis (oder an seiner Abrechnung) als Anhang. */
export async function entwirfSchreibenMail(akteur: Akteur, dokumentId: string): Promise<{ id: string }> {
  beginne(akteur);
  const d = await db.dokument.findUnique({
    where: { id: dokumentId },
    select: { id: true, dateiname: true, mimeTyp: true, groesse: true, geschuetzt: true, mietverhaeltnisId: true, abrechnung: { select: { mietverhaeltnisId: true } }, uebergabeprotokolle: { select: { id: true }, take: 1 } },
  });
  const mvId = d?.mietverhaeltnisId ?? d?.abrechnung?.mietverhaeltnisId;
  if (!d) throw new NichtGefundenFehler(DOKUMENT_UNBEKANNT);
  await verlangeTreffer(akteur, "aendern", async (s, r) => db.dokument.count({ where: undBereich({ id: d.id }, dokumentBedingung(s, r)) }), DOKUMENT_UNBEKANNT);
  if (d.geschuetzt) throw new VerbotenFehler(MELDUNG_GESCHUETZT);
  const vorgang = (await ladeVorgaenge(db, [d.id])).get(d.id) ?? (d.uebergabeprotokolle[0] ? `Uebergabeprotokoll:${d.uebergabeprotokolle[0].id}` : null);
  if (!mvId || !vorgang || d.mimeTyp !== "application/pdf") throw new RegelFehler(MELDUNG_KEIN_SCHREIBEN);
  await verlangeOrt(akteur, { mietverhaeltnisId: mvId }, "aendern", DOKUMENT_UNBEKANNT);
  const { vorbelegtId: versandwegId } = await verlangeWegwahl(akteur, { mietverhaeltnisId: mvId });
  const mv = await db.mietverhaeltnis.findUniqueOrThrow({
    where: { id: mvId },
    select: { wohnungId: true, wohnung: { select: { bezeichnung: true } }, mieter: { select: { ...BRIEF_MIETER_AUSWAHL, email: true }, orderBy: MIETER_REIHENFOLGE } },
  });
  const an = leseEmpfaenger(mv.mieter.map((m) => m.email?.trim() ?? "").filter(istMailAdresse).slice(0, 5).join(","));
  const text = schreibenMail({ vorgang, anrede: anredeZeile(mv.mieter), einheit: mv.wohnung.bezeichnung, vermieter: (await vermieterDerEinheit(db, mv.wohnungId)).vermieter });
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mail-entwurf:${akteur.nutzer.id}`}))`;
    const offen = await offenerEntwurf(tx, akteur, "SCHREIBEN", { mietverhaeltnisId: mvId, anhaenge: { some: { dokumentId: d.id } } });
    if (offen) return offen;
    return legeEntwurfAn(tx, akteur, { art: "SCHREIBEN", versandwegId, mietverhaeltnisId: mvId, an: an.ok ? an.adressen : [], betreff: text.betreff.slice(0, MAX_BETREFF), text: text.text }, [{ dokumentId: d.id, name: d.dateiname, mimeTyp: d.mimeTyp, groesse: d.groesse }]);
  });
}

const auftragSchema = z.object({
  beschreibung: pflichtText("Bitte beschreiben, was zu tun ist.", MAX_BESCHREIBUNG),
  wunschtermin: optText(200),
  angebot: jaNeinOpt(),
  mieterNennen: jaNeinOpt(),
  fotoIds: z.array(z.string().max(50)).max(MAX_ANHAENGE, `Höchstens ${MAX_ANHAENGE} Fotos.`).default([]),
});

/** Auftrag bzw. Bitte um ein Angebot an den Handwerker des Schadens, mit den gewählten Fotos. */
export async function entwirfAuftragMail(akteur: Akteur, schadenId: string, eingabe: unknown): Promise<{ id: string }> {
  beginne(akteur);
  const x = await holeSchaden(akteur, schadenId);
  await verlangeOrt(akteur, finanzOrtFelder(finanzOrtVon(x)), "aendern", UNBEKANNT_SCHADEN);
  const d = pruefe(auftragSchema, eingabe);
  if (!x.kontakt) throw new RegelFehler("Bitte zuerst am Schaden unter „Handwerker und Termin“ einen Handwerker wählen.");
  const { vorbelegtId: versandwegId } = await verlangeWegwahl(akteur, { schadenId });
  const ids = [...new Set(d.fotoIds)];
  const fotos = ids.length ? await db.schadenFoto.findMany({ where: { schadenId, id: { in: ids } }, select: { id: true, mimeTyp: true, groesse: true, imEingang: true }, orderBy: { reihenfolge: "asc" } }) : [];
  if (fotos.length !== ids.length) throw new EingabeFehler({ fotoIds: "Mindestens eines der Fotos gibt es nicht mehr. Bitte die Seite neu laden." });
  if (fotos.some((f) => f.imEingang)) throw new EingabeFehler({ fotoIds: MELDUNG_IM_EINGANG });
  // Ohne Haken werden Name und Telefon des Mieters gar nicht erst geladen.
  const vorOrt =
    d.mieterNennen && x.mietverhaeltnisId
      ? await db.mieter.findMany({ where: { mietverhaeltnisId: x.mietverhaeltnisId }, select: { name: true, telefon: true }, orderBy: MIETER_REIHENFOLGE })
      : null;
  const text = auftragMail({
    ...(await schadenOrtDaten(x)),
    angebot: d.angebot === true,
    kontaktName: kontaktAnzeigeName(x.kontakt),
    raum: x.raum,
    titel: x.titel,
    beschreibung: d.beschreibung,
    wunschtermin: d.wunschtermin,
    vorOrt,
    fotos: fotos.length,
  });
  const email = x.kontakt.email?.trim() ?? "";
  return db.$transaction((tx) =>
    legeEntwurfAn(
      tx,
      akteur,
      { art: "AUFTRAG", versandwegId, schadenId, an: istMailAdresse(email) ? [email] : [], betreff: text.betreff.slice(0, MAX_BETREFF), text: text.text },
      fotos.map((f, i) => ({ schadenFotoId: f.id, name: `Foto_${i + 1}.jpg`, mimeTyp: f.mimeTyp, groesse: f.groesse })),
    ),
  );
}

/** Freie Antwort auf eine E-Mail aus dem Postfach, an deren Absender. */
export async function entwirfAntwortMail(akteur: Akteur, emailId: string): Promise<{ id: string }> {
  beginne(akteur);
  const unbekannt = "Diese E-Mail gibt es nicht.";
  await verlangeTreffer(akteur, "aendern", (s, r) => db.email.count({ where: undBereich({ id: emailId }, emailBedingung(s, r)) }), unbekannt);
  const e = await db.email.findUnique({ where: { id: emailId }, select: { von: true, vonAdresse: true, betreff: true, messageId: true, referenzen: true } });
  if (!e) throw new NichtGefundenFehler(unbekannt);
  const { vorbelegtId: versandwegId } = await verlangeWegwahl(akteur, { emailId });
  const name = absenderAnzeige(e.von);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mail-entwurf:${akteur.nutzer.id}`}))`;
    const offen = await offenerEntwurf(tx, akteur, "ANTWORT", { emailId });
    if (offen) return offen;
    return legeEntwurfAn(
      tx,
      akteur,
      { art: "ANTWORT", versandwegId, emailId, an: istMailAdresse(e.vonAdresse) ? [e.vonAdresse] : [], betreff: antwortBetreff(e.betreff), text: antwortText(name.includes("@") || name.startsWith("(") ? null : name, akteur.nutzer.name), ...antwortKopf(e) },
      [],
    );
  });
}

const entwurfSchema = z.object({
  versandwegId: optText(50),
  an: z.string({ error: "Bitte die Empfänger angeben." }).max(2000).transform((t, ctx) => {
    const r = leseEmpfaenger(t);
    if (r.ok) return r.adressen;
    ctx.addIssue({ code: "custom", message: r.meldung });
    return z.NEVER;
  }),
  betreff: pflichtText("Bitte einen Betreff angeben.", MAX_BETREFF).refine((s) => !hatSteuerzeichen(s), "Der Betreff darf keine Zeilenumbrüche oder Steuerzeichen enthalten."),
  text: z
    .string({ error: "Bitte einen Text schreiben." })
    .transform((t) => t.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trimEnd())
    .refine((t) => t.trim().length > 0, "Bitte einen Text schreiben.")
    .refine((t) => t.length <= MAX_TEXT, `Höchstens ${MAX_TEXT} Zeichen.`),
});

/** Ändert einen Entwurf unter seiner Version; `arbeit` läuft in derselben Transaktion. Nach dem Senden geht nichts mehr. */
async function aendereInTx(akteur: Akteur, id: string, baseVersion: unknown, daten: Prisma.AusgehendeMailUncheckedUpdateManyInput, arbeit?: (tx: Tx) => Promise<void>) {
  const version = pruefeVersion(baseVersion);
  await verlangeMail(akteur, id, "aendern");
  return db.$transaction(async (tx) => {
    const { count } = await tx.ausgehendeMail.updateMany({ where: { id, version, status: "ENTWURF" }, data: { ...daten, version: { increment: 1 } } });
    if (count === 0) {
      const jetzt = await tx.ausgehendeMail.findUnique({ where: { id }, select: { status: true } });
      if (jetzt && jetzt.status !== "ENTWURF") throw new RegelFehler(MELDUNG_NICHT_ENTWURF);
      await pruefeAktualisiert(0, async () => jetzt, MAIL_UNBEKANNT);
    }
    await arbeit?.(tx);
    await auditEintrag(tx, akteur, "aendern", "AusgehendeMail", id);
    return { id, version: version + 1 };
  });
}

/** `zurVorschau`: Der Versandweg ist dann Pflicht. Ohne das Feld in der Eingabe bleibt der bisherige. */
export async function aendereMailEntwurf(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown, zurVorschau = false) {
  beginne(akteur);
  const { versandwegId, ...d } = pruefe(entwurfSchema, eingabe);
  await verlangeMail(akteur, id, "aendern");
  const m = await db.ausgehendeMail.findUnique({ where: { id }, select: { ...MAIL_BEZUG, versandwegId: true } });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  const mitFeld = typeof eingabe === "object" && eingabe !== null && "versandwegId" in eingabe;
  const weg = mitFeld ? versandwegId : m.versandwegId;
  if (zurVorschau && !weg) throw new EingabeFehler({ versandwegId: "Bitte den Versandweg wählen." });
  if (mitFeld && weg && !(await ladeWegwahl(akteur, await ortDerMail(m))).wege.some((w) => w.id === weg)) throw new EingabeFehler({ versandwegId: "Diesen Versandweg können Sie hier nicht nutzen. Bitte einen anderen wählen." });
  return aendereInTx(akteur, id, baseVersion, { ...d, versandwegId: weg });
}

/** Hängt ein Dokument der App an (Schreiben, Antwort, Dokument; Aufträge tragen nur Fotos des Schadens, E-Mails an Interessenten nur deren Schreiben). */
export async function haengeMailDokumentAn(akteur: Akteur, id: string, baseVersion: unknown, dokumentId: string) {
  beginne(akteur);
  await verlangeMail(akteur, id, "aendern");
  const mail = await db.ausgehendeMail.findUnique({ where: { id }, select: { art: true, mietverhaeltnisId: true, anhaenge: { select: { dokumentId: true, groesse: true } } } });
  if (!mail) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  const wahl = mailDokumentWahl(mail);
  if (!wahl) throw new RegelFehler("An diese E-Mail lassen sich keine weiteren Dokumente hängen.");
  if (!dokumentId) throw new EingabeFehler({ dokumentId: "Bitte ein Dokument wählen." });
  const d = await db.dokument.findFirst({ where: undBereich({ id: dokumentId }, dokumentBedingung(await ladeSicht(akteur))), select: { id: true, dateiname: true, mimeTyp: true, groesse: true, geschuetzt: true } });
  if (!d) throw new NichtGefundenFehler(DOKUMENT_UNBEKANNT);
  if (d.geschuetzt) throw new VerbotenFehler(MELDUNG_GESCHUETZT);
  if ((await db.dokument.count({ where: { AND: [{ id: d.id }, wahl] } })) === 0) throw new EingabeFehler({ dokumentId: "Dieses Dokument steht hier nicht zur Wahl." });
  if (mail.anhaenge.some((a) => a.dokumentId === d.id)) throw new EingabeFehler({ dokumentId: "Dieses Dokument hängt schon an." });
  return aendereInTx(akteur, id, baseVersion, {}, async (tx) => {
    const bisher = await tx.ausgehenderAnhang.findMany({ where: { mailId: id }, select: { groesse: true, reihenfolge: true } });
    pruefeAnhaenge([...bisher, d]);
    await tx.ausgehenderAnhang.create({ data: { mailId: id, dokumentId: d.id, name: d.dateiname, mimeTyp: d.mimeTyp, groesse: d.groesse, reihenfolge: Math.max(-1, ...bisher.map((b) => b.reihenfolge)) + 1 } });
  });
}

export async function entferneMailAnhang(akteur: Akteur, id: string, baseVersion: unknown, anhangId: string) {
  beginne(akteur);
  return aendereInTx(akteur, id, baseVersion, {}, async (tx) => {
    const { count } = await tx.ausgehenderAnhang.deleteMany({ where: { id: anhangId, mailId: id } });
    if (count === 0) throw new NichtGefundenFehler("Diesen Anhang gibt es nicht.");
  });
}

/** Entwürfe verwirft, wer sie ändern darf. Gesendetes löschen nur Administratoren (eingeschränkte Bearbeiter an eigenen Orten, Zusatzrecht). */
export async function loescheMail(akteur: Akteur, id: string) {
  beginne(akteur);
  await verlangeMail(akteur, id, "aendern");
  const m = await db.ausgehendeMail.findUnique({ where: { id }, select: { art: true, status: true, versuchAm: true, version: true } });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  if (m.status !== "ENTWURF") {
    if (istEingeschraenkt(akteur)) await verlangeMail(akteur, id, "zusatz");
    else verlangeVerwalten(akteur);
    if (mailZustand(m) === "WIRD_GESENDET") throw new RegelFehler("Die E-Mail wird gerade gesendet. Bitte kurz warten.");
  }
  await db.$transaction(async (tx) => {
    // Unter Version und Zustand: Ein Entwurf, der inzwischen gesendet wird, verschwindet nicht.
    const { count } = await tx.ausgehendeMail.deleteMany({ where: { id, version: m.version, status: m.status } });
    await pruefeAktualisiert(count, () => tx.ausgehendeMail.findUnique({ where: { id }, select: { id: true } }), MAIL_UNBEKANNT);
    await auditEintrag(tx, akteur, "loeschen", "AusgehendeMail", id, { art: m.art, status: m.status });
  });
}

/** Neuer Entwurf mit dem Inhalt einer nicht oder unklar gesendeten E-Mail – der ausdrückliche zweite Versuch. Anhänge, deren Quelle fehlt, entfallen. */
export async function kopiereMailAlsEntwurf(akteur: Akteur, id: string): Promise<{ id: string }> {
  beginne(akteur);
  await verlangeMail(akteur, id, "aendern");
  const m = await db.ausgehendeMail.findUnique({ where: { id }, include: { anhaenge: { orderBy: { reihenfolge: "asc" } } } });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  if (m.art === "TEST" || !["FEHLGESCHLAGEN", "UNKLAR"].includes(mailZustand(m))) throw new RegelFehler("Einen neuen Entwurf gibt es nur aus einer E-Mail, die nicht oder unklar gesendet ist.");
  // Derselbe Weg, wenn die Person ihn nutzen kann, sonst wie bei einem neuen Entwurf.
  const wahl = await verlangeWegwahl(akteur, m);
  const versandwegId = wahl.wege.some((w) => w.id === m.versandwegId) ? m.versandwegId : wahl.vorbelegtId;
  return db.$transaction((tx) =>
    legeEntwurfAn(
      tx,
      akteur,
      { art: m.art, versandwegId, an: m.an, betreff: m.betreff, text: m.text, mietverhaeltnisId: m.mietverhaeltnisId, schadenId: m.schadenId, emailId: m.emailId, interessentId: m.interessentId, wohnungId: m.wohnungId, wohnobjektId: m.wohnobjektId, inReplyTo: m.inReplyTo, referenzen: m.referenzen },
      m.anhaenge.flatMap((a) => (a.dokumentId || a.schadenFotoId || a.interessentSchreibenId ? [{ dokumentId: a.dokumentId ?? undefined, schadenFotoId: a.schadenFotoId ?? undefined, interessentSchreibenId: a.interessentSchreibenId ?? undefined, name: a.name, mimeTyp: a.mimeTyp, groesse: a.groesse }] : [])),
    ),
  );
}
