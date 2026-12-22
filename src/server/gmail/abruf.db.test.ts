// Datenbank-Tests: Gmail-Abruf gegen einen Schein-Server für Token- und Gmail-Schnittstelle (DATABASE_URL_TEST).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { aendereRegel, legeRegelAn } from "@/server/dienste/email-regeln";
import { holeEmail, ordneEmailZu } from "@/server/dienste/emails";
import { gmailZustand, stosseGmailAbrufAn } from "@/server/dienste/gmail-verbindung";
import { legeHausverwaltungAn } from "@/server/dienste/hausverwaltungen";
import { legeKontaktAn } from "@/server/dienste/kontakte";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { testPdf } from "@/server/dienste/test-pdf";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { JOB_GMAIL_ABRUF, planeGmailAbrufe } from "@/server/jobs/arten/gmail";
import { EndgueltigerFehler, ZurueckstellenFehler } from "@/server/jobs/registry";
import { fuehreAbrufAus, RATENBEGRENZUNG_TEXT } from "./abruf";
import { musterPng } from "./muster-bilder";
import type { ScheinNachricht } from "./test-google";
import { mitScheinGoogle, verbinde } from "./test-verbinden";
import { UMLENKUNG_API } from "./ziele";

const TAG = 24 * 60 * 60 * 1000;
const vorTagen = (n: number) => new Date(Date.now() - n * TAG);
const pdf = testPdf("Hausgeldabrechnung 2025");

async function bestand() {
  const hv = await legeHausverwaltungAn(editor, { name: "HV Eins", email: "info@hv-eins.de" });
  const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin", hausverwaltungId: hv.id });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, {
    beginn: "2024-01-01",
    kaltmiete: "800",
    mieter: [{ name: "Erika Mieterin", email: "Erika@Mieterin.de" }],
  });
  return { hv, objekt, wohnung, mv };
}

function nachricht(id: string, von: string, extra: Partial<ScheinNachricht> = {}): ScheinNachricht {
  return { id, von, an: "Ich <ich@gmail.test>", betreff: `Betreff ${id}`, datum: vorTagen(3), text: `Text ${id}`, ...extra };
}

async function alleJobs(): Promise<string[]> {
  const r: string[] = [];
  for (let i = 0; i < 20; i++) {
    const x = await bearbeiteNaechstenJob();
    if (x === "leer") break;
    r.push(x);
  }
  return r;
}

describe.skipIf(!hatTestDatenbank)("Gmail-Abruf (Datenbank, Schein-Server)", () => {
  mitLeererDatenbank();
  const g = mitScheinGoogle();
  let ablage = "";

  beforeAll(async () => {
    registriereAlleJobArten();
    ablage = await mkdtemp(join(tmpdir(), "immo-gmail-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("erster Abruf: nur Mails hinterlegter Adressen, Zuordnung, Anhang wird Dokument, Zeitraum 12 Monate", async () => {
    const b = await bestand();
    const z = g.s.zustand;
    z.nachrichten.push(
      nachricht("hv1", '"HV Eins" <info@hv-eins.de>', {
        anhaenge: [
          { name: "Abrechnung.pdf", mime: "application/pdf", inhalt: pdf },
          { name: "logo.png", mime: "image/png", inhalt: musterPng(16, 16), cid: "logo" },
        ],
      }),
      nachricht("m1", "Erika <erika@mieterin.de>"),
      nachricht("fremd", "spam@fremd.de"),
      nachricht("alt", "info@hv-eins.de", { datum: vorTagen(500) }),
    );
    const { verbindung } = await verbinde(g.s, admin);
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ art: "fertig", ergebnis: { neu: 2, vollstaendig: true } });

    // Gesucht nur nach den hinterlegten Adressen, ab 12 Monaten; die fremde Mail wurde nie abgerufen.
    expect(z.suchen).toHaveLength(1);
    expect(z.suchen[0]).toContain('from:"info@hv-eins.de"');
    expect(z.suchen[0]).toContain('from:"erika@mieterin.de"');
    expect(z.suchen[0]).not.toContain("ich@gmail.test");
    const after = Number(/after:(\d+)/.exec(z.suchen[0])![1]) * 1000;
    expect(Math.abs(after - (Date.now() - 365 * TAG))).toBeLessThan(3 * TAG);
    expect(z.abgerufen.sort()).toEqual(["hv1", "m1"]);
    expect(await db.email.count()).toBe(2);

    const hvMail = await db.email.findUniqueOrThrow({ where: { gmailId: "hv1" }, include: { anhaenge: true } });
    expect(hvMail).toMatchObject({ hausverwaltungId: b.hv.id, wohnobjektId: b.objekt.id, vonAdresse: "info@hv-eins.de", zuordnungVonHand: false });
    expect(hvMail.anhaenge).toHaveLength(1);
    expect(hvMail.anhaenge[0]).toMatchObject({ kategorie: "KORRESPONDENZ", wohnobjektId: b.objekt.id, mimeTyp: "application/pdf", dateiname: "Abrechnung.pdf" });
    // Eingebettetes Bild: kein Dokument, aber ein Vermerk an der E-Mail (nichts verschwindet still).
    expect(hvMail.uebersprungeneAnhaenge).toEqual([{ name: "logo.png", grund: expect.stringContaining("Kleinstbild"), art: "eingebettet" }]);
    const mieterMail = await db.email.findUniqueOrThrow({ where: { gmailId: "m1" } });
    expect(mieterMail.mietverhaeltnisId).toBe(b.mv.id);

    // Text-Job für das PDF
    expect(await db.job.count({ where: { typ: "text-auslesen" } })).toBe(1);
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(v.letzterAbrufAm).not.toBeNull();
    expect(v.erledigteAdressen.sort()).toEqual(["erika@mieterin.de", "info@hv-eins.de"]);
    // AuditLog des Abrufs: Kanal SYSTEM, ohne Nutzer.
    expect(await db.auditLog.findFirstOrThrow({ where: { aktion: "abrufen" } })).toMatchObject({
      kanal: "SYSTEM",
      nutzerId: null,
      objektArt: "GmailVerbindung",
      objektId: verbindung.id,
    });
  });

  it("Outlook-artige Mails: Signaturbilder nicht abgelegt, Fotos bleiben, doppelte PDFs werden kein zweites Dokument", async () => {
    const b = await bestand();
    const z = g.s.zustand;
    const signatur = musterPng(180, 60, 15_000, 3);
    const foto = musterPng(1600, 1200, 300_000, 4);
    z.nachrichten.push(
      // Der Schein-Dienst liefert neueste zuerst: o1 wird zuerst gespeichert.
      nachricht("o1", "info@hv-eins.de", {
        datum: vorTagen(3),
        anhaenge: [
          { name: "image001.png", mime: "image/png", inhalt: signatur, outlookCid: "image001.png@01DB0001.00000000" },
          { name: "image002.png", mime: "image/png", inhalt: foto, outlookCid: "image002.png@01DB0001.00000000" },
          { name: "Abrechnung.pdf", mime: "application/pdf", inhalt: pdf },
          { name: "Abrechnung (Kopie).pdf", mime: "application/pdf", inhalt: pdf },
        ],
      }),
      // Antwort im selben Verlauf: zitiert Signatur und Foto erneut, hängt das PDF noch einmal an.
      nachricht("o2", "info@hv-eins.de", {
        datum: vorTagen(4),
        anhaenge: [
          { name: "image001.png", mime: "image/png", inhalt: signatur, outlookCid: "image001.png@01DB0002.00000000" },
          { name: "image002.png", mime: "image/png", inhalt: foto, outlookCid: "image002.png@01DB0002.00000000" },
          { name: "Abrechnung.pdf", mime: "application/pdf", inhalt: pdf },
        ],
      }),
      // Mieterin schickt dasselbe PDF: anderer Ort → eigenes Dokument mit Hinweis.
      nachricht("o3", "erika@mieterin.de", { datum: vorTagen(5), anhaenge: [{ name: "Abrechnung.pdf", mime: "application/pdf", inhalt: pdf }] }),
    );
    const { verbindung } = await verbinde(g.s, admin);
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ art: "fertig", ergebnis: { neu: 3, bilderUebersprungen: 2, anhaengeDoppelt: 3, anhaengeUebersprungen: 0 } });

    const o1 = await holeEmail(admin, (await db.email.findUniqueOrThrow({ where: { gmailId: "o1" } })).id);
    expect(o1.anhaenge.map((d) => d.dateiname).sort()).toEqual(["Abrechnung.pdf", "image002.png"]);
    const pdfDok = o1.anhaenge.find((d) => d.dateiname === "Abrechnung.pdf")!;
    const fotoDok = o1.anhaenge.find((d) => d.dateiname === "image002.png")!;
    expect(o1.uebersprungeneAnhaenge).toEqual([
      expect.objectContaining({ name: "image001.png", art: "eingebettet", grund: expect.stringContaining("180 × 60 px") }),
      expect.objectContaining({ name: "Abrechnung (Kopie).pdf", art: "vorhanden", dokumentId: pdfDok.id, dokument: { id: pdfDok.id, titel: "Abrechnung" } }),
    ]);

    const o2 = await holeEmail(admin, (await db.email.findUniqueOrThrow({ where: { gmailId: "o2" } })).id);
    expect(o2.anhaenge).toHaveLength(0);
    expect(o2.uebersprungeneAnhaenge.map((v) => [v.name, v.art, v.dokumentId])).toEqual([
      ["image001.png", "eingebettet", null],
      ["image002.png", "vorhanden", fotoDok.id],
      ["Abrechnung.pdf", "vorhanden", pdfDok.id],
    ]);

    const o3 = await holeEmail(admin, (await db.email.findUniqueOrThrow({ where: { gmailId: "o3" } })).id);
    expect(o3.anhaenge).toHaveLength(1);
    expect(o3.uebersprungeneAnhaenge).toEqual([expect.objectContaining({ art: "auch-anderswo", dokumentId: pdfDok.id })]);
    expect(await db.dokument.count({ where: { wohnobjektId: b.objekt.id } })).toBe(2);
    expect(await db.dokument.count({ where: { mietverhaeltnisId: b.mv.id } })).toBe(1);
  });

  it("Folgeabruf: ab dem letzten Lauf mit Überlappung, keine Dubletten", async () => {
    await bestand();
    // innerhalb der Überlappung: wird erneut gefunden, aber nicht noch einmal abgerufen
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de", { datum: vorTagen(1) }));
    const { verbindung } = await verbinde(g.s, admin);
    await fuehreAbrufAus(verbindung.id);
    g.s.zustand.suchen = [];
    g.s.zustand.abgerufen = [];
    g.s.zustand.nachrichten.push(nachricht("hv2", "info@hv-eins.de", { datum: new Date() }));
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ ergebnis: { neu: 1, vorhanden: 1 } });
    expect(g.s.zustand.abgerufen).toEqual(["hv2"]);
    const after = Number(/after:(\d+)/.exec(g.s.zustand.suchen[0])![1]) * 1000;
    expect(Date.now() - after).toBeGreaterThan(1.5 * TAG);
    expect(Date.now() - after).toBeLessThan(3 * TAG);
    expect(await db.email.count()).toBe(2);
  });

  it("blättert durch mehrere Seiten", async () => {
    await bestand();
    g.s.zustand.seitenGroesse = 2;
    for (let i = 0; i < 5; i++) g.s.zustand.nachrichten.push(nachricht(`s${i}`, "info@hv-eins.de", { datum: vorTagen(i + 1) }));
    const { verbindung } = await verbinde(g.s, admin);
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ ergebnis: { neu: 5, vollstaendig: true } });
  });

  it("nicht lesbare Nachricht (404): übersprungen, gezählt, gemerkt; ältere Mails kommen trotzdem an", async () => {
    await bestand();
    const z = g.s.zustand;
    z.nachrichten.push(
      nachricht("neu1", "info@hv-eins.de", { datum: vorTagen(1) }),
      nachricht("weg", "info@hv-eins.de", { datum: vorTagen(1.5) }), // eindeutig im Überlappungsfenster von zwei Tagen (genau 2 Tage lag auf der Grenze und machte den Test wackelig),
      nachricht("alt1", "info@hv-eins.de", { datum: vorTagen(3) }),
      nachricht("anh404", "info@hv-eins.de", { datum: vorTagen(4), anhaenge: [{ name: "Beleg.pdf", mime: "application/pdf", inhalt: pdf }] }),
    );
    z.nichtLesbar.add("weg");
    z.anhangNichtLesbar.add("anh404");
    const { verbindung } = await verbinde(g.s, admin);
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({
      art: "fertig",
      ergebnis: { neu: 3, nachrichtenUebersprungen: 1, uebersprungenGruende: { "nicht mehr vorhanden": 1 }, vollstaendig: true },
    });
    expect(await db.email.count({ where: { gmailId: { in: ["neu1", "alt1", "anh404"] } } })).toBe(3);
    // Nicht lesbarer Anhang: Mail gespeichert, Anhang mit Vermerk (nichts verschwindet still).
    const mitAnhang = await db.email.findUniqueOrThrow({ where: { gmailId: "anh404" }, include: { anhaenge: true } });
    expect(mitAnhang.anhaenge).toHaveLength(0);
    expect(mitAnhang.uebersprungeneAnhaenge).toEqual([{ name: "Beleg.pdf", grund: "bei Gmail nicht lesbar (nicht mehr vorhanden)", art: "fehler" }]);
    expect(r.art === "fertig" && r.ergebnis.anhaengeUebersprungen).toBe(1);
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(Object.keys((v.abrufGedaechtnis as { uebersprungen: object }).uebersprungen)).toEqual(["weg"]);
    expect(v.letzterVollstaendigerAbrufAm).not.toBeNull();

    // Folgelauf: die gemerkte Nachricht wird nicht erneut versucht …
    z.abgerufen = [];
    await fuehreAbrufAus(verbindung.id);
    expect(z.abgerufen).toEqual([]);
    // … nach Ablauf (7 Tage) schon; jetzt lesbar → gespeichert.
    z.nichtLesbar.clear();
    const r3 = await fuehreAbrufAus(verbindung.id, new Date(Date.now() + 8 * TAG));
    expect(z.abgerufen).toEqual(["weg"]);
    expect(r3).toMatchObject({ ergebnis: { neu: 1, nachrichtenUebersprungen: 0 } });
  });

  it("viele nicht lesbare Nachrichten hintereinander: Störung, Lauf endet wie früher, nichts gemerkt", async () => {
    await bestand();
    const z = g.s.zustand;
    for (let i = 0; i < 12; i++) {
      z.nachrichten.push(nachricht(`x${i}`, "info@hv-eins.de", { datum: vorTagen(i + 1) }));
      z.nichtLesbar.add(`x${i}`);
    }
    const { verbindung } = await verbinde(g.s, admin);
    await expect(fuehreAbrufAus(verbindung.id)).rejects.toBeInstanceOf(EndgueltigerFehler);
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect((v.abrufGedaechtnis as { uebersprungen: object }).uebersprungen).toEqual({});
  });

  it("nicht passende Treffer (Subdomain bei @domain) werden gemerkt und ohne Abruf und Budget übergangen", async () => {
    await legeRegelAn(editor, { muster: "@firma.de", ziel: "hausverwaltung:" + (await legeHausverwaltungAn(editor, { name: "Firma" })).id });
    const z = g.s.zustand;
    // Die Gmail-Suche nach „firma.de“ trifft auch Subdomains; beim Lesen passt die Adresse nicht.
    z.nachrichten.push(nachricht("sub1", "news@post.firma.de", { datum: vorTagen(1) }), nachricht("ok1", "chef@firma.de", { datum: vorTagen(2) }));
    const { verbindung } = await verbinde(g.s, admin);
    const r1 = await fuehreAbrufAus(verbindung.id);
    expect(r1).toMatchObject({ ergebnis: { neu: 1, nichtPassend: 1 } });
    z.abgerufen = [];
    // Budget 1: die gemerkte Nachricht kostet nichts, die neue kommt an.
    z.nachrichten.push(nachricht("ok2", "chef@firma.de", { datum: new Date() }));
    const r2 = await fuehreAbrufAus(verbindung.id, new Date(), { neuJeLauf: 1, seitenJeSuche: 20 });
    expect(z.abgerufen).toEqual(["ok2"]);
    expect(r2).toMatchObject({ ergebnis: { neu: 1, nichtPassend: 0, vollstaendig: true } });
    // Neue Adresse in der Liste: Gemerktes gilt nicht mehr (die Nachricht könnte jetzt passen).
    await legeRegelAn(editor, { muster: "news@post.firma.de", ziel: "hausverwaltung:" + (await db.hausverwaltung.findFirstOrThrow({ where: { name: "Firma" } })).id });
    z.abgerufen = [];
    await fuehreAbrufAus(verbindung.id);
    expect(z.abgerufen).toContain("sub1");
    expect(await db.email.count({ where: { gmailId: "sub1" } })).toBe(1);
  });

  it("mehr Seiten als erlaubt: der nächste Lauf setzt an der gemerkten Seite fort; fertig erst ab Beginn der Kette", async () => {
    await bestand();
    const z = g.s.zustand;
    z.seitenGroesse = 2;
    for (let i = 0; i < 9; i++) z.nachrichten.push(nachricht(`p${i}`, "info@hv-eins.de", { datum: vorTagen(i + 1) }));
    const { verbindung } = await verbinde(g.s, admin);
    const grenzen = { neuJeLauf: 100, seitenJeSuche: 2 };
    const start = new Date();
    const r1 = await fuehreAbrufAus(verbindung.id, start, grenzen);
    expect(r1).toMatchObject({ ergebnis: { neu: 4, vollstaendig: false } });
    // Neue Mail oben in der Liste, während die Kette läuft.
    z.nachrichten.push(nachricht("oben", "info@hv-eins.de", { datum: new Date() }));
    // (Der Schein-Dienst blättert über Versatz; die neue Mail verschiebt ihn um eins, echte Marken nicht.)
    const r2 = await fuehreAbrufAus(verbindung.id, new Date(start.getTime() + 1000), grenzen);
    expect(r2).toMatchObject({ ergebnis: { neu: 3, vorhanden: 1, vollstaendig: false } });
    const r3 = await fuehreAbrufAus(verbindung.id, new Date(start.getTime() + 2000), grenzen);
    expect(r3).toMatchObject({ ergebnis: { neu: 2, vollstaendig: true } });
    expect(await db.email.count({ where: { gmailId: { startsWith: "p" } } })).toBe(9);
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    // Vollständig erst ab dem Beginn der Kette: die oben eingetroffene Mail holt der nächste Lauf.
    expect(v.letzterVollstaendigerAbrufAm?.getTime()).toBe(start.getTime());
    expect((v.abrufGedaechtnis as { fortsetzung: object }).fortsetzung).toEqual({});
    await fuehreAbrufAus(verbindung.id, new Date(start.getTime() + 3000), grenzen);
    expect(await db.email.count({ where: { gmailId: "oben" } })).toBe(1);
  });

  it("gemerkte Seitenmarke gilt nicht mehr (400): Suche von vorn", async () => {
    await bestand();
    const z = g.s.zustand;
    z.seitenGroesse = 1;
    for (let i = 0; i < 3; i++) z.nachrichten.push(nachricht(`q${i}`, "info@hv-eins.de", { datum: vorTagen(i + 1) }));
    const { verbindung } = await verbinde(g.s, admin);
    await fuehreAbrufAus(verbindung.id, new Date(), { neuJeLauf: 100, seitenJeSuche: 1 });
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    const marke = Object.values((v.abrufGedaechtnis as { fortsetzung: Record<string, { seite: string }> }).fortsetzung)[0].seite;
    z.ungueltigeSeiten.add(marke);
    const r = await fuehreAbrufAus(verbindung.id, new Date(), { neuJeLauf: 100, seitenJeSuche: 5 });
    expect(r).toMatchObject({ art: "fertig", ergebnis: { neu: 2, vollstaendig: true } });
  });

  it("unerlaubter oder zu großer Anhang wird an der E-Mail vermerkt; nicht zugeordnete Mail: Dokument nur an der E-Mail", async () => {
    await legeRegelAn(editor, { muster: "@lieferant.de", ziel: "hausverwaltung:" + (await legeHausverwaltungAn(editor, { name: "Ohne Objekt" })).id });
    g.s.zustand.nachrichten.push(
      nachricht("anh", "rechnung@lieferant.de", {
        anhaenge: [
          { name: "programm.exe", mime: "application/octet-stream", inhalt: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]) },
          { name: "umbenannt.jpg", mime: "image/jpeg", inhalt: pdf },
          { name: "beleg.pdf", mime: "application/pdf", inhalt: pdf },
        ],
      }),
    );
    const { verbindung } = await verbinde(g.s, admin);
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ ergebnis: { neu: 1, anhaengeUebersprungen: 2 } });
    const e = await holeEmail(admin, (await db.email.findFirstOrThrow()).id);
    expect(e.wohnobjekt).toBeNull();
    expect(e.hausverwaltung).not.toBeNull();
    expect(e.uebersprungeneAnhaenge.map((u) => u.name)).toEqual(["programm.exe", "umbenannt.jpg"]);
    expect(e.uebersprungeneAnhaenge[0].grund).toMatch(/nicht erlaubt/);
    expect(e.anhaenge).toHaveLength(1);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: e.anhaenge[0].id } });
    expect([dok.wohnobjektId, dok.wohnungId, dok.mietverhaeltnisId, dok.abrechnungId]).toEqual([null, null, null, null]);
    expect(dok.emailId).toBe(e.id);
  });

  it("invalid_grant: Verbindung „neu verbinden nötig“, kein weiterer Versuch, Token nicht im Fehler", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    g.s.zustand.tokenModus = "invalid_grant";
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toEqual({ art: "uebersprungen", grund: "neu verbinden nötig" });
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(v.neuVerbindenNoetig).toBe(true);
    expect(v.letzterFehler).toMatch(/widerrufen/);
    expect(v.letzterFehler).not.toMatch(/1\/\/refresh|geheim/);
    // kein Dauerversuch: weder Abruf noch Einplanung
    expect(await fuehreAbrufAus(verbindung.id)).toMatchObject({ art: "uebersprungen" });
    await db.job.deleteMany();
    expect(await planeGmailAbrufe()).toBe(0);
    await expect(stosseGmailAbrufAn(admin, verbindung.id)).rejects.toThrow(/neu hergestellt/);
    expect(await db.email.count()).toBe(0);
  });

  it("Token steht nicht in Fehlermeldungen, auch wenn Google es zurückgibt", async () => {
    await bestand();
    const { verbindung } = await verbinde(g.s, admin);
    g.s.zustand.tokenModus = "fehler400-mit-token";
    await expect(fuehreAbrufAus(verbindung.id)).rejects.toThrow();
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(v.letzterFehler).toContain("kaputt");
    expect(v.letzterFehler).not.toMatch(/refresh-\d+-geheim/);
  });

  it("Gmail nicht erreichbar oder 5xx → zurückstellen; der Job bleibt offen", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    process.env[UMLENKUNG_API] = "http://127.0.0.1:1";
    await expect(fuehreAbrufAus(verbindung.id)).rejects.toBeInstanceOf(ZurueckstellenFehler);
    expect((await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } })).letzterFehler).toMatch(/nicht erreichbar/);

    // über den Worker: Job wird zurückgestellt, nicht verbraucht
    expect(await alleJobs()).toEqual(["zurueckgestellt"]);
    const job = await db.job.findFirstOrThrow({ where: { typ: JOB_GMAIL_ABRUF } });
    expect(job.status).toBe("OFFEN");
    expect(job.versuche).toBe(0);

    process.env[UMLENKUNG_API] = g.s.basis;
    g.s.zustand.tokenModus = "fehler500";
    await expect(fuehreAbrufAus(verbindung.id)).rejects.toBeInstanceOf(ZurueckstellenFehler);
    // Sperre wieder frei
    expect((await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } })).abrufLaeuftBis).toBeNull();
  });

  it("nie zwei Läufe gleichzeitig je Verbindung", async () => {
    await bestand();
    const { verbindung } = await verbinde(g.s, admin);
    await db.gmailVerbindung.update({ where: { id: verbindung.id }, data: { abrufLaeuftBis: new Date(Date.now() + 60_000) } });
    expect(await fuehreAbrufAus(verbindung.id)).toMatchObject({ art: "uebersprungen" });
    expect(g.s.zustand.suchen).toHaveLength(0);
  });

  it("von Hand gesetzte Zuordnung bleibt bei weiteren Läufen und neuen Regeln", async () => {
    const b = await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    await fuehreAbrufAus(verbindung.id);
    const e = await db.email.findFirstOrThrow();
    await ordneEmailZu(editor, e.id, e.version, { ort: `wohnung:${b.wohnung.id}` });
    await legeRegelAn(editor, { muster: "info@hv-eins.de", ziel: `mietverhaeltnis:${b.mv.id}`, mitZuordnen: "ja" });
    await db.gmailVerbindung.update({ where: { id: verbindung.id }, data: { erledigteAdressen: [] } });
    await fuehreAbrufAus(verbindung.id);
    const nachher = await db.email.findUniqueOrThrow({ where: { id: e.id } });
    expect(nachher).toMatchObject({ wohnungId: b.wohnung.id, wohnobjektId: null, mietverhaeltnisId: null, zuordnungVonHand: true });
  });

  it("neue Adresse (neuer Kontakt) wird für den Importzeitraum nachgeholt", async () => {
    const b = await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"), nachricht("hm", "hausmeister@web.de", { datum: vorTagen(200) }));
    const { verbindung } = await verbinde(g.s, admin);
    await fuehreAbrufAus(verbindung.id);
    expect(g.s.zustand.abgerufen).toEqual(["hv1"]);

    await legeKontaktAn(editor, { rolle: "HAUSMEISTER", name: "Herr Meister", email: "hausmeister@web.de", wohnobjektId: b.objekt.id });
    g.s.zustand.suchen = [];
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ ergebnis: { neu: 1 } });
    // zwei Suchen: bekannte Adressen ab letztem Lauf, neue ab Importbeginn
    expect(g.s.zustand.suchen).toHaveLength(2);
    expect(g.s.zustand.suchen.find((q) => q.includes("hausmeister@web.de"))).not.toContain("info@hv-eins.de");
    const k = await db.email.findUniqueOrThrow({ where: { gmailId: "hm" } });
    expect(k.wohnobjektId).toBe(b.objekt.id);
    expect(k.kontaktId).not.toBeNull();
  });

  it("Regel geändert: das neue Muster wird für den Importzeitraum nachgeholt (erledigteAdressen), das alte nicht mehr gesucht", async () => {
    const b = await bestand();
    const { regel } = await legeRegelAn(editor, { muster: "@alt-firma.de", ziel: `wohnobjekt:${b.objekt.id}` });
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"), nachricht("neu", "buero@neu-firma.de", { datum: vorTagen(200) }));
    const { verbindung } = await verbinde(g.s, admin);
    await fuehreAbrufAus(verbindung.id);
    expect(g.s.zustand.abgerufen).toEqual(["hv1"]);

    await aendereRegel(editor, regel.id, regel.version, { muster: "@neu-firma.de", ziel: `wohnung:${b.wohnung.id}` });
    g.s.zustand.suchen = [];
    expect(await fuehreAbrufAus(verbindung.id)).toMatchObject({ ergebnis: { neu: 1 } });
    // bekannte Adressen ab letztem Lauf, das neue Muster ab Importbeginn (Mail von vor 200 Tagen kommt mit)
    expect(g.s.zustand.suchen).toHaveLength(2);
    expect(g.s.zustand.suchen.join(" ")).not.toContain("alt-firma.de");
    expect((await db.email.findUniqueOrThrow({ where: { gmailId: "neu" } })).wohnungId).toBe(b.wohnung.id);
  });

  it("Ratenbegrenzung (403 rateLimitExceeded): Pause nach Retry-After bzw. wachsend, dann Erfolg", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"), nachricht("hv2", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    g.s.zustand.begrenzt = 2;
    g.s.zustand.begrenztNach = 1; // Liste geht durch, die erste Nachricht wird zweimal begrenzt
    g.s.zustand.gewartet = [];
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ art: "fertig", ergebnis: { neu: 2, vollstaendig: true } });
    // Retry-After 3 s geht vor der ersten Pause (2 s), danach verdoppelt (4 s)
    expect(g.s.zustand.gewartet).toEqual([3000, 4000]);
    expect((await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } })).letzterFehler).toBeNull();
  });

  it("dauerhafte Ratenbegrenzung: zurückgestellt, Teilfortschritt im Ergebnis, fester Text, Folgelauf macht weiter", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(
      nachricht("m1", "info@hv-eins.de", { datum: vorTagen(5) }),
      nachricht("m2", "info@hv-eins.de", { datum: vorTagen(4) }),
      nachricht("m3", "info@hv-eins.de", { datum: vorTagen(3) }),
    );
    const { verbindung } = await verbinde(g.s, admin);
    g.s.zustand.begrenzt = 1000;
    g.s.zustand.begrenztNach = 3; // Liste und zwei Nachrichten gehen durch, dann nur noch 403
    await expect(fuehreAbrufAus(verbindung.id)).rejects.toBeInstanceOf(ZurueckstellenFehler);
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(v.letzterFehler).toBe(RATENBEGRENZUNG_TEXT);
    expect(v.letzterFehler).not.toMatch(/Quota/);
    expect(v.letztesErgebnis).toMatchObject({ neu: 2, vollstaendig: false });
    expect(v.letzterVollstaendigerAbrufAm).toBeNull();
    expect(v.abrufLaeuftBis).toBeNull();
    expect(await db.email.count()).toBe(2);
    // höchstens 5 Versuche je Aufruf (4 Pausen), nicht endlos
    expect(g.s.zustand.gewartet).toEqual([3000, 4000, 8000, 16000]);

    g.s.zustand.begrenzt = 0;
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r).toMatchObject({ art: "fertig", ergebnis: { neu: 1, vorhanden: 2, vollstaendig: true } });
    expect(await db.email.count()).toBe(3);
    expect((await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } })).letzterFehler).toBeNull();
  });

  it("Tagesgrenze (dailyLimitExceeded): keine Wiederholung, endgültig für diesen Lauf", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    g.s.zustand.begrenzt = 1000;
    g.s.zustand.begrenzungsArt = "tag";
    g.s.zustand.gewartet = [];
    await expect(fuehreAbrufAus(verbindung.id)).rejects.toBeInstanceOf(EndgueltigerFehler);
    expect(g.s.zustand.gewartet).toEqual([]);
  });

  it("ohne hinterlegte Adressen wird nichts gesucht", async () => {
    g.s.zustand.nachrichten.push(nachricht("x", "irgendwer@x.de"));
    const { verbindung } = await verbinde(g.s, admin);
    expect(await fuehreAbrufAus(verbindung.id)).toMatchObject({ ergebnis: { neu: 0, adressen: 0 } });
    expect(g.s.zustand.suchen).toHaveLength(0);
  });

  it("Worker: Verbinden legt einen Abruf an; Einplanung höchstens alle 15 Minuten", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    expect(await alleJobs()).toContain("fertig");
    expect(await db.email.count()).toBe(1);
    expect(await planeGmailAbrufe()).toBe(0); // gerade erst gelaufen
    expect(await planeGmailAbrufe(new Date(Date.now() + 16 * 60 * 1000))).toBe(1);
    expect(await planeGmailAbrufe(new Date(Date.now() + 17 * 60 * 1000))).toBe(0); // offen: kein zweiter
    expect(await db.job.count({ where: { typ: JOB_GMAIL_ABRUF, status: "OFFEN", nutzlast: { path: ["objekt"], equals: verbindung.id } } })).toBe(1);
  });

  it("Token steht nie in Rückgaben oder im AuditLog", async () => {
    await bestand();
    g.s.zustand.nachrichten.push(nachricht("hv1", "info@hv-eins.de"));
    const { verbindung } = await verbinde(g.s, admin);
    await fuehreAbrufAus(verbindung.id);
    const roh = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(roh.refreshTokenVerschluesselt).not.toMatch(/refresh|geheim/);
    const zustand = JSON.stringify(await gmailZustand(admin));
    expect(zustand).not.toMatch(/refresh|ya29|geheim|refreshTokenVerschluesselt/);
    const audit = JSON.stringify(await db.auditLog.findMany());
    expect(audit).toContain("verbinden");
    expect(audit).not.toMatch(/1\/\/|ya29|geheim|code-\d/);
  });
});
