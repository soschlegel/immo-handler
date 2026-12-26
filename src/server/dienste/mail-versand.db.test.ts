// Datenbank-Test (Paket „mailversand“): Einstellung, Entwürfe an allen drei Stellen, Versand über SMTP und Gmail gegen Attrappen auf 127.0.0.1.
// Es geht nie eine echte E-Mail hinaus; alle Adressen enden auf example.com, example oder .test.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_JE_STUNDE } from "@/lib/mail/regeln";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { GMAIL_SCOPE, GMAIL_SENDE_SCOPE } from "@/server/gmail/oauth";
import { APP, mitScheinGoogle, verbinde } from "@/server/gmail/test-verbinden";
import { leseMime } from "@/server/mail/test-mime";
import { SMTP_ZEIT } from "@/server/mail/smtp";
import { erzeugeZertifikat, starteTestSmtp } from "@/server/mail/test-smtp";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeDateiAb } from "@/server/speicher";
import { beginneGmailVerbindung, schliesseGmailVerbindungAb, trenneGmailVerbindung } from "./gmail-verbindung";
import { holeMailBereit, holeMailEinstellung, setzeMailEinstellung } from "./mail-einstellung";
import { aendereMailEntwurf, entferneMailAnhang, entwirfAntwortMail, entwirfAuftragMail, entwirfSchreibenMail, haengeMailDokumentAn, kopiereMailAlsEntwurf, loescheMail } from "./mail-entwuerfe";
import { holeMail, holeMailStand, holeZitatQuelle, listeMails, versandVermerke } from "./mail-listen";
import { klaereMail, sendeMail, sendeTestnachricht } from "./mail-versand";
import { loescheSchaden } from "./schaeden";
import { bauePruefbestand, ernaAkteur, type Pruefbestand } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";

const PASSWORT = "smtp-geheimnis-4711";
const PDF = Buffer.from("%PDF-1.4 Testschreiben ä");
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e);

describe.skipIf(!hatTestDatenbank)("Mailversand (Datenbank)", { timeout: 30_000 }, () => {
  const n = mitNutzern();
  const google = mitScheinGoogle();
  const zertifikat = erzeugeZertifikat();
  let smtp: Awaited<ReturnType<typeof starteTestSmtp>>;
  let ablage = "";
  let b: Pruefbestand;
  let brief = "";
  let email = "";
  let schaden = "";
  let foto = "";

  const smtpEingabe = (teil: Record<string, string> = {}) => ({
    weg: "SMTP",
    smtpHost: "localhost",
    smtpPort: String(smtp.port),
    smtpSicherheit: "TLS",
    smtpBenutzer: "app",
    smtpPasswort: PASSWORT,
    smtpAdresse: "verwaltung@example.com",
    absenderName: "Hausverwaltung Müller",
    antwortAdresse: "buero@example.com",
    ...teil,
  });
  const richteSmtpEin = async (teil = {}) => setzeMailEinstellung(n.admin.sitzung, (await holeMailEinstellung(n.admin.sitzung)).version, smtpEingabe(teil));
  const version = async (id: string) => (await db.ausgehendeMail.findUniqueOrThrow({ where: { id } })).version;
  const sende = async (a: Akteur, id: string) => sendeMail(a, id, await version(id));
  const stand = (id: string) => db.ausgehendeMail.findUniqueOrThrow({ where: { id }, include: { anhaenge: true } });
  const setze = async (a: Akteur, id: string, teil: { an?: string; betreff?: string; text?: string }) => aendereMailEntwurf(a, id, await version(id), { an: "erik@eigen.test", betreff: "Betreff", text: "Text", ...teil });

  const alleinVerbunden = async (erteilt: string[] = []) => {
    google.s.zustand.erteilt = erteilt;
    return (await verbinde(google.s, n.admin.sitzung)).verbindung;
  };
  const erlaubeSenden = async (a: Akteur, erteilt: string[]) => {
    google.s.zustand.erteilt = erteilt;
    const start = await beginneGmailVerbindung(a, APP, true);
    const url = new URL(start.url);
    const code = google.s.zustimmen(url.searchParams.get("code_challenge")!);
    return { url, ergebnis: schliesseGmailVerbindungAb(a, { code, state: url.searchParams.get("state"), fehler: null, cookie: start.cookie, basis: APP }) };
  };

  beforeAll(async () => {
    setDefaultCACertificates([...getCACertificates("default"), zertifikat.cert]);
    ablage = await mkdtemp(join(tmpdir(), "immo-mail-"));
    process.env.DATA_DIR = ablage;
    process.env.AUTH_SECRET ||= "test-auth-secret-mit-genug-zeichen-1234";
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    Object.assign(google.s.zustand, { erteilt: [], gesendet: [], sendeModus: "ok" });
    smtp = await starteTestSmtp({ zertifikat, sicherheit: "TLS", benutzer: "app", passwort: PASSWORT });
    b = await bauePruefbestand(n.admin.sitzung);
    const hash = await legeDateiAb(PDF);
    const dok = await db.dokument.create({ data: { titel: "Zahlungserinnerung – Erik", kategorie: "KORRESPONDENZ", mietverhaeltnisId: b.eigen.mv1.id, dateiname: "Größe_Erinnerung.pdf", mimeTyp: "application/pdf", groesse: PDF.length, sha256: hash } });
    brief = dok.id;
    await db.auditLog.create({ data: { nutzerId: n.admin.id, kanal: "WEB", aktion: "exportieren", objektArt: "Mahnschreiben", objektId: "m1", details: { dokumentId: brief } } });
    email = (await db.email.create({ data: { gmailId: "g-eigen", threadId: "t-eigen", von: "Erik Eigenmieter <erik@eigen.test>", vonAdresse: "erik@eigen.test", an: "ich@gmail.test", betreff: "Heizung kalt", datum: new Date("2026-12-01T10:00:00Z"), text: "Guten Tag,\ndie Heizung ist kalt.", messageId: "<frage@eigen.test>", referenzen: "<erste@eigen.test>", mietverhaeltnisId: b.eigen.mv1.id, abgerufenVonId: n.admin.id } })).id;
    const kontakt = await db.kontakt.create({ data: { rolle: "HANDWERKER", name: "Rolf Rohr", email: "rohr@example.com", fuerAlleObjekte: true } });
    schaden = (await db.schaden.create({ data: { titel: "Hahn tropft", beschreibung: "Dichtung defekt", wohnungId: b.eigen.w1.id, mietverhaeltnisId: b.eigen.mv1.id, gemeldetAm: new Date("2026-12-01"), kontaktId: kontakt.id } })).id;
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 7]);
    foto = (await db.schadenFoto.create({ data: { schadenId: schaden, dateiname: "f.jpg", mimeTyp: "image/jpeg", groesse: jpg.length, sha256: await legeDateiAb(jpg), reihenfolge: 0 } })).id;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    SMTP_ZEIT.antwort = 60_000;
    await smtp.schliessen();
  });

  describe("Einstellung", () => {
    it("nur ADMIN in der Web-Sitzung; das Passwort steht verschlüsselt in der Datenbank und sonst nirgends", async () => {
      for (const a of [n.editor.sitzung, n.viewer.sitzung, { ...n.admin.sitzung, art: "key", scope: "WRITE", keyPraefix: "x" } as Akteur]) {
        expect(await fehlerVon(setzeMailEinstellung(a, 1, smtpEingabe()))).toBeInstanceOf(VerbotenFehler);
        expect(await fehlerVon(holeMailEinstellung(a))).toBeInstanceOf(VerbotenFehler);
      }
      await richteSmtpEin();
      const roh = await db.mailversand.findUniqueOrThrow({ where: { id: "app" } });
      expect(roh.smtpPasswortVerschluesselt).toMatch(/^v1\./);
      const sichtbar = JSON.stringify([await holeMailEinstellung(n.admin.sitzung), await holeMailBereit(n.admin.sitzung), await db.auditLog.findMany()]);
      expect(sichtbar).not.toContain(PASSWORT);
      expect(sichtbar).not.toContain(roh.smtpPasswortVerschluesselt!);
      expect((await holeMailEinstellung(n.admin.sitzung)).smtp.passwortHinterlegt).toBe(true);
    });

    it("leeres Passwort bleibt; anderer Server verlangt es neu; anderer Weg lässt die SMTP-Angaben stehen", async () => {
      await richteSmtpEin();
      const box = (await db.mailversand.findUniqueOrThrow({ where: { id: "app" } })).smtpPasswortVerschluesselt;
      await richteSmtpEin({ smtpPasswort: "", absenderName: "Neu" });
      expect((await db.mailversand.findUniqueOrThrow({ where: { id: "app" } })).smtpPasswortVerschluesselt).toBe(box);
      expect(await fehlerVon(richteSmtpEin({ smtpPasswort: "", smtpHost: "smtp.fremd.example" }))).toMatchObject({ feldFehler: { smtpPasswort: expect.any(String) } });
      await setzeMailEinstellung(n.admin.sitzung, (await holeMailEinstellung(n.admin.sitzung)).version, { weg: "", absenderName: "Neu", antwortAdresse: "" });
      expect(await db.mailversand.findUniqueOrThrow({ where: { id: "app" } })).toMatchObject({ weg: null, smtpHost: "localhost", smtpPasswortVerschluesselt: box });
      expect((await holeMailBereit(n.editor.sitzung)).stand).toEqual({ bereit: false, grund: "Der E-Mail-Versand ist ausgeschaltet." });
    });

    it("lehnt Unverschlüsseltes, Schemata im Server und eingeschleuste Zeilen ab", async () => {
      for (const teil of [{ smtpSicherheit: "KEINE" }, { smtpHost: "http://x.example" }, { smtpPort: "0" }, { smtpAdresse: "A <a@example.com>" }, { absenderName: "a\r\nBcc: b@example.com" }, { antwortAdresse: "a@example.com\nX: 1" }, { smtpAdresse: "" }]) {
        expect(await fehlerVon(richteSmtpEin(teil)), JSON.stringify(teil)).toMatchObject({ feldFehler: { [Object.keys(teil)[0]]: expect.any(String) } });
      }
      expect(await db.mailversand.count()).toBe(0);
    });

    it("Testnachricht: nur ADMIN, nur an die eigene Adresse; der Fehler des Servers steht als fester Text da", async () => {
      await richteSmtpEin();
      expect(await fehlerVon(sendeTestnachricht(n.editor.sitzung))).toBeInstanceOf(VerbotenFehler);
      expect(await sendeTestnachricht(n.admin.sitzung)).toMatchObject({ ausgang: "gesendet" });
      expect(smtp.zustand.mails.map((m) => m.an)).toEqual([[n.admin.email]]);
      await richteSmtpEin({ smtpPasswort: "falsch" });
      expect(await sendeTestnachricht(n.admin.sitzung)).toMatchObject({ ausgang: "fehlgeschlagen", fehler: "Der Server hat Benutzername oder Passwort nicht angenommen (Code 535)." });
      // Testnachrichten sehen nur Administratoren
      expect([(await listeMails(n.admin.sitzung)).gesamt, (await listeMails(n.editor.sitzung)).eintraege.filter((m) => m.art === "TEST").length]).toEqual([3, 0]);
    });
  });

  describe("Wer senden darf", () => {
    it("nie ohne Web-Sitzung, nie als Betrachter – und dann verlässt nichts die App", async () => {
      await richteSmtpEin();
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      const keys = (["READ", "WRITE"] as const).flatMap((scope) => [n.admin, n.editor].map((x) => ({ art: "key", nutzer: x.sitzung.nutzer, scope, keyPraefix: "immo_x" }) as Akteur));
      for (const a of [...keys, n.viewer.sitzung]) {
        expect(await fehlerVon(sendeMail(a, id, 1))).toBeInstanceOf(VerbotenFehler);
        expect(await fehlerVon(sendeTestnachricht(a))).toBeInstanceOf(VerbotenFehler);
        expect(await fehlerVon(entwirfSchreibenMail(a, brief))).toBeInstanceOf(VerbotenFehler);
      }
      expect([(await stand(id)).status, smtp.zustand.verbindungen]).toEqual(["ENTWURF", 0]);
    });

    it("eingeschränkte Bearbeiterin: im eigenen Bereich ja, fremde Dokumente nie als Anhang", async () => {
      await richteSmtpEin();
      const erna = () => ernaAkteur(b.ernaId);
      const { id } = await entwirfAntwortMail(erna(), email);
      expect(await fehlerVon(haengeMailDokumentAn(erna(), id, await version(id), b.fremd.dokW2.id))).toMatchObject({ status: 404 });
      await haengeMailDokumentAn(erna(), id, await version(id), brief);
      expect(await sende(erna(), id)).toMatchObject({ ausgang: "gesendet" });
      // Liegt ein Anhang inzwischen außerhalb des Bereichs, geht nichts hinaus.
      const { id: zweite } = await entwirfAntwortMail(erna(), email);
      await db.ausgehenderAnhang.create({ data: { mailId: zweite, dokumentId: b.fremd.dokW2.id, name: "x", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } });
      expect(await fehlerVon(sende(erna(), zweite))).toMatchObject({ status: 422 });
      expect(smtp.zustand.mails).toHaveLength(1);
    });
  });

  describe("Schreiben an Mieter", () => {
    it("Entwurf mit Adresse, Anrede und PDF; nach dem Senden Vermerk am Dokument, AuditLog ohne Inhalt, Status des Schreibens unverändert", async () => {
      await richteSmtpEin();
      const mahn = await db.mahnschreiben.create({ data: { mietverhaeltnisId: b.eigen.mv1.id, art: "ERINNERUNG", datum: new Date("2026-12-01"), fristBis: new Date("2026-12-11"), rueckstandCent: 100, dokumentId: brief } });
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      expect((await entwirfSchreibenMail(n.editor.sitzung, brief)).id).toBe(id);
      const e = await holeMail(n.editor.sitzung, id);
      expect(e).toMatchObject({ an: ["erik@eigen.test"], betreff: "Schreiben zu Ihrem Mietkonto – E-1", bekannt: [{ adresse: "erik@eigen.test", name: "Erik Eigenmieter (Mieter)" }], frueher: [] });
      expect(e.text).toContain("Guten Tag Erik Eigenmieter,");
      expect(await sende(n.editor.sitzung, id)).toEqual({ id, ausgang: "gesendet" });

      const [post] = smtp.zustand.mails;
      expect([post.von, post.an]).toEqual(["verwaltung@example.com", ["erik@eigen.test"]]);
      const m = leseMime(post.roh);
      expect([m.kopf("from"), m.kopf("reply-to"), m.kopf("subject"), m.kopf("in-reply-to")]).toEqual(["Hausverwaltung Müller <verwaltung@example.com>", "buero@example.com", e.betreff, null]);
      expect(m.anhaenge).toEqual([{ name: "Größe_Erinnerung.pdf", mimeTyp: "application/pdf", inhalt: PDF }]);

      expect(await stand(id)).toMatchObject({ status: "GESENDET", weg: "SMTP", absender: "verwaltung@example.com", antwortAn: "buero@example.com", gesendetVonId: n.editor.id, messageId: m.kopf("message-id") });
      expect((await versandVermerke(n.viewer.sitzung, [brief])).get(brief)).toMatchObject([{ mailId: id, zustand: "GESENDET", an: ["erik@eigen.test"], weg: "SMTP", von: "EDITOR" }]);
      expect(await db.mahnschreiben.findUniqueOrThrow({ where: { id: mahn.id } })).toMatchObject({ versendetAm: null, versandWeg: null, version: 1 });
      const log = await db.auditLog.findMany({ where: { objektArt: "AusgehendeMail", objektId: id }, orderBy: { zeitpunkt: "asc" } });
      expect(log.map((x) => x.aktion)).toEqual(["anlegen", "senden", "gesendet"]);
      expect(JSON.stringify(log)).not.toMatch(/erik|Mietkonto|Anhang finden/i);
      // zweiter Entwurf warnt, dass das Schreiben schon hinausging
      expect((await holeMail(n.editor.sitzung, (await entwirfSchreibenMail(n.editor.sitzung, brief)).id)).frueher).toHaveLength(1);
    });

    it("geschützte Dokumente gehen auf keinem Weg hinaus; hochgeladene sind keine Schreiben", async () => {
      await richteSmtpEin();
      const geschuetzt = await db.dokument.create({ data: { titel: "Selbstauskunft", kategorie: "SONSTIGES", mietverhaeltnisId: b.eigen.mv1.id, dateiname: "s.pdf", mimeTyp: "application/pdf", groesse: PDF.length, sha256: (await db.dokument.findUniqueOrThrow({ where: { id: brief } })).sha256, geschuetzt: true } });
      await db.auditLog.create({ data: { nutzerId: n.admin.id, kanal: "WEB", aktion: "erzeugen", objektArt: "Selbstauskunft", objektId: "x", details: { dokumentId: geschuetzt.id } } });
      expect(await fehlerVon(entwirfSchreibenMail(n.admin.sitzung, geschuetzt.id))).toBeInstanceOf(VerbotenFehler);
      expect((await holeMailStand(n.admin.sitzung, [geschuetzt.id, brief, b.eigen.dok1.id])).mailbar).toEqual(new Set([brief]));
      const { id } = await entwirfAntwortMail(n.admin.sitzung, email);
      expect(await fehlerVon(haengeMailDokumentAn(n.admin.sitzung, id, await version(id), geschuetzt.id))).toBeInstanceOf(VerbotenFehler);
      // auch nicht, wenn der Anhang am Dienst vorbei entstanden wäre
      await db.ausgehenderAnhang.create({ data: { mailId: id, dokumentId: geschuetzt.id, name: "s.pdf", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } });
      expect(await fehlerVon(sende(n.admin.sitzung, id))).toBeInstanceOf(VerbotenFehler);
      expect([(await stand(id)).status, smtp.zustand.verbindungen]).toEqual(["ENTWURF", 0]);
      expect(await fehlerVon(entwirfSchreibenMail(n.admin.sitzung, b.eigen.dok1.id))).toMatchObject({ status: 422 });
    });

    it("eingeschleuste Zeilen in Betreff und Empfänger werden abgelehnt, auch direkt in der Datenbank", async () => {
      await richteSmtpEin();
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      expect(await fehlerVon(setze(n.editor.sitzung, id, { betreff: "x\r\nBcc: opfer@example.com" }))).toMatchObject({ feldFehler: { betreff: expect.any(String) } });
      expect(await fehlerVon(setze(n.editor.sitzung, id, { an: "erik@eigen.test>\r\nBcc: <opfer@example.com" }))).toMatchObject({ feldFehler: { an: expect.any(String) } });
      expect(await fehlerVon(setze(n.editor.sitzung, id, { an: "a1@example.com,a2@example.com,a3@example.com,a4@example.com,a5@example.com,a6@example.com" }))).toMatchObject({ feldFehler: { an: "Höchstens 5 Empfänger." } });
      await db.ausgehendeMail.update({ where: { id }, data: { betreff: "x\r\nBcc: opfer@example.com" } });
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ status: 422 });
      await db.ausgehendeMail.update({ where: { id }, data: { betreff: "x", an: ["erik@eigen.test\r\nBcc: opfer@example.com"] } });
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ status: 422 });
      expect(smtp.zustand.mails).toEqual([]);
    });

    it("ohne Empfänger, ohne Schreiben, mit gelöschtem oder zu großem Anhang bleibt es beim Entwurf", async () => {
      await richteSmtpEin();
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      await setze(n.editor.sitzung, id, { an: "" });
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ message: "Bitte mindestens einen Empfänger angeben." });
      await setze(n.editor.sitzung, id, {});
      const gross = await db.dokument.create({ data: { titel: "Groß", kategorie: "SONSTIGES", mietverhaeltnisId: b.eigen.mv1.id, dateiname: "g.pdf", mimeTyp: "application/pdf", groesse: 16 * 1024 * 1024, sha256: "a".repeat(64) } });
      expect(await fehlerVon(haengeMailDokumentAn(n.editor.sitzung, id, await version(id), gross.id))).toMatchObject({ message: expect.stringContaining("15 MB") });
      await entferneMailAnhang(n.editor.sitzung, id, await version(id), (await stand(id)).anhaenge[0].id);
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ message: expect.stringContaining("hängt nicht mehr an") });
      await db.ausgehenderAnhang.create({ data: { mailId: id, name: "weg.pdf", mimeTyp: "application/pdf", groesse: 1, reihenfolge: 0 } });
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ message: expect.stringContaining("„weg.pdf“ ist nicht mehr vorhanden") });
      expect([(await stand(id)).status, smtp.zustand.verbindungen]).toEqual(["ENTWURF", 0]);
    });
  });

  describe("Höchstens einmal", () => {
    it("Doppelklick: von fünf gleichzeitigen Aufrufen sendet genau einer", async () => {
      await richteSmtpEin();
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      const v = await version(id);
      const r = await Promise.all(Array.from({ length: 5 }, () => sendeMail(n.editor.sitzung, id, v).then(() => "gesendet", () => "abgelehnt")));
      expect(r.sort()).toEqual(["abgelehnt", "abgelehnt", "abgelehnt", "abgelehnt", "gesendet"]);
      expect(smtp.zustand.mails).toHaveLength(1);
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ status: 422 });
      expect(await fehlerVon(setze(n.editor.sitzung, id, {}))).toMatchObject({ status: 422 });
    });

    it("gesendet wird nur, was in der Vorschau stand (Version)", async () => {
      await richteSmtpEin();
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      const gesehen = await version(id);
      await setze(n.admin.sitzung, id, { text: "inzwischen geändert" });
      expect(await fehlerVon(sendeMail(n.editor.sitzung, id, gesehen))).toMatchObject({ status: 409 });
      expect(await fehlerVon(sendeMail(n.editor.sitzung, id, await version(id), "frueher@example.com"))).toMatchObject({ status: 422, message: expect.stringContaining("Absender hat sich") });
      expect(smtp.zustand.verbindungen).toBe(0);
    });

    it("unklarer Ausgang: kein zweiter Versuch; ein Mensch klärt oder öffnet ausdrücklich einen neuen Entwurf", async () => {
      await richteSmtpEin();
      SMTP_ZEIT.antwort = 400;
      smtp.zustand.modus = "schweigen-nach-data";
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      expect(await sende(n.editor.sitzung, id)).toMatchObject({ ausgang: "unklar" });
      expect(await stand(id)).toMatchObject({ status: "UNKLAR", gesendetAm: null, fehler: expect.stringContaining("nicht bestätigt") });
      expect(smtp.zustand.mails).toHaveLength(1);
      smtp.zustand.modus = "ok";
      const kopie = await kopiereMailAlsEntwurf(n.editor.sitzung, id);
      expect(await stand(kopie.id)).toMatchObject({ status: "ENTWURF", an: ["erik@eigen.test"], anhaenge: [{ dokumentId: brief }] });
      await klaereMail(n.editor.sitzung, id, await version(id), true);
      expect((await stand(id)).status).toBe("GESENDET");
      expect(await fehlerVon(klaereMail(n.editor.sitzung, id, await version(id), false))).toMatchObject({ status: 422 });
      expect(await fehlerVon(kopiereMailAlsEntwurf(n.editor.sitzung, id))).toMatchObject({ status: 422 });
    });

    it("nach einem Absturz mitten im Senden steht „unklar“ da", async () => {
      await richteSmtpEin();
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      await db.ausgehendeMail.update({ where: { id }, data: { status: "WIRD_GESENDET", versuchAm: new Date() } });
      expect((await holeMail(n.editor.sitzung, id)).zustand).toBe("WIRD_GESENDET");
      expect(await fehlerVon(loescheMail(n.admin.sitzung, id))).toMatchObject({ status: 422 });
      await db.ausgehendeMail.update({ where: { id }, data: { versuchAm: new Date(Date.now() - 6 * 60_000) } });
      expect((await holeMail(n.editor.sitzung, id)).zustand).toBe("UNKLAR");
      await klaereMail(n.editor.sitzung, id, await version(id), false);
      expect((await stand(id)).status).toBe("FEHLGESCHLAGEN");
    });

    it("Grenze je Person und Stunde; der Entwurf bleibt, andere senden weiter", async () => {
      await richteSmtpEin();
      await db.auditLog.createMany({ data: Array.from({ length: MAX_JE_STUNDE }, () => ({ nutzerId: n.editor.id, kanal: "WEB" as const, aktion: "senden", objektArt: "AusgehendeMail", objektId: "x" })) });
      const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ status: 429 });
      expect((await stand(id)).status).toBe("ENTWURF");
      expect(await sende(n.admin.sitzung, id)).toMatchObject({ ausgang: "gesendet" });
    });
  });

  describe("Auftrag an den Handwerker", () => {
    it("Beschreibung, Anschrift, Wunschtermin und gewählte Fotos; ohne Haken kein Wort über den Mieter; der Schaden bleibt unverändert", async () => {
      await richteSmtpEin();
      const vorher = await db.schaden.findUniqueOrThrow({ where: { id: schaden } });
      const { id } = await entwirfAuftragMail(n.editor.sitzung, schaden, { beschreibung: "Bitte Dichtung tauschen.", wunschtermin: "11.01.2027", fotoIds: [foto] });
      const e = await holeMail(n.editor.sitzung, id);
      expect(e).toMatchObject({ an: ["rohr@example.com"], betreff: "Auftrag zur Reparatur – Eigenhof · E-1" });
      expect(e.text).toMatch(/Bitte Dichtung tauschen[\s\S]*Ein Foto hängt an/);
      expect(e.text).toContain("Weg 1, 12345 Berlin");
      expect(e.text).not.toMatch(/Erik|erik|Telefon/);
      expect(await sende(n.editor.sitzung, id)).toMatchObject({ ausgang: "gesendet" });
      expect(leseMime(smtp.zustand.mails[0].roh).anhaenge).toMatchObject([{ name: "Foto_1.jpg", mimeTyp: "image/jpeg" }]);
      expect(await db.schaden.findUniqueOrThrow({ where: { id: schaden } })).toEqual(vorher);
      const mit = await entwirfAuftragMail(n.editor.sitzung, schaden, { beschreibung: "x", mieterNennen: true });
      expect((await stand(mit.id)).text).toContain("Vor Ort: Erik Eigenmieter");
      expect(await fehlerVon(entwirfAuftragMail(n.editor.sitzung, schaden, { beschreibung: "x", fotoIds: [b.fremd.schadenFoto.id] }))).toMatchObject({ status: 400 });
      expect(await fehlerVon(haengeMailDokumentAn(n.editor.sitzung, mit.id, await version(mit.id), brief))).toMatchObject({ status: 422 });
    });

    it("mit dem Schaden verschwinden Entwürfe, Gesendetes bleibt für uneingeschränkte Personen", async () => {
      await richteSmtpEin();
      const { id } = await entwirfAuftragMail(n.editor.sitzung, schaden, { beschreibung: "x" });
      await sende(n.editor.sitzung, id);
      const entwurf = await entwirfAuftragMail(n.editor.sitzung, schaden, { beschreibung: "y" });
      await loescheSchaden(n.admin.sitzung, schaden);
      expect(await db.ausgehendeMail.count({ where: { id: entwurf.id } })).toBe(0);
      expect((await holeMail(n.editor.sitzung, id)).bezug).toBeNull();
      expect(await fehlerVon(holeMail(ernaAkteur(b.ernaId), id))).toMatchObject({ status: 404 });
    });
  });

  describe("Antwort und Gmail", () => {
    it("SMTP: Re:, In-Reply-To und References; Dokument als Anhang", async () => {
      await richteSmtpEin();
      const { id } = await entwirfAntwortMail(n.editor.sitzung, email);
      expect(await holeZitatQuelle(n.editor.sitzung, id)).toMatchObject({ von: "Erik Eigenmieter", text: expect.stringContaining("Heizung") });
      expect((await stand(id)).text).not.toContain("Heizung ist kalt");
      await haengeMailDokumentAn(n.editor.sitzung, id, await version(id), brief);
      await sende(n.editor.sitzung, id);
      const m = leseMime(smtp.zustand.mails[0].roh);
      expect([m.kopf("to"), m.kopf("subject"), m.kopf("in-reply-to"), m.kopf("references")]).toEqual(["erik@eigen.test", "Re: Heizung kalt", "<frage@eigen.test>", "<erste@eigen.test> <frage@eigen.test>"]);
      expect(m.anhaenge).toHaveLength(1);
      expect((await listeMails(n.viewer.sitzung, { emailId: email })).eintraege).toMatchObject([{ id, zustand: "GESENDET", bezug: { href: `/postfach/${email}` } }]);
    });

    it("nur lesend verbunden: Senden geht nicht, der Lesezugriff bleibt; „Senden erlauben“ fragt beide Rechte mit fester Adresse an", async () => {
      const v = await alleinVerbunden();
      expect(v.scopes).toEqual([GMAIL_SCOPE]);
      expect(await fehlerVon(setzeMailEinstellung(n.admin.sitzung, 1, { weg: "GMAIL", gmailVerbindungId: v.id }))).toMatchObject({ feldFehler: { gmailVerbindungId: expect.any(String) } });
      // abgewähltes Häkchen: Verbindung lebt weiter, Senden bleibt gesperrt
      const ohne = await erlaubeSenden(n.admin.sitzung, []);
      expect(ohne.url.searchParams.get("scope")).toBe(`${GMAIL_SCOPE} ${GMAIL_SENDE_SCOPE}`);
      expect(ohne.url.searchParams.get("login_hint")).toBe("ich@gmail.test");
      expect(await ohne.ergebnis).toEqual({ adresse: "ich@gmail.test", sendenErlaubt: false });
      expect((await holeMailEinstellung(n.admin.sitzung)).postfaecher).toMatchObject([{ sendenErlaubt: false, neuVerbindenNoetig: false }]);
      expect(await fehlerVon(beginneGmailVerbindung(n.editor.sitzung, APP, true))).toBeInstanceOf(VerbotenFehler);
    });

    it("gewöhnliches Verbinden fragt nie nach dem Senden; „Neu verbinden“ nur, wenn es schon erlaubt war", async () => {
      const scope = async () => new URL((await beginneGmailVerbindung(n.admin.sitzung, APP, false)).url).searchParams.get("scope");
      expect(await scope()).toBe(GMAIL_SCOPE);
      await alleinVerbunden();
      expect(await scope()).toBe(GMAIL_SCOPE);
      await (await erlaubeSenden(n.admin.sitzung, [GMAIL_SENDE_SCOPE])).ergebnis;
      expect(await scope()).toContain(GMAIL_SENDE_SCOPE);
    });

    it("anderes Konto bei „Senden erlauben“: abgelehnt, nichts gespeichert, Token widerrufen", async () => {
      const v = await alleinVerbunden();
      google.s.zustand.adresse = "anderes@gmail.test";
      expect(await fehlerVon((await erlaubeSenden(n.admin.sitzung, [GMAIL_SENDE_SCOPE])).ergebnis)).toMatchObject({ grund: "anderes-konto" });
      expect(await db.gmailVerbindung.findUniqueOrThrow({ where: { id: v.id } })).toMatchObject({ adresse: "ich@gmail.test", scopes: [GMAIL_SCOPE], refreshTokenVerschluesselt: v.refreshTokenVerschluesselt });
      expect(google.s.zustand.widerrufen).toHaveLength(1);
    });

    it("sendet aus dem verbundenen Postfach, im Gesprächsfaden nur bei gleichem Betreff und eigenem Postfach", async () => {
      const v = await alleinVerbunden();
      await (await erlaubeSenden(n.admin.sitzung, [GMAIL_SENDE_SCOPE])).ergebnis;
      await setzeMailEinstellung(n.admin.sitzung, 1, { weg: "GMAIL", gmailVerbindungId: v.id, absenderName: "Verwaltung" });
      const { id } = await entwirfAntwortMail(n.editor.sitzung, email);
      expect(await sende(n.editor.sitzung, id)).toMatchObject({ ausgang: "gesendet" });
      const anderer = await entwirfAntwortMail(n.editor.sitzung, email);
      await setze(n.editor.sitzung, anderer.id, { betreff: "Neues Thema" });
      await sende(n.editor.sitzung, anderer.id);
      await db.email.update({ where: { id: email }, data: { abgerufenVonId: "jemand-anderes" } });
      await sende(n.editor.sitzung, (await entwirfAntwortMail(n.editor.sitzung, email)).id);
      expect(google.s.zustand.gesendet.map((g) => g.threadId)).toEqual(["t-eigen", null, null]);
      const m = leseMime(Buffer.from(google.s.zustand.gesendet[0].raw, "latin1"));
      expect([m.kopf("from"), m.kopf("in-reply-to")]).toEqual(["Verwaltung <ich@gmail.test>", "<frage@eigen.test>"]);
      expect(await stand(id)).toMatchObject({ weg: "GMAIL", gmailId: "gesendet-1", absender: "ich@gmail.test" });
      expect(smtp.zustand.verbindungen).toBe(0);
    });

    it("Google nimmt das Recht zurück oder antwortet nicht: vorher bleibt der Entwurf, danach „unklar“", async () => {
      const v = await alleinVerbunden();
      await (await erlaubeSenden(n.admin.sitzung, [GMAIL_SENDE_SCOPE])).ergebnis;
      await setzeMailEinstellung(n.admin.sitzung, 1, { weg: "GMAIL", gmailVerbindungId: v.id });
      const { id } = await entwirfAntwortMail(n.editor.sitzung, email);
      const scopes = google.s.zustand.scopes;
      const vorher = new Map(scopes);
      for (const k of scopes.keys()) scopes.set(k, [GMAIL_SCOPE]);
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ status: 422, message: expect.stringContaining("Senden erlauben") });
      expect((await stand(id)).status).toBe("ENTWURF");
      for (const [k, w] of vorher) scopes.set(k, w);
      google.s.zustand.sendeModus = "abbruch";
      expect(await sende(n.editor.sitzung, id)).toMatchObject({ ausgang: "unklar" });
      expect(google.s.zustand.gesendet).toHaveLength(1);
      // Getrennt: kein Weg mehr, und nichts springt still auf einen anderen um.
      await trenneGmailVerbindung(n.admin.sitzung, v.id);
      expect((await holeMailBereit(n.editor.sitzung)).stand).toMatchObject({ bereit: false });
      expect(await fehlerVon(entwirfAntwortMail(n.editor.sitzung, email))).toMatchObject({ status: 422 });
    });
  });

  it("löschen: Entwürfe ab Bearbeiter, Gesendetes nur Administratoren", async () => {
    await richteSmtpEin();
    const { id } = await entwirfSchreibenMail(n.editor.sitzung, brief);
    await sende(n.editor.sitzung, id);
    const entwurf = await entwirfSchreibenMail(n.editor.sitzung, brief);
    await loescheMail(n.editor.sitzung, entwurf.id);
    expect(await fehlerVon(loescheMail(n.editor.sitzung, id))).toBeInstanceOf(VerbotenFehler);
    await loescheMail(n.admin.sitzung, id);
    expect((await versandVermerke(n.admin.sitzung, [brief])).size).toBe(0);
  });
});
