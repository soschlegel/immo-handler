// Der eine Weg, auf dem E-Mails die App verlassen (Paket „mailversand“). Jeder Versand – Schreiben, Auftrag, Antwort, Schreiben an
// Interessenten, Dokument, Testnachricht – geht durch
// `sendeMail` und beginnt mit einem Klick eines Menschen auf „Jetzt senden“ in der Vorschau.
//
// Ablauf und Regeln:
// 1. Nur mit Web-Sitzung (`verlangeWeb`), ab EDITOR und mit Änderungsrecht am Bezug; API-Keys, Assistenten und der Worker senden nie. Der Test
//    mail-wege.test.ts prüft zusätzlich, dass weder Worker noch REST/MCP diese Datei laden.
// 2. Vor dem Netzaufruf wird alles geprüft und vorbereitet: Weg (gehört einem Eigentümer der Einheit bzw. des Objekts, nutzbar; ein Gmail-Postfach nur durch
//    die Person, der es gehört – src/server/mail/weg.ts), Empfänger, Kopfzeilen, Anhänge (lesbar, nicht geschützt, Größe), bei Gmail das
//    Token mit Scope. Scheitert etwas davon, bleibt der Entwurf ein Entwurf.
// 3. Dann wechselt der Zustand unter Sperre von ENTWURF auf WIRD_GESENDET, mit der Version, die der Mensch in der Vorschau gesehen hat.
//    Den Wechsel gewinnt genau ein Aufruf – Doppelklick, zweiter Reiter oder Wiederholung gehen leer aus. Dabei zählt die Grenze je Person und
//    Stunde (AuditLog, übersteht einen Neustart).
// 4. Danach genau ein Versuch. Ausgang: gesendet, nicht gesendet oder unklar (src/server/mail/ausgang.ts); nichts wird von selbst wiederholt.
// 5. AuditLog je Versand mit Art, Weg und Zahlen, ohne Adressen, Betreff und Text.
//
// Fachliche Zustände („versendet“ an Abrechnung, Mahnung, Mieterhöhung, „beauftragt“ am Schaden) ändert der Versand nie: Sie lösen Fristen und
// Forderungen aus oder sperren die Abrechnung, und ob die E-Mail der maßgebliche Versand ist, entscheidet ein Mensch.

import { hatSteuerzeichen, leseEmpfaenger, mailZustand, MAX_ANHANG_BYTES, MAX_JE_STUNDE, NUR_MIT_ANHANG, gleicherFaden, ohneSteuerzeichen } from "@/lib/mail/regeln";
import { TEST_MAIL } from "@/lib/mail/texte";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich, verlangeFuerEigentuemer } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { clientDaten } from "@/server/gmail/google";
import { holeSendeToken, sendeGmail } from "@/server/gmail/senden";
import { MELDUNG_UNKLAR, type MailAusgang } from "@/server/mail/ausgang";
import { baueMime, neueMessageId } from "@/server/mail/mime";
import { MELDUNG_ZU_GROSS } from "@/server/mail/entwurf";
import { MAIL_UNBEKANNT, verlangeMail } from "@/server/mail/recht";
import { sendeSmtp } from "@/server/mail/smtp";
import { ladeSendeweg, ortDerMail, type Sendeweg } from "@/server/mail/weg";
import { schreibenOhneKosten, verlangeKostenOderBestaetigung, type OhneKostenBestaetigung } from "@/server/nebenkosten/ohne-kosten";
import { bereinigeDateiname, leseAbgelegteDatei } from "@/server/speicher";
import { pruefeVersion } from "./gemeinsam";
import { MELDUNG_GESCHUETZT, MELDUNG_NICHT_ENTWURF } from "./mail-entwuerfe";

const STUNDE_MS = 60 * 60 * 1000;
export const MELDUNG_GRENZE = `Höchstens ${MAX_JE_STUNDE} E-Mails je Person und Stunde. Bitte später erneut versuchen; der Entwurf bleibt.`;

type AnhangZeile = { name: string; mimeTyp: string; dokumentId: string | null; schadenFotoId: string | null; interessentSchreibenId: string | null };

/** Liest die Anhänge frisch und prüft sie noch einmal: lesbar für die Person, nicht geschützt, Datei vorhanden, zusammen nicht zu groß. */
async function ladeAnhaenge(akteur: Akteur, liste: AnhangZeile[], { schadenId, interessentId }: { schadenId: string | null; interessentId: string | null }) {
  const s = await ladeSicht(akteur);
  const fertig: { name: string; mimeTyp: string; inhalt: Buffer }[] = [];
  let summe = 0;
  for (const a of liste) {
    let hash: string | undefined;
    if (a.dokumentId) {
      const d = await db.dokument.findFirst({ where: undBereich({ id: a.dokumentId }, dokumentBedingung(s)), select: { sha256: true, geschuetzt: true } });
      if (d?.geschuetzt) throw new VerbotenFehler(MELDUNG_GESCHUETZT);
      hash = d?.sha256;
    } else if (a.schadenFotoId && schadenId) {
      hash = (await db.schadenFoto.findFirst({ where: { id: a.schadenFotoId, schadenId, imEingang: false }, select: { sha256: true } }))?.sha256;
    } else if (a.interessentSchreibenId && interessentId) {
      hash = (await db.interessentSchreiben.findFirst({ where: { id: a.interessentSchreibenId, interessentId }, select: { sha256: true } }))?.sha256;
    }
    const inhalt = hash ? await leseAbgelegteDatei(hash).catch(() => null) : null;
    if (!inhalt) throw new RegelFehler(`Der Anhang „${a.name}“ ist nicht mehr vorhanden. Bitte aus dem Entwurf nehmen.`);
    summe += inhalt.length;
    if (summe > MAX_ANHANG_BYTES) throw new RegelFehler(MELDUNG_ZU_GROSS);
    fertig.push({ name: bereinigeDateiname(ohneSteuerzeichen(a.name)), mimeTyp: a.mimeTyp, inhalt });
  }
  return fertig;
}

/**
 * Sendet einen Entwurf, genau einmal. `gezeigt` ist, was in der Vorschau stand: Hat sich der Weg oder seine Adresse inzwischen geändert, geht
 * die E-Mail nicht still unter einem anderen Absender hinaus; dazu die Bestätigung einer Abrechnung ohne Kosten. Wirft, solange nichts hinausgegangen ist und der Entwurf bleibt; danach steht der Ausgang an der E-Mail
 * und in der Rückgabe.
 */
export async function sendeMail(akteur: Akteur, id: string, baseVersion: unknown, gezeigt?: { versandwegId: string; absender: string } & OhneKostenBestaetigung): Promise<{ id: string; ausgang: MailAusgang["art"] }> {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  await verlangeMail(akteur, id, "aendern");
  const m = await db.ausgehendeMail.findUnique({ where: { id }, include: { anhaenge: { orderBy: { reihenfolge: "asc" } }, email: { select: { threadId: true, betreff: true, abgerufenVonId: true } } } });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  if (m.status !== "ENTWURF") throw new RegelFehler(MELDUNG_NICHT_ENTWURF);
  if (m.version !== version) throw new KonfliktFehler();

  const empfaenger = leseEmpfaenger(m.an.join(","));
  if (!empfaenger.ok) throw new RegelFehler(empfaenger.meldung);
  if (empfaenger.adressen.length === 0) throw new RegelFehler("Bitte mindestens einen Empfänger angeben.");
  if (!m.betreff.trim() || hatSteuerzeichen(m.betreff) || !m.text.trim()) throw new RegelFehler("Bitte Betreff und Text prüfen.");
  if (NUR_MIT_ANHANG.includes(m.art) && m.anhaenge.length === 0) throw new RegelFehler(`Das ${m.art === "DOKUMENT" ? "Dokument" : "Schreiben"} hängt nicht mehr an. Bitte den Entwurf verwerfen und ${m.art === "INTERESSENT" ? "am Interessenten" : "am Dokument"} neu beginnen.`);
  // Paket „wegweiser“: das Schreiben einer Nebenkostenabrechnung ohne Kosten nur nach ausdrücklicher Bestätigung
  verlangeKostenOderBestaetigung(akteur, await schreibenOhneKosten(m.anhaenge.flatMap((a) => a.dokumentId ?? [])), gezeigt ?? {});
  const anhaenge = await ladeAnhaenge(akteur, m.anhaenge, m);

  const w = await ladeSendeweg(akteur, m.versandwegId, m.art === "TEST" ? { test: true } : { ort: await ortDerMail(m) });
  if (!w.ok) throw new RegelFehler(w.grund);
  const { angabe } = w.weg;
  const absender = { name: angabe.absenderName, adresse: angabe.adresse, antwortAn: angabe.antwortAn };
  if (gezeigt && (gezeigt.versandwegId !== angabe.id || gezeigt.absender !== absender.adresse)) throw new RegelFehler(`Der Absender hat sich inzwischen geändert (jetzt „${angabe.bezeichnung}“, ${absender.adresse}). Bitte die Vorschau neu laden und erneut senden.`);
  const messageId = neueMessageId(absender.adresse);
  const mime = await baueMime({ absender, antwortAn: absender.antwortAn, an: empfaenger.adressen, betreff: m.betreff, text: m.text, anhaenge, messageId, inReplyTo: m.inReplyTo, referenzen: m.referenzen, datum: new Date() });
  const senden = await bereiteWegVor(w.weg, empfaenger.adressen, mime, m);

  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mail-senden:${akteur.nutzer.id}`}))`;
    const zuletzt = await tx.auditLog.count({ where: { nutzerId: akteur.nutzer.id, aktion: "senden", objektArt: "AusgehendeMail", zeitpunkt: { gte: new Date(Date.now() - STUNDE_MS) } } });
    if (zuletzt >= MAX_JE_STUNDE) throw new ZuVieleAnfragenFehler(3600, MELDUNG_GRENZE);
    const { count } = await tx.ausgehendeMail.updateMany({
      where: { id, version, status: "ENTWURF" },
      data: { status: "WIRD_GESENDET", versuchAm: new Date(), gesendetVonId: akteur.nutzer.id, weg: angabe.art, wegBezeichnung: angabe.bezeichnung, absender: absender.adresse, absenderName: absender.name, antwortAn: absender.antwortAn, messageId, version: { increment: 1 } },
    });
    if (count === 0) throw new RegelFehler(MELDUNG_NICHT_ENTWURF);
    await auditEintrag(tx, akteur, "senden", "AusgehendeMail", id, { art: m.art, weg: angabe.art, versandwegId: angabe.id, empfaenger: empfaenger.adressen.length, anhaenge: anhaenge.length });
  });

  // Ab hier kann die Nachricht draußen sein: kein Fehler mehr nach oben, der Ausgang wird festgehalten.
  const ausgang = await senden().catch((fehler: unknown): MailAusgang => {
    console.error("Mailversand:", fehler instanceof Error ? fehler.name : "Fehler");
    return { art: "unklar" };
  });
  await db.$transaction(async (tx) => {
    await tx.ausgehendeMail.update({
      where: { id },
      data:
        ausgang.art === "gesendet"
          ? { status: "GESENDET", gesendetAm: new Date(), gmailId: ausgang.gmailId, abgelehnt: ausgang.abgelehnt, version: { increment: 1 } }
          : { status: ausgang.art === "unklar" ? "UNKLAR" : "FEHLGESCHLAGEN", fehler: ausgang.art === "unklar" ? MELDUNG_UNKLAR : ausgang.meldung, version: { increment: 1 } },
    });
    await auditEintrag(tx, akteur, ausgang.art === "gesendet" ? "gesendet" : ausgang.art === "unklar" ? "senden-unklar" : "senden-fehlgeschlagen", "AusgehendeMail", id, {
      art: m.art,
      weg: angabe.art,
      ...(ausgang.art === "gesendet" && ausgang.abgelehnt.length > 0 ? { abgelehnt: ausgang.abgelehnt.length } : {}),
    });
  });
  return { id, ausgang: ausgang.art };
}

/** Bei Gmail vorab das Token samt Scope prüfen; zurück kommt der eine Netzaufruf. */
async function bereiteWegVor(weg: Sendeweg, an: string[], mime: Buffer, m: { betreff: string; email: { threadId: string; betreff: string; abgerufenVonId: string | null } | null }): Promise<() => Promise<MailAusgang>> {
  if (weg.art === "SMTP") return () => sendeSmtp(weg.smtp, { von: weg.angabe.adresse, an }, mime);
  const client = clientDaten();
  if (!client) throw new RegelFehler("Google ist auf dem Server nicht eingerichtet.");
  const token = await holeSendeToken(weg.refreshToken, client);
  if (!token.ok) throw new RegelFehler(token.meldung);
  // Gesprächsfäden gelten je Postfach und nur bei gleichem Betreff (Fundstelle in gmail/senden.ts).
  const faden = m.email && m.email.abgerufenVonId === weg.postfachNutzerId && gleicherFaden(m.betreff, m.email.betreff) ? m.email.threadId : null;
  return () => sendeGmail(token.accessToken, mime, faden);
}

/** „Testnachricht an mich“ über einen bestimmten Weg: wer den Eigentümer verwaltet, nur an die eigene Adresse, sonst wie jede andere E-Mail. */
export async function sendeTestnachricht(akteur: Akteur, versandwegId: string) {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  const unbekannt = "Diesen Versandweg gibt es nicht.";
  const weg = await db.versandweg.findUnique({ where: { id: versandwegId }, select: { eigentuemerId: true } });
  if (!weg) throw new NichtGefundenFehler(unbekannt);
  await verlangeFuerEigentuemer(akteur, weg.eigentuemerId, unbekannt);
  const m = await db.ausgehendeMail.create({ data: { art: "TEST", versandwegId, an: [akteur.nutzer.email], ...TEST_MAIL, erstelltVonId: akteur.nutzer.id }, select: { id: true, version: true } });
  try {
    const r = await sendeMail(akteur, m.id, m.version);
    return { ...r, fehler: (await db.ausgehendeMail.findUnique({ where: { id: m.id }, select: { fehler: true } }))?.fehler ?? null };
  } catch (fehler) {
    // Vor dem Senden gescheitert: Ein Entwurf der Testnachricht nützt niemandem.
    await db.ausgehendeMail.deleteMany({ where: { id: m.id, status: "ENTWURF" } });
    throw fehler;
  }
}

/** Unklarer Ausgang: Ein Mensch hat im Postfach nachgesehen und trägt ein, was er gefunden hat. Gesendet wird dabei nichts. */
export async function klaereMail(akteur: Akteur, id: string, baseVersion: unknown, gesendet: boolean) {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  await verlangeMail(akteur, id, "aendern");
  await db.$transaction(async (tx) => {
    const m = await tx.ausgehendeMail.findUnique({ where: { id }, select: { status: true, versuchAm: true, version: true } });
    if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
    if (mailZustand(m) !== "UNKLAR") throw new RegelFehler("Der Ausgang dieser E-Mail steht schon fest.");
    const { count } = await tx.ausgehendeMail.updateMany({
      where: { id, version, status: m.status },
      data: gesendet ? { status: "GESENDET", gesendetAm: m.versuchAm, fehler: null, version: { increment: 1 } } : { status: "FEHLGESCHLAGEN", fehler: "Von Hand als „nicht gesendet“ eingetragen.", version: { increment: 1 } },
    });
    if (count === 0) throw new KonfliktFehler();
    await auditEintrag(tx, akteur, "klaeren", "AusgehendeMail", id, { gesendet });
  });
}
