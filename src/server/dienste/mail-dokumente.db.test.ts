// Datenbank-Test (Paket „pdfversand“): Mietangebot und Vertragsentwurf an Interessenten, Nebenkostenabrechnung an die Mieter, beliebige Dokumente –
// Entwurf, Vorschlag der Adressen, Versand gegen einen SMTP-Server auf 127.0.0.1, Vermerke, Rechte. Alle Adressen sind erfunden.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { leseMime } from "@/server/mail/test-mime";
import { erzeugeZertifikat, starteTestSmtp } from "@/server/mail/test-smtp";
import { leereInteressent } from "@/server/interessenten/speichern";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeDateiAb } from "@/server/speicher";
import { loescheInteressent } from "./interessenten-loeschen";
import { aendereMailEntwurf, entwirfSchreibenMail, haengeMailDokumentAn, kopiereMailAlsEntwurf } from "./mail-entwuerfe";
import { entwirfDokumentMail, entwirfInteressentMail } from "./mail-entwuerfe-dokumente";
import { holeDokumentMailBereit, holeMail, listeMails, MELDUNG_OHNE_ORT, schreibenVermerke, versandVermerke } from "./mail-listen";
import { sendeMail } from "./mail-versand";
import { bauePruefbestand, ernaAkteur, type Pruefbestand } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { legeVersandwegAn } from "./versandwege";

const PDF = Buffer.from("%PDF-1.4 Testdatei ü");
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e);

describe.skipIf(!hatTestDatenbank)("Dokumente per E-Mail (Datenbank)", { timeout: 30_000 }, () => {
  const n = mitNutzern();
  const zertifikat = erzeugeZertifikat();
  let smtp: Awaited<ReturnType<typeof starteTestSmtp>>;
  let ablage = "";
  let b: Pruefbestand;
  let hash = "";
  let interessent = "";
  let angebot = "";

  const version = async (id: string) => (await db.ausgehendeMail.findUniqueOrThrow({ where: { id } })).version;
  const sende = async (a: Akteur, id: string) => sendeMail(a, id, await version(id));
  const an = async (a: Akteur, id: string, adresse: string) => {
    const m = await db.ausgehendeMail.findUniqueOrThrow({ where: { id } });
    return aendereMailEntwurf(a, id, m.version, { an: adresse, betreff: m.betreff, text: m.text });
  };
  const key = (): Akteur => ({ ...n.admin.sitzung, art: "key", scope: "WRITE", keyPraefix: "x" }) as Akteur;
  const neuesDokument = (daten: { wohnungId?: string; wohnobjektId?: string; mietverhaeltnisId?: string; abrechnungId?: string; geschuetzt?: boolean; titel?: string }) =>
    db.dokument.create({ data: { titel: "Hausordnung", kategorie: "SONSTIGES", dateiname: "datei.pdf", mimeTyp: "application/pdf", groesse: PDF.length, sha256: hash, ...daten } });

  beforeAll(async () => {
    setDefaultCACertificates([...getCACertificates("default"), zertifikat.cert]);
    ablage = await mkdtemp(join(tmpdir(), "immo-maildok-"));
    process.env.DATA_DIR = ablage;
    process.env.AUTH_SECRET ||= "test-auth-secret-mit-genug-zeichen-1234";
  });
  afterAll(() => rm(ablage, { recursive: true, force: true }));
  beforeEach(async () => {
    smtp = await starteTestSmtp({ zertifikat, sicherheit: "TLS", benutzer: "app", passwort: "geheim-4711" });
    b = await bauePruefbestand(n.admin.sitzung);
    hash = await legeDateiAb(PDF);
    await legeVersandwegAn(n.admin.sitzung, b.eigen.E.id, { art: "SMTP", bezeichnung: "SMTP Verwaltung", smtpHost: "localhost", smtpPort: String(smtp.port), smtpSicherheit: "TLS", smtpBenutzer: "app", smtpPasswort: "geheim-4711", smtpAdresse: "verwaltung@example.com", absenderName: "Verwaltung" });
    const personen = [
      { reihenfolge: 0, vorname: "Nora", name: "Neumieter", anrede: "FRAU" as const, email: "nora@example.com" },
      { reihenfolge: 1, vorname: "Nils", name: "Neumieter", anrede: "HERR" as const, email: "nils@example.com" },
    ];
    interessent = (await db.interessent.create({ data: { wohnungId: b.eigen.w1.id, stand: "WILL_ANMIETEN", standSeit: new Date("2026-12-01"), personen: { create: personen } } })).id;
    angebot = (await db.interessentSchreiben.create({ data: { interessentId: interessent, art: "MIETANGEBOT", dateiname: "Mietangebot E-1.pdf", groesse: PDF.length, sha256: hash } })).id;
  });
  afterEach(() => smtp.schliessen());

  describe("Interessenten", () => {
    it("Mietangebot: Adressen, Anrede und PDF vorbelegt; nach dem Senden Vermerk am Schreiben, AuditLog ohne Namen und Adressen", async () => {
      const { id } = await entwirfInteressentMail(n.editor.sitzung, interessent, angebot);
      expect((await entwirfInteressentMail(n.editor.sitzung, interessent, angebot)).id).toBe(id);
      const e = await holeMail(n.editor.sitzung, id);
      expect(e).toMatchObject({ art: "INTERESSENT", an: ["nora@example.com", "nils@example.com"], betreff: "Mietangebot – E-1", bezug: { href: `/interessenten/${interessent}` }, bekannt: [{ name: "Nora Neumieter (Interessent)" }, { name: "Nils Neumieter (Interessent)" }], gewaehlt: { bezeichnung: "SMTP Verwaltung" } });
      expect(e.text).toContain("Sehr geehrte Frau Neumieter, sehr geehrter Herr Neumieter,");
      expect(smtp.zustand.verbindungen).toBe(0);
      expect(await sende(n.editor.sitzung, id)).toMatchObject({ ausgang: "gesendet" });
      expect(smtp.zustand.mails[0].an).toEqual(["nora@example.com", "nils@example.com"]);
      expect(leseMime(smtp.zustand.mails[0].roh).anhaenge).toEqual([{ name: "Mietangebot E-1.pdf", mimeTyp: "application/pdf", inhalt: PDF }]);
      expect((await schreibenVermerke(n.editor.sitzung, [angebot])).get(angebot)).toMatchObject([{ mailId: id, zustand: "GESENDET", an: ["nora@example.com", "nils@example.com"] }]);
      const log = await db.auditLog.findMany({ where: { objektArt: "AusgehendeMail", objektId: id }, orderBy: { zeitpunkt: "asc" } });
      expect(log.map((x) => x.aktion)).toEqual(["anlegen", "senden", "gesendet"]);
      expect(JSON.stringify(log)).not.toMatch(/nora|nils|neumieter/i);
      expect((await holeMail(n.editor.sitzung, (await entwirfInteressentMail(n.editor.sitzung, interessent, angebot)).id)).frueher).toHaveLength(1);
    });

    it("Vertragsentwurf heißt „Entwurf des Mietvertrags (nicht unterschrieben)“", async () => {
      const s = await db.interessentSchreiben.create({ data: { interessentId: interessent, art: "VERTRAGSENTWURF", dateiname: "v.pdf", groesse: PDF.length, sha256: hash } });
      expect(await db.ausgehendeMail.findUniqueOrThrow({ where: { id: (await entwirfInteressentMail(n.editor.sitzung, interessent, s.id)).id } })).toMatchObject({ betreff: "Entwurf des Mietvertrags – E-1", text: expect.stringContaining("(nicht unterschrieben)") });
    });

    it("nur ab „will anmieten“, nur das eigene Schreiben, nur Menschen ab Bearbeiter; Betrachter sehen die E-Mail nicht", async () => {
      expect(await fehlerVon(entwirfInteressentMail(n.editor.sitzung, b.fremd.interessent.id, angebot))).toMatchObject({ status: 404 });
      for (const a of [n.viewer.sitzung, key()]) expect(await fehlerVon(entwirfInteressentMail(a, interessent, angebot))).toBeInstanceOf(VerbotenFehler);
      const { id } = await entwirfInteressentMail(ernaAkteur(b.ernaId), interessent, angebot);
      expect(await fehlerVon(sende(key(), id))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(holeMail(n.viewer.sitzung, id))).toMatchObject({ status: 404 });
      await sende(ernaAkteur(b.ernaId), id);
      expect((await listeMails(n.viewer.sitzung)).eintraege.map((m) => m.id)).not.toContain(id);
      expect((await listeMails(n.editor.sitzung)).eintraege.map((m) => m.id)).toContain(id);
      expect((await schreibenVermerke(n.viewer.sitzung, [angebot])).size).toBe(0);
      await db.interessent.update({ where: { id: interessent }, data: { stand: "ABGESAGT" } });
      expect(await fehlerVon(entwirfInteressentMail(n.editor.sitzung, interessent, angebot))).toMatchObject({ status: 422 });
    });

    it("Schreiben einer Abrechnung ohne Kosten geht nur mit ausdrücklicher Bestätigung hinaus (Paket „wegweiser“)", async () => {
      const a = await db.abrechnung.create({ data: { art: "NEBENKOSTEN", jahr: 2023, zeitraumVon: new Date("2023-01-01"), zeitraumBis: new Date("2023-12-31"), wohnungId: b.eigen.w1.id, mietverhaeltnisId: b.eigen.mv1.id, umlagefaehigCent: 0, vorauszahlungenCent: 120_000, ergebnisCent: -120_000 } });
      const d = await neuesDokument({ abrechnungId: a.id, titel: "Betriebskostenabrechnung 2023" });
      await db.dokument.update({ where: { id: d.id }, data: { abrechnungsRolle: "ANSCHREIBEN" } });
      const { id } = await entwirfDokumentMail(n.admin.sitzung, d.id);
      await an(n.admin.sitzung, id, "mieter@example.com");
      expect(await holeMail(n.admin.sitzung, id)).toMatchObject({ ohneKosten: [{ id: a.id, ergebnisCent: -120_000 }] });
      expect(await fehlerVon(sende(n.admin.sitzung, id))).toMatchObject({ status: 400, feldFehler: { ohneKosten: expect.stringContaining("ausdrücklich bestätigen") } });
      expect(smtp.zustand.verbindungen).toBe(0);
      const { gewaehlt } = await holeMail(n.admin.sitzung, id);
      const gezeigt = { versandwegId: gewaehlt!.id, absender: gewaehlt!.adresse, ohneKosten: true, ohneKostenStand: `${a.id}:-120000` };
      expect(await sendeMail(n.admin.sitzung, id, await version(id), gezeigt)).toMatchObject({ ausgang: "gesendet" });
    });

    it("ein Anhang aus dem Schreiben eines anderen Interessenten geht nicht hinaus", async () => {
      const { id } = await entwirfInteressentMail(n.admin.sitzung, interessent, angebot);
      await db.ausgehenderAnhang.updateMany({ where: { mailId: id }, data: { interessentSchreibenId: b.fremd.interessentSchreiben.id } });
      expect(await fehlerVon(sende(n.admin.sitzung, id))).toMatchObject({ message: expect.stringContaining("nicht mehr vorhanden") });
      expect(smtp.zustand.verbindungen).toBe(0);
    });

    it("mit dem Interessenten bzw. seinen Kontaktdaten verschwinden die E-Mails, aber nicht mitten im Senden", async () => {
      const { id } = await entwirfInteressentMail(n.admin.sitzung, interessent, angebot);
      await sende(n.admin.sitzung, id);
      const zweite = await entwirfInteressentMail(n.admin.sitzung, interessent, angebot);
      await db.ausgehendeMail.update({ where: { id: zweite.id }, data: { status: "WIRD_GESENDET", versuchAm: new Date() } });
      expect(await fehlerVon(loescheInteressent(n.admin.sitzung, interessent))).toMatchObject({ status: 422 });
      await db.ausgehendeMail.update({ where: { id: zweite.id }, data: { versuchAm: new Date(Date.now() - 3_600_000) } });
      await loescheInteressent(n.admin.sitzung, interessent);
      expect(await db.ausgehendeMail.count({ where: { id: { in: [id, zweite.id] } } })).toBe(0);

      expect(await db.ausgehendeMail.count({ where: { interessentId: b.fremd.interessent.id } })).toBe(1);
      await db.$transaction((tx) => leereInteressent(tx, b.fremd.interessent.id, false));
      expect(await db.ausgehendeMail.count({ where: { interessentId: b.fremd.interessent.id } })).toBe(0);
    });
  });

  it("Nebenkostenabrechnung: alle Mieter mit Adresse vorbelegt; der Versand ändert weder Status noch Versandtag noch Fälligkeit", async () => {
    const mv = b.eigen.mv1.id;
    await db.mieter.createMany({ data: [{ mietverhaeltnisId: mv, name: "Zoe Zweit", email: "zoe@example.com" }, { mietverhaeltnisId: mv, name: "Ohne Adresse" }] });
    const a = await db.abrechnung.create({ data: { art: "NEBENKOSTEN", jahr: 2031, zeitraumVon: new Date("2031-01-01"), zeitraumBis: new Date("2031-12-31"), wohnungId: b.eigen.w1.id, mietverhaeltnisId: mv } });
    const d = await db.dokument.create({ data: { titel: "Betriebskostenabrechnung 2031", kategorie: "ABRECHNUNG", abrechnungId: a.id, abrechnungsRolle: "ANSCHREIBEN", dateiname: "bk.pdf", mimeTyp: "application/pdf", groesse: PDF.length, sha256: hash } });
    await db.auditLog.create({ data: { nutzerId: n.admin.id, kanal: "WEB", aktion: "exportieren", objektArt: "Abrechnung", objektId: a.id, details: { dokumentId: d.id } } });
    const { id } = await entwirfSchreibenMail(n.editor.sitzung, d.id);
    // Aus Dokumentenliste und Dateiansicht öffnet sich derselbe Entwurf.
    expect((await entwirfDokumentMail(n.editor.sitzung, d.id)).id).toBe(id);
    expect(await holeMail(n.editor.sitzung, id)).toMatchObject({ art: "SCHREIBEN", an: ["erik@eigen.test", "zoe@example.com"], betreff: "Nebenkostenabrechnung – E-1", abrechnung: { id: a.id, status: "ENTWURF" } });
    await sende(n.editor.sitzung, id);
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id: a.id } })).toEqual(a);
    expect((await versandVermerke(n.viewer.sitzung, [d.id])).get(d.id)).toHaveLength(1);
  });

  describe("Beliebiges Dokument", () => {
    it("Empfänger leer mit Vorschlägen des Orts; mehrere Dokumente; Vermerk an jedem", async () => {
      await db.kontakt.create({ data: { rolle: "HANDWERKER", name: "Rolf Rohr", email: "rohr@example.com", objekte: { create: { wohnobjektId: b.eigen.o1.id } } } });
      await db.kontakt.create({ data: { rolle: "HANDWERKER", name: "Fremd", email: "fremd@example.com", objekte: { create: { wohnobjektId: b.fremd.o2.id } } } });
      const [eins, zwei] = [await neuesDokument({ wohnungId: b.eigen.w1.id, titel: "Energie\r\nausweis" }), await neuesDokument({ wohnobjektId: b.eigen.o1.id })];
      const { id } = await entwirfDokumentMail(n.editor.sitzung, eins.id);
      const e = await holeMail(n.editor.sitzung, id);
      expect(e).toMatchObject({ art: "DOKUMENT", an: [], betreff: "Energieausweis", wohnungId: b.eigen.w1.id });
      const adressen = e.bekannt.map((x) => x.adresse);
      expect(adressen).toEqual(expect.arrayContaining(["erik@eigen.test", "rohr@example.com"]));
      expect(adressen).not.toContain("fremd@example.com");
      expect(await fehlerVon(sende(n.editor.sitzung, id))).toMatchObject({ message: "Bitte mindestens einen Empfänger angeben." });
      await haengeMailDokumentAn(n.editor.sitzung, id, await version(id), zwei.id);
      await an(n.editor.sitzung, id, "bank@example.org");
      expect(await sende(n.editor.sitzung, id)).toMatchObject({ ausgang: "gesendet" });
      expect(smtp.zustand.mails[0].an).toEqual(["bank@example.org"]);
      expect(leseMime(smtp.zustand.mails[0].roh).anhaenge).toHaveLength(2);
      const vermerke = await versandVermerke(n.viewer.sitzung, [eins.id, zwei.id]);
      expect([vermerke.get(eins.id)?.length, vermerke.get(zwei.id)?.length]).toEqual([1, 1]);
      expect((await listeMails(n.viewer.sitzung)).eintraege.find((m) => m.id === id)?.bezug?.href).toBe(`/wohnungen/${b.eigen.w1.id}?reiter=dokumente`);
    });

    it("geschützt, ohne Ort, ohne Recht: kein Knopf bzw. Grund, und der Dienst lehnt ab", async () => {
      const geschuetzt = await neuesDokument({ mietverhaeltnisId: b.eigen.mv1.id, geschuetzt: true });
      expect(await holeDokumentMailBereit(n.admin.sitzung, geschuetzt.id)).toBeNull();
      expect(await fehlerVon(entwirfDokumentMail(n.admin.sitzung, geschuetzt.id))).toBeInstanceOf(VerbotenFehler);
      const ohne = await neuesDokument({});
      expect(await holeDokumentMailBereit(n.admin.sitzung, ohne.id)).toMatchObject({ grund: MELDUNG_OHNE_ORT });
      expect(await fehlerVon(entwirfDokumentMail(n.admin.sitzung, ohne.id))).toMatchObject({ status: 422 });
      const d = await neuesDokument({ wohnungId: b.eigen.w1.id });
      expect(await holeDokumentMailBereit(n.viewer.sitzung, d.id)).toBeNull();
      expect(await holeDokumentMailBereit(n.editor.sitzung, d.id)).toMatchObject({ schreibbar: true, grund: null });
      for (const a of [n.viewer.sitzung, key()]) expect(await fehlerVon(entwirfDokumentMail(a, d.id))).toBeInstanceOf(VerbotenFehler);
      const { id } = await entwirfDokumentMail(ernaAkteur(b.ernaId), d.id);
      expect(await fehlerVon(haengeMailDokumentAn(ernaAkteur(b.ernaId), id, await version(id), b.fremd.dokW2.id))).toMatchObject({ status: 404 });
      await an(ernaAkteur(b.ernaId), id, "bank@example.org");
      expect(await fehlerVon(sende(key(), id))).toBeInstanceOf(VerbotenFehler);
      // nachträglich geschützt: auch der fertige Entwurf geht nicht hinaus
      await db.dokument.update({ where: { id: d.id }, data: { geschuetzt: true, mietverhaeltnisId: b.eigen.mv1.id, wohnungId: null } });
      expect(await fehlerVon(sende(ernaAkteur(b.ernaId), id))).toBeInstanceOf(VerbotenFehler);
      expect(smtp.zustand.verbindungen).toBe(0);
    });

    it("neuer Entwurf nach einem Fehlschlag behält Bezug und Anhang", async () => {
      const d = await neuesDokument({ wohnobjektId: b.eigen.o1.id });
      const { id } = await entwirfDokumentMail(n.editor.sitzung, d.id);
      await db.ausgehendeMail.update({ where: { id }, data: { status: "FEHLGESCHLAGEN", versuchAm: new Date() } });
      const { id: neu } = await kopiereMailAlsEntwurf(n.editor.sitzung, id);
      expect(await db.ausgehendeMail.findUniqueOrThrow({ where: { id: neu }, include: { anhaenge: true } })).toMatchObject({ art: "DOKUMENT", wohnobjektId: b.eigen.o1.id, anhaenge: [{ dokumentId: d.id }] });
    });
  });
});
