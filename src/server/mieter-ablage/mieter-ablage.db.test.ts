// Datenbank-Tests der getrennten Dateiablage (Paket „ablage“): Freigabe-Ordner genau auf dem Stand der Datenbank, Übernahme aus dem Eingang samt
// untergeschobener Dateien, und dass ohne Mieter-Image nichts davon geschieht. Mit der eingeschränkten Datenbank-Rolle: mieter-rolle.db.test.ts.

import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, truncate, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MELDUNG_IM_EINGANG } from "@/lib/im-eingang";
import { NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "@/server/dienste/abrechnungen";
import { aendereDokument, legeDokumentAn, loescheDokument } from "@/server/dienste/dokumente";
import { holeInteressent } from "@/server/dienste/interessenten";
import { ladeNachweis } from "@/server/dienste/interessenten-loeschen";
import { interessentenBestand, linkFuer, neuerInteressent, version } from "@/server/dienste/interessenten-test-hilfe";
import { uebernimmAlsMieter } from "@/server/dienste/interessenten-uebernahme";
import * as interessenten from "@/server/dienste/interessentenportal";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "@/server/dienste/mieter-test-hilfe";
import { sperreMieterZugang } from "@/server/dienste/mieter-zugang";
import * as portal from "@/server/dienste/mieterportal";
import * as schaeden from "@/server/dienste/mieterportal-schaeden";
import { holeSchaden } from "@/server/dienste/schaeden";
import { entferneSchadenFoto, ladeSchadenFoto } from "@/server/dienste/schaeden-fotos";
import { listeMeineErinnerungen } from "@/server/dienste/erinnerungen";
import { holeMieterAdresse } from "@/server/dienste/mieteradresse";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { testPdf } from "@/server/dienste/test-pdf";
import { legeVermieterangabenAn } from "@/server/dienste/vermieterangaben";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { EingangVollFehler } from "@/server/mieter-eingang";
import { testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, legeDateiAb, MAX_GROESSE, sha256 } from "@/server/speicher";
import { pruefeAblage } from "@/server/wartung/ablage";
import { gleicheMieterDateienAb, macheAnstoss } from "./durchgang";
import { gleicheFreigabeAb } from "./freigabe";
import { legeMieterOrdnerAn } from "./ordner";
import { leseEingang, raeumeEingangAuf, uebernimmEingang } from "./uebernahme";

const quelle = (inhalt: Uint8Array, name: string) => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const STUNDE = 3_600_000;

describe.skipIf(!hatTestDatenbank)("Getrennte Dateiablage des Mieter-Images (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let basis: string;
  let mieter: string;

  beforeAll(async () => {
    process.env.AUTH_SECRET ||= "test-auth-secret-mit-genug-zeichen-1234";
    basis = await mkdtemp(join(tmpdir(), "immo-mieter-ablage-"));
    vi.stubEnv("DATA_DIR", join(basis, "app"));
    mieter = join(basis, "mieter");
  });
  beforeEach(async () => {
    await rm(basis, { recursive: true, force: true });
    await mkdir(join(basis, "app"), { recursive: true });
    await legeMieterOrdnerAn(mieter);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await rm(basis, { recursive: true, force: true });
  });

  async function imMieterImage<T>(arbeit: () => Promise<T>): Promise<T> {
    vi.stubEnv("MIETER_IMAGE", "ja");
    vi.stubEnv("DATA_DIR", mieter);
    try {
      return await arbeit();
    } finally {
      vi.stubEnv("MIETER_IMAGE", "nein");
      vi.stubEnv("DATA_DIR", join(basis, "app"));
    }
  }
  const inhaltVon = async (ordner: "freigabe" | "eingang") => (await readdir(join(mieter, ordner))).sort();
  const hashVon = async (id: string) => (await db.dokument.findUniqueOrThrow({ where: { id }, select: { sha256: true } })).sha256;
  const dokument = async (titel: string, ziel: Record<string, string>, fuerMieter = "ja") => {
    const d = await legeDokumentAn(n.admin.sitzung, { titel, kategorie: "SONSTIGES", fuerMieter, ...ziel }, { name: "x.pdf", inhalt: testPdf(titel) });
    return { ...d, hash: await hashVon(d.id) };
  };
  const jpeg = (farbe: number) => sharp(testPng(40, 30, [farbe, 10, 10])).jpeg().toBuffer();

  async function annaMitZugang() {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    return { ...b, anna: akteur as Akteur };
  }

  describe("Freigabe-Ordner", () => {
    it("enthält genau, was Mieter mit Zugang sehen; Rücknahme, Löschen und Sperren entfernen es, ein Neustart baut alles neu auf", async () => {
      const b = await annaMitZugang();
      const vertrag = await dokument("Vertrag", { mietverhaeltnisId: b.mvA.id });
      const hausordnung = await dokument("Hausordnung", { wohnobjektId: b.objekt.id });
      const intern = await dokument("Intern", { mietverhaeltnisId: b.mvA.id }, "nein");
      const ohneZugang = await dokument("Vertrag von B", { mietverhaeltnisId: b.mvB.id });
      const nk = await legeAbrechnungAn(n.admin.sitzung, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id, posten: [{ bezeichnung: "Wasser", betrag: "300", umlagefaehig: "ja" }] });
      const abrechnung = await dokument("Abrechnung", { abrechnungId: nk.id });
      const auszug = await legeDateiAb(testPdf("Kontoauszug")); // liegt nur in der Ablage, wie Unterschriftsbild oder Bankauszug

      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ neu: 2, entfernt: 0, fehlend: 0 });
      expect(await inhaltVon("freigabe")).toEqual([vertrag.hash, hausordnung.hash].sort());
      await imMieterImage(async () => {
        expect((await portal.ladeMeineDokumentDatei(b.anna, vertrag.id)).inhalt.equals(testPdf("Vertrag"))).toBe(true);
        for (const h of [intern.hash, ohneZugang.hash, abrechnung.hash, auszug]) expect(await dateiVorhanden(h)).toBe(false);
      });

      // Erst der Versand macht die Abrechnung sichtbar.
      await setzeAbrechnungsStatus(n.admin.sitzung, nk.id, nk.version, { status: "VERSENDET" });
      expect(await gleicheFreigabeAb(mieter)).toMatchObject({ neu: 1, entfernt: 0 });
      expect(await inhaltVon("freigabe")).toContain(abrechnung.hash);

      // Freigabe zurück und gelöscht
      await aendereDokument(n.admin.sitzung, vertrag.id, vertrag.version, { titel: "Vertrag", kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id, fuerMieter: "nein" });
      await loescheDokument(n.admin.sitzung, abrechnung.id);
      expect(await gleicheFreigabeAb(mieter)).toMatchObject({ neu: 0, entfernt: 2 });
      expect(await inhaltVon("freigabe")).toEqual([hausordnung.hash]);

      // Neustart mit geleertem Ordner und fremden Resten: derselbe Durchgang; was nicht nach einem Hash heißt, bleibt liegen.
      await rm(join(mieter, "freigabe", hausordnung.hash));
      await writeFile(join(mieter, "freigabe", "a".repeat(64)), "alt");
      await writeFile(join(mieter, "freigabe", `${"b".repeat(64)}.00ff.tmp`), "Rest");
      await writeFile(join(mieter, "freigabe", "liesmich.txt"), "fremd");
      expect(await gleicheFreigabeAb(mieter)).toMatchObject({ neu: 1, entfernt: 1 });
      expect(await inhaltVon("freigabe")).toEqual([hausordnung.hash, "liesmich.txt"].sort());
      expect(await gleicheFreigabeAb(mieter)).toEqual({ neu: 0, entfernt: 0, fehlend: 0 });

      await sperreMieterZugang(n.admin.sitzung, b.mieterA.id);
      await gleicheFreigabeAb(mieter);
      expect(await inhaltVon("freigabe")).toEqual(["liesmich.txt"]);
    });

    it("Dokumente am Objekt nur bis zum Mietende, die eigenen darüber hinaus", async () => {
      const b = await annaMitZugang();
      const vertrag = await dokument("Vertrag", { mietverhaeltnisId: b.mvA.id });
      const hausordnung = await dokument("Hausordnung", { wohnobjektId: b.objekt.id });
      await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: new Date("2030-06-30") } });
      await gleicheFreigabeAb(mieter, new Date("2030-06-30T10:00:00Z"));
      expect(await inhaltVon("freigabe")).toEqual([vertrag.hash, hausordnung.hash].sort());
      await gleicheFreigabeAb(mieter, new Date("2030-07-01T10:00:00Z"));
      expect(await inhaltVon("freigabe")).toEqual([vertrag.hash]);
    });

    it("legt eigenständige Kopien an, nie Hardlinks: Wer die Kopie ändert, ändert nicht das Original", async () => {
      const b = await annaMitZugang();
      const vertrag = await dokument("Vertrag", { mietverhaeltnisId: b.mvA.id });
      await gleicheFreigabeAb(mieter);
      const kopie = join(mieter, "freigabe", vertrag.hash);
      const original = join(basis, "app", "files", vertrag.hash.slice(0, 2), vertrag.hash);
      expect([(await stat(kopie)).nlink, (await stat(original)).nlink]).toEqual([1, 1]);
      await writeFile(kopie, "verändert");
      expect((await readFile(original)).equals(testPdf("Vertrag"))).toBe(true);
      // Fehlt das Original, hält das die übrigen nicht auf.
      const zweites = await dokument("Zweites", { mietverhaeltnisId: b.mvA.id });
      await rm(original);
      await rm(kopie);
      expect(await gleicheFreigabeAb(mieter)).toMatchObject({ neu: 1, fehlend: 1 });
      expect(await inhaltVon("freigabe")).toEqual([zweites.hash]);
    });
  });

  describe("Eingangs-Ordner", () => {
    async function meldeMitFoto() {
      const b = await annaMitZugang();
      const { id } = await imMieterImage(() => schaeden.meldeSchaden(b.anna, b.mvA.id, { titel: "Rohrbruch", beschreibung: "Nass", raum: "Bad", dringlichkeit: "NORMAL" }, [quelle(testPng(80, 40), "a.png")]));
      const foto = await db.schadenFoto.findFirstOrThrow({ where: { schadenId: id } });
      return { ...b, schadenId: id, foto };
    }

    it("Schadensfoto: Der Mieter sieht es sofort, die Verwaltung erst einen Hinweis, nach der Übernahme das Foto", async () => {
      const { anna, schadenId, foto } = await meldeMitFoto();
      expect(foto).toMatchObject({ imEingang: true, vomMieter: true });
      expect(await inhaltVon("eingang")).toEqual([foto.sha256]);
      expect(await dateiVorhanden(foto.sha256)).toBe(false);
      await imMieterImage(async () => expect((await schaeden.ladeMeinSchadenFoto(anna, schadenId, foto.id)).inhalt.length).toBeGreaterThan(0));
      expect((await holeSchaden(n.admin.sitzung, schadenId)).fotos[0].imEingang).toBe(true);
      expect(await fehlerVon(ladeSchadenFoto(n.admin.sitzung, schadenId, foto.id))).toBeInstanceOf(NichtGefundenFehler);
      expect((await pruefeAblage()).ohneDatei.anzahl).toBe(0);

      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ uebernommen: 1, abgelehnt: 0, neu: 1 });
      expect(await inhaltVon("eingang")).toEqual([]);
      expect(await inhaltVon("freigabe")).toEqual([foto.sha256]);
      expect((await ladeSchadenFoto(n.admin.sitzung, schadenId, foto.id)).mimeTyp).toBe("image/jpeg");
      await imMieterImage(async () => expect((await schaeden.ladeMeinSchadenFoto(anna, schadenId, foto.id)).mimeTyp).toBe("image/jpeg"));

      await entferneSchadenFoto(n.admin.sitzung, foto.id);
      await gleicheMieterDateienAb(mieter);
      expect(await inhaltVon("freigabe")).toEqual([]);
      expect(await dateiVorhanden(foto.sha256)).toBe(false);
    });

    it("zwischen Übernahme und Freigabe bleibt die Datei für den Mieter im Eingang", async () => {
      const { foto } = await meldeMitFoto();
      expect(await uebernimmEingang(mieter)).toEqual({ uebernommen: 1, abgelehnt: 0 });
      expect(await inhaltVon("eingang")).toEqual([foto.sha256]);
      await imMieterImage(async () => expect(await dateiVorhanden(foto.sha256)).toBe(true));
      expect(await raeumeEingangAuf(mieter)).toBe(1);
    });

    it("Nachweis: kommt an, liegt nie in der Freigabe; vorher entfernt verschwindet er auch aus dem Eingang", async () => {
      const a = n.admin.sitzung;
      const { w1 } = await interessentenBestand(a);
      const id = await neuerInteressent(a, w1.id, "AUSGEWAEHLT");
      const token = await linkFuer(a, id, "ENTSCHEIDUNG");
      await imMieterImage(async () => {
        await interessenten.ladeNachweisHoch(token, "x", "EINKOMMEN", [quelle(new Uint8Array(testPdf("Lohn")), "Mein Lohn.pdf")]);
        await interessenten.ladeNachweisHoch(token, "x", "BONITAET", [quelle(new Uint8Array(testPdf("Auskunft")), "b.pdf")]);
        const u = (await interessenten.oeffneLink(token, "x"))!.unterlagen.find((x) => x.art === "BONITAET")!;
        await interessenten.entferneNachweis(token, "x", u.id);
      });
      const lohn = await db.interessentUnterlage.findFirstOrThrow({ where: { interessentId: id } });
      expect((await holeInteressent(a, id)).pruefung!.unterlagen).toMatchObject([{ imEingang: true }]);
      expect(await fehlerVon(ladeNachweis(a, id, lohn.id))).toBeInstanceOf(NichtGefundenFehler);
      const uebernehmen = { beginn: "2026-01-01", kaltmiete: "650", mieter: [{ name: "Mara Muster" }] };
      expect(await fehlerVon(uebernimmAlsMieter(a, id, await version(id), uebernehmen))).toMatchObject({ message: MELDUNG_IM_EINGANG });

      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ uebernommen: 1, neu: 0 });
      expect([await inhaltVon("eingang"), await inhaltVon("freigabe")]).toEqual([[], []]);
      expect((await ladeNachweis(a, id, lohn.id)).dateiname).toBe("Einkommensnachweis-1.pdf");
      await uebernimmAlsMieter(a, id, await version(id), uebernehmen);
    });

    /** Eine Zeile, wie sie ein übernommenes Mieter-Image anlegen könnte. */
    async function untergeschoben(schadenId: string, hash: string, werte: Record<string, unknown> = {}) {
      return db.schadenFoto.create({ data: { schadenId, vomMieter: true, dateiname: "../../etc/passwd", mimeTyp: "text/html", groesse: 1, sha256: hash, reihenfolge: 9, imEingang: true, ...werte } });
    }

    it("nimmt nur, was Inhalt, Größe und Typ einhält; Abgelehntes verschwindet, Name und Typ der Zeile zählen nicht", async () => {
      const { schadenId } = await meldeMitFoto();
      await gleicheMieterDateienAb(mieter);
      const lege = (name: string, inhalt: Uint8Array) => writeFile(join(mieter, "eingang", name), inhalt);
      const abgelehnt: string[] = [];
      const schlecht = async (inhalt: Uint8Array, hash = sha256(inhalt)) => {
        await lege(hash, inhalt);
        abgelehnt.push((await untergeschoben(schadenId, hash)).id);
      };
      await schlecht(Buffer.from("<script>alert(1)</script>"));
      await schlecht(testPng(20, 20)); // Fotos kommen dort nur als JPEG heraus
      await schlecht(await jpeg(200), "c".repeat(64)); // Inhalt passt nicht zum Hash
      const gross = "d".repeat(64);
      await schlecht(Buffer.from("x"), gross);
      await truncate(join(mieter, "eingang", gross), MAX_GROESSE + 1);
      expect(await leseEingang(mieter, gross)).toEqual({ art: "abgelehnt", grund: "zu groß" });

      const gut = await jpeg(77);
      await lege(sha256(gut), gut);
      const zeile = await untergeschoben(schadenId, sha256(gut));
      expect(await uebernimmEingang(mieter)).toEqual({ uebernommen: 1, abgelehnt: 4 });
      expect(await db.schadenFoto.findUniqueOrThrow({ where: { id: zeile.id } })).toMatchObject({ imEingang: false, dateiname: "foto-9.jpg", mimeTyp: "image/jpeg", groesse: gut.length });
      for (const id of abgelehnt) expect((await db.schadenFoto.findUniqueOrThrow({ where: { id } })).imEingang).toBe(true);
      expect(await inhaltVon("eingang")).toEqual([sha256(gut)]);
      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ uebernommen: 0, abgelehnt: 0 });
    });

    it("ein bekannter Hash einer Datei der Verwaltung bringt diese nicht in die Freigabe, ein Pfad im Hash führt nirgendwohin", async () => {
      const { schadenId } = await meldeMitFoto();
      await gleicheMieterDateienAb(mieter);
      const vorher = await inhaltVon("freigabe");
      const geheim = await jpeg(5);
      const zeile = await untergeschoben(schadenId, await legeDateiAb(geheim));
      await untergeschoben(schadenId, "../../app/files/geheim");
      expect(await gleicheMieterDateienAb(mieter)).toEqual({ uebernommen: 0, abgelehnt: 0, neu: 0, entfernt: 0, fehlend: 0 });
      expect(await inhaltVon("freigabe")).toEqual(vorher);
      expect(await fehlerVon(ladeSchadenFoto(n.admin.sitzung, schadenId, zeile.id))).toBeInstanceOf(NichtGefundenFehler);
    });

    it("folgt keinem Link und steigt in keinen Ordner hinab", async (ctx) => {
      const { schadenId } = await meldeMitFoto();
      await gleicheMieterDateienAb(mieter);
      const geheim = await jpeg(6);
      const hash = await legeDateiAb(geheim);
      const original = join(basis, "app", "files", hash.slice(0, 2), hash);
      await untergeschoben(schadenId, hash);
      await mkdir(join(mieter, "eingang", "e".repeat(64)));
      await untergeschoben(schadenId, "e".repeat(64));
      try {
        await symlink(original, join(mieter, "eingang", hash));
      } catch {
        ctx.skip(); // Windows ohne Recht auf Links; in Linux (Workflow, Container) läuft es
      }
      expect(await leseEingang(mieter, hash)).toEqual({ art: "abgelehnt", grund: "keine gewöhnliche Datei" });
      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ uebernommen: 0, abgelehnt: 2 });
      expect((await readFile(original)).equals(geheim)).toBe(true);
      expect(await inhaltVon("freigabe")).not.toContain(hash);
      expect(await inhaltVon("eingang")).toEqual(["e".repeat(64)]);
    });

    it("PDF mit Skript als Nachweis wird abgelehnt, ein erfundener Name ersetzt", async () => {
      const a = n.admin.sitzung;
      const { w1 } = await interessentenBestand(a);
      const id = await neuerInteressent(a, w1.id, "AUSGEWAEHLT");
      await linkFuer(a, id, "ENTSCHEIDUNG");
      const { id: linkId } = await db.interessentLink.findFirstOrThrow({ where: { interessentId: id } });
      const doc = await PDFDocument.create();
      doc.addPage();
      doc.catalog.set(PDFName.of("OpenAction"), doc.context.obj({ S: "JavaScript", JS: PDFString.of("app.alert(1)") }));
      const boese = Buffer.from(await doc.save({ useObjectStreams: false }));
      for (const inhalt of [boese, testPdf("Gut")]) {
        await writeFile(join(mieter, "eingang", sha256(inhalt)), inhalt);
        await db.interessentUnterlage.create({ data: { interessentId: id, linkId, art: "EINKOMMEN", dateiname: "rechnung.exe", mimeTyp: "text/html", groesse: 1, sha256: sha256(inhalt), imEingang: true } });
      }
      expect(await uebernimmEingang(mieter)).toEqual({ uebernommen: 1, abgelehnt: 1 });
      expect(await db.interessentUnterlage.findFirstOrThrow({ where: { imEingang: false } })).toMatchObject({ dateiname: "Einkommensnachweis-1.pdf", mimeTyp: "application/pdf", sha256: sha256(testPdf("Gut")) });
    });

    it("verschwindet die Datei oder laufen zwei Durchgänge zugleich, geht nichts verloren", async () => {
      const { foto } = await meldeMitFoto();
      const inhalt = await readFile(join(mieter, "eingang", foto.sha256));
      await rm(join(mieter, "eingang", foto.sha256));
      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ uebernommen: 0, abgelehnt: 0 });
      expect((await db.schadenFoto.findUniqueOrThrow({ where: { id: foto.id } })).imEingang).toBe(true);
      await writeFile(join(mieter, "eingang", foto.sha256), inhalt);
      const beide = await Promise.all([uebernimmEingang(mieter), uebernimmEingang(mieter)]);
      expect(beide.reduce((s, x) => s + x.uebernommen, 0)).toBe(1);
      expect(await dateiVorhanden(foto.sha256)).toBe(true);
    });

    it("räumt Fremdes erst nach einer Stunde weg und lässt laufende Uploads in Ruhe", async () => {
      const temp = `${"f".repeat(64)}.00ff.tmp`;
      for (const name of [temp, "fremd.txt"]) await writeFile(join(mieter, "eingang", name), "x");
      expect(await raeumeEingangAuf(mieter)).toBe(0);
      await utimes(join(mieter, "eingang", temp), new Date(Date.now() - 2 * STUNDE), new Date(Date.now() - 2 * STUNDE));
      expect(await raeumeEingangAuf(mieter)).toBe(1);
      expect(await inhaltVon("eingang")).toEqual(["fremd.txt"]);
    });
  });

  // Paket „luecken3“. Die Größen der wartenden Zeilen stehen in der Datenbank; die Tests setzen sie, statt 100 MB hochzuladen.
  describe("Grenzen des Eingangs", () => {
    const MB = 1024 * 1024;
    const melde = (akteur: Akteur, mvId: string, farbe: number | null) =>
      imMieterImage(() => schaeden.meldeSchaden(akteur, mvId, { titel: "Rohrbruch", beschreibung: "Nass", raum: "Bad", dringlichkeit: "NORMAL" }, farbe === null ? [] : [quelle(testPng(80, 40, [farbe, 1, 1]), "a.png")]));
    const setzeGroesse = (schadenId: string, mb: number) => db.schadenFoto.updateMany({ where: { schadenId }, data: { groesse: mb * MB } });
    const vermerke = () => db.auditLog.findMany({ where: { aktion: { startsWith: "eingang-" } }, orderBy: { zeitpunkt: "asc" } });
    const hinweise = () => db.erinnerung.findMany({ where: { anlass: "mieter-eingang-voll" } });

    beforeEach(() => {
      vi.stubEnv("MIETER_EINGANG_MAX_MB", "");
      vi.stubEnv("MIETER_EINGANG_MAX_MB_JE_ABSENDER", "");
    });

    it("je Mietverhältnis: über der Grenze keine Fotos mehr, Text geht weiter, andere sind nicht betroffen; Übernommenes zählt nicht mehr", async () => {
      const b = await annaMitZugang();
      const { akteur: bernd } = await zugangFuer(n.admin.sitzung, b.mieterB.id);
      const { id } = await melde(b.anna, b.mvA.id, 1);
      await setzeGroesse(id, 100);
      const vorher = await inhaltVon("eingang");
      const f = await fehlerVon(melde(b.anna, b.mvA.id, 2));
      expect(f).toBeInstanceOf(EingangVollFehler);
      expect(f).toMatchObject({ aktion: "eingang-absender-voll", feld: "fotos", message: expect.stringMatching(/Speicher für neue Dateien ist gerade voll.*ohne Fotos.*Vermieter/) });
      expect(await fehlerVon(imMieterImage(() => schaeden.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "Mehr" }, [quelle(testPng(80, 40, [3, 1, 1]), "a.png")])))).toBeInstanceOf(EingangVollFehler);
      // Abgelehntes hinterlässt weder Meldung noch Datei.
      expect(await db.schaden.count()).toBe(1);
      expect(await inhaltVon("eingang")).toEqual(vorher);
      await melde(b.anna, b.mvA.id, null);
      await melde(bernd, b.mvB.id, 4);

      expect(await gleicheMieterDateienAb(mieter)).toMatchObject({ uebernommen: 2 });
      await setzeGroesse(id, 500);
      await melde(b.anna, b.mvA.id, 2);
    });

    it("prüft mit den fertigen Größen in der Transaktion, auch wenn vorher noch Platz schien; nichts bleibt liegen", async () => {
      const b = await annaMitZugang();
      const { id } = await melde(b.anna, b.mvA.id, 1);
      await db.schadenFoto.updateMany({ where: { schadenId: id }, data: { groesse: 100 * MB - 5 } });
      const vorher = await inhaltVon("eingang");
      expect(await fehlerVon(melde(b.anna, b.mvA.id, 2))).toBeInstanceOf(EingangVollFehler);
      expect(await db.schaden.count()).toBe(1);
      await raeumeEingangAuf(mieter);
      expect(await inhaltVon("eingang")).toEqual(vorher);
    });

    it("gleichzeitige Uploads eines Absenders überschreiten seine Grenze nicht", async () => {
      const b = await annaMitZugang();
      const { id } = await melde(b.anna, b.mvA.id, 1);
      const { groesse } = await db.schadenFoto.findFirstOrThrow({ where: { schadenId: id } });
      await db.schadenFoto.updateMany({ where: { schadenId: id }, data: { groesse: 100 * MB - Math.round(groesse * 1.5) } });
      const eingabe = { titel: "Rohrbruch", beschreibung: "Nass", raum: "Bad", dringlichkeit: "NORMAL" };
      const beide = await imMieterImage(() => Promise.all([2, 3].map((x) => fehlerVon(schaeden.meldeSchaden(b.anna, b.mvA.id, eingabe, [quelle(testPng(80, 40, [x, 1, 1]), "a.png")])))));
      expect(beide.filter((x) => x === null)).toHaveLength(1);
      expect(beide.filter((x) => x instanceof EingangVollFehler)).toHaveLength(1);
    });

    it("insgesamt: Fotos und Nachweise zählen zusammen und treffen auch andere Absender; Abgelehntes der Übernahme zählt nicht", async () => {
      const a = n.admin.sitzung;
      const b = await annaMitZugang();
      const interessent = await neuerInteressent(a, b.wohnungA.id, "AUSGEWAEHLT");
      await legeVermieterangabenAn(a, { name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig", email: "vera@example.com" });
      const token = await linkFuer(a, interessent, "ENTSCHEIDUNG");
      const lade = (titel: string) => imMieterImage(() => interessenten.ladeNachweisHoch(token, "x", "EINKOMMEN", [quelle(new Uint8Array(testPdf(titel)), "a.pdf")]));
      vi.stubEnv("MIETER_EINGANG_MAX_MB", "50");
      const { id } = await melde(b.anna, b.mvA.id, 1);
      await setzeGroesse(id, 49);
      await lade("Eins");
      await setzeGroesse(id, 50);
      const f = await fehlerVon(lade("Zwei"));
      expect(f).toMatchObject({ aktion: "eingang-voll", feld: "datei", message: expect.stringMatching(/Speicher für neue Dateien ist gerade voll.*Vermieter/) });
      expect(await db.interessentUnterlage.count()).toBe(1);
      expect(await vermerke()).toMatchObject([{ aktion: "eingang-voll", kanal: "SYSTEM", objektArt: "Interessent", objektId: interessent }]);

      const { sha256: hash } = await db.schadenFoto.findFirstOrThrow({ where: { schadenId: id } });
      await writeFile(join(mieter, "eingang", hash), "kein Foto");
      expect(await uebernimmEingang(mieter)).toEqual({ uebernommen: 1, abgelehnt: 1 });
      await lade("Zwei");
    });

    it("Nachweise: Grenze je Interessent", async () => {
      const a = n.admin.sitzung;
      const { w1 } = await interessentenBestand(a);
      const token = await linkFuer(a, await neuerInteressent(a, w1.id, "AUSGEWAEHLT"), "ENTSCHEIDUNG");
      const lade = (titel: string) => imMieterImage(() => interessenten.ladeNachweisHoch(token, "x", "EINKOMMEN", [quelle(new Uint8Array(testPdf(titel)), "a.pdf")]));
      await lade("Eins");
      await db.interessentUnterlage.updateMany({ data: { groesse: 100 * MB } });
      expect(await fehlerVon(lade("Zwei"))).toMatchObject({ aktion: "eingang-absender-voll" });
      await db.interessentUnterlage.updateMany({ data: { imEingang: false } });
      await lade("Zwei");
    });

    it("Hinweis für Administratoren: einer für alle Versuche, bleibt, solange etwas wartet, und geht danach von selbst", async () => {
      const b = await annaMitZugang();
      const { id } = await melde(b.anna, b.mvA.id, 1);
      await setzeGroesse(id, 100);
      await fuehreErinnerungslaufAus({ ohneVersand: true });
      expect(await hinweise()).toEqual([]);
      for (let i = 0; i < 3; i++) await fehlerVon(melde(b.anna, b.mvA.id, 2));
      expect(await vermerke()).toMatchObject([{ aktion: "eingang-absender-voll", objektArt: "User", objektId: b.anna.nutzer.id, details: { mietverhaeltnisId: b.mvA.id } }]);
      const jetzt = Date.now();
      const lauf = (tage: number) => fuehreErinnerungslaufAus({ ohneVersand: true, jetzt: new Date(jetzt + tage * 24 * STUNDE) });
      await lauf(0);
      await lauf(0);
      expect(await hinweise()).toMatchObject([{ nutzerId: n.admin.id, erledigtAm: null }]);
      const text = (await listeMeineErinnerungen(n.admin.sitzung)).find((h) => h.anlass === "mieter-eingang-voll");
      expect(text).toMatchObject({ titel: "Dateien von Mietern wurden abgelehnt", ziel: "/einstellungen/mieter-adresse#eingang" });
      expect((await holeMieterAdresse(n.admin.sitzung)).eingang).toMatchObject({ dateien: 1, bytes: 100 * MB, abgelehntAm: expect.any(Date) });

      // Ein neuer Versuch am nächsten Tag führt denselben Hinweis nach.
      await db.auditLog.updateMany({ where: { aktion: "eingang-absender-voll" }, data: { zeitpunkt: new Date(jetzt - 24 * STUNDE) } });
      await fehlerVon(melde(b.anna, b.mvA.id, 2));
      expect(await vermerke()).toHaveLength(2);
      await lauf(0);
      expect(await hinweise()).toHaveLength(1);

      await lauf(3);
      expect(await hinweise()).toMatchObject([{ erledigtAm: null }]);
      await gleicheMieterDateienAb(mieter);
      await lauf(3);
      expect(await hinweise()).toMatchObject([{ erledigtAm: expect.any(Date) }]);
    });

    it("gilt nur im Mieter-Image, nicht in der Verwaltung", async () => {
      const b = await annaMitZugang();
      const { id } = await melde(b.anna, b.mvA.id, 1);
      await setzeGroesse(id, 2000);
      await schaeden.meldeSchaden(b.anna, b.mvA.id, { titel: "Tür", beschreibung: "Klemmt", raum: "Flur", dringlichkeit: "NORMAL" }, [quelle(testPng(80, 40), "a.png")]);
    });
  });

  it("Anstoß: einmal zu Beginn, danach nur nach einem neuen Eintrag im AuditLog", async () => {
    const anstoss = macheAnstoss();
    expect([await anstoss(), await anstoss()]).toEqual([true, false]);
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    expect([await anstoss(), await anstoss()]).toEqual([true, false]);
    await dokument("Vertrag", { mietverhaeltnisId: b.mvA.id });
    expect([await anstoss(), await anstoss()]).toEqual([true, false]);
  });

  it("ohne Mieter-Image wie bisher: Uploads liegen gleich in der Ablage, die Ordner bleiben leer", async () => {
    const b = await annaMitZugang();
    const { id } = await schaeden.meldeSchaden(b.anna, b.mvA.id, { titel: "Tür", beschreibung: "Klemmt", raum: "Flur", dringlichkeit: "NORMAL" }, [quelle(testPng(80, 40), "a.png")]);
    const foto = await db.schadenFoto.findFirstOrThrow({ where: { schadenId: id } });
    expect(foto.imEingang).toBe(false);
    expect(existsSync(join(basis, "app", "files", foto.sha256.slice(0, 2), foto.sha256))).toBe(true);
    expect((await schaeden.ladeMeinSchadenFoto(b.anna, id, foto.id)).inhalt.length).toBeGreaterThan(0);
    expect((await ladeSchadenFoto(n.admin.sitzung, id, foto.id)).inhalt.length).toBeGreaterThan(0);
    expect([await inhaltVon("eingang"), await inhaltVon("freigabe")]).toEqual([[], []]);
  });
});
