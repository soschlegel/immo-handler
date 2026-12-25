// Datenbank-Tests: Schäden melden im Mieterbereich (Paket „schaeden“) – nur am eigenen, laufenden Mietverhältnis; Fotos nur
// neu kodiert und ohne Metadaten; Begrenzung; der Mieter sieht nichts Internes. Dazu die Foto-Routen mit fremder Id.

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { MAX_ERGAENZUNGEN_JE_TAG, MAX_FOTOS_MELDUNG, MAX_FOTOS_MIETER, MAX_MELDUNGEN_JE_TAG } from "@/lib/schaeden/arten";
import { EingabeFehler, NichtAngemeldetFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler, ZugriffsFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { gleicheAlteKontakteAb } from "@/server/kontakte/zuordnung";
import { riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiPfad } from "@/server/speicher";
import { GET as fotoVerwaltung } from "@/app/api/schaeden/[id]/fotos/[fotoId]/route";
import { GET as fotoMein } from "@/app/api/mein/schaeden/[id]/fotos/[fotoId]/route";
import { aendereDokument, legeDokumentAn } from "./dokumente";
import { legeKontaktAn } from "./kontakte";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { sperreMieterZugang } from "./mieter-zugang";
import * as portal from "./mieterportal-schaeden";
import { aendereSchaden, legeSchadenAn } from "./schaeden";
import { legeSchadenBuchungAn, verknuepfeSchadenDokument } from "./schaeden-bezuege";
import { fuegeSchadenFotosHinzu } from "./schaeden-fotos";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));
vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    if (sitzung.akteur.nutzer.rolle === "MIETER") throw new VerbotenFehler();
    return sitzung.akteur;
  },
  verlangeSitzungsAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    return sitzung.akteur;
  },
}));

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const quelle = (inhalt: Uint8Array, name = "bild.jpg") => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const MELDUNG = { titel: "Wasserhahn tropft", beschreibung: "Der Hahn in der Küche tropft.\r\nSeit gestern.", raum: "Küche", dringlichkeit: "BALD" };
const abruf = async (route: unknown, schadenId: string, fotoId: string) =>
  (await (route as (r: Request, k: unknown) => Promise<Response>)(new Request("http://localhost/x"), { params: Promise.resolve({ id: schadenId, fotoId }) })).status;

describe.skipIf(!hatTestDatenbank)("Schäden im Mieterbereich (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-schaeden-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  beforeEach(() => {
    sitzung.akteur = null;
  });

  async function bestand() {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const { akteur: bernd } = await zugangFuer(n.admin.sitzung, b.mieterB.id, "Bernd wohnt gern im Haus");
    return { ...b, anna, bernd };
  }

  it("meldet am eigenen Mietverhältnis; Ort, Weg und Status kommen nie aus der Eingabe", async () => {
    const b = await bestand();
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, {
      ...MELDUNG,
      // Untergeschobene Felder bleiben ohne Wirkung
      wohnungId: b.wohnungB.id,
      mietverhaeltnisId: b.mvB.id,
      status: "ERLEDIGT",
      gemeldetVon: "VERMIETER",
      kostentraeger: "VERMIETER",
      kostenschaetzungCent: 1,
      notiz: "x",
    });
    const x = await db.schaden.findUniqueOrThrow({ where: { id } });
    expect(x).toMatchObject({ wohnungId: b.wohnungA.id, wohnobjektId: null, mietverhaeltnisId: b.mvA.id, status: "GEMELDET", gemeldetVon: "MIETERBEREICH", kostentraeger: "OFFEN", kostenschaetzungCent: null, dringlichkeit: "BALD" });
    expect(x.beschreibung).toBe("Der Hahn in der Küche tropft.\nSeit gestern.");
    expect(await db.auditLog.findFirst({ where: { objektId: id } })).toMatchObject({ aktion: "melden", nutzerId: b.anna.nutzer.id, kanal: "WEB" });
    expect((await portal.listeMeineSchaeden(b.anna, b.mvA.id)).map((s) => s.id)).toEqual([id]);
  });

  it("fremde und unbekannte Ids → 404 in jedem Weg, ohne Eintrag und ohne Datei", async () => {
    const b = await bestand();
    const foto = quelle(testPng(40, 30));
    const { id: fremd } = await portal.meldeSchaden(b.bernd, b.mvB.id, MELDUNG, [foto]);
    const { id: eigen } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const fremdesFoto = await db.schadenFoto.findFirstOrThrow({ where: { schadenId: fremd } });
    const vorher = [await db.schaden.count(), await db.schadenVerlauf.count(), await db.schadenFoto.count(), await db.auditLog.count()];
    const gelesen = vi.fn(foto.lese);
    for (const p of [
      () => portal.meldeSchaden(b.anna, b.mvB.id, MELDUNG, [{ ...foto, lese: gelesen }]),
      () => portal.meldeSchaden(b.anna, "gibt-es-nicht", MELDUNG),
      () => portal.ergaenzeSchaden(b.anna, b.mvB.id, fremd, { text: "x" }),
      () => portal.ergaenzeSchaden(b.anna, b.mvA.id, fremd, { text: "x" }, [{ ...foto, lese: gelesen }]),
      () => portal.ergaenzeSchaden(b.anna, b.mvA.id, "gibt-es-nicht", { text: "x" }),
      () => portal.listeMeineSchaeden(b.anna, b.mvB.id),
      () => portal.darfSchadenMelden(b.anna, b.mvB.id),
      () => portal.holeMeinenSchaden(b.anna, b.mvB.id, fremd),
      () => portal.holeMeinenSchaden(b.anna, b.mvA.id, fremd),
      () => portal.ladeMeinSchadenFoto(b.anna, fremd, fremdesFoto.id),
      () => portal.ladeMeinSchadenFoto(b.anna, eigen, fremdesFoto.id),
    ]) {
      expect(await fehlerVon(p())).toBeInstanceOf(NichtGefundenFehler);
    }
    expect(gelesen).not.toHaveBeenCalled();
    expect([await db.schaden.count(), await db.schadenVerlauf.count(), await db.schadenFoto.count(), await db.auditLog.count()]).toEqual(vorher);
  });

  it("nur Mieter über die Web-Sitzung: Verwaltung und Keys → 403, gesperrter Zugang → 404", async () => {
    const b = await bestand();
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const key: Akteur = { art: "key", nutzer: b.anna.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    for (const a of [n.admin.sitzung, n.editor.sitzung, key]) {
      expect(await fehlerVon(portal.meldeSchaden(a, b.mvA.id, MELDUNG))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(portal.holeMeinenSchaden(a, b.mvA.id, id))).toBeInstanceOf(VerbotenFehler);
    }
    await sperreMieterZugang(n.admin.sitzung, b.mieterA.id);
    expect(await fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(portal.holeMeinenSchaden(b.anna, b.mvA.id, id))).toBeInstanceOf(NichtGefundenFehler);
  });

  it("nur solange das Mietverhältnis läuft: nach dem Ende und vor dem Beginn kein Melden und Ergänzen, Lesen bleibt", async () => {
    const b = await bestand();
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: heute() } });
    expect(await portal.darfSchadenMelden(b.anna, b.mvA.id)).toBe(true); // der letzte Tag zählt mit
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: plusTage(heute(), -1) } });
    expect(await portal.darfSchadenMelden(b.anna, b.mvA.id)).toBe(false);
    expect(await fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG))).toMatchObject({ message: portal.MELDUNG_NICHT_AKTUELL });
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "x" }))).toMatchObject({ message: portal.MELDUNG_NICHT_AKTUELL });
    expect((await portal.holeMeinenSchaden(b.anna, b.mvA.id, id)).titel).toBe(MELDUNG.titel);
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { beginn: plusTage(heute(), 5), ende: null } });
    expect(await portal.darfSchadenMelden(b.anna, b.mvA.id)).toBe(false);
  });

  it("Fotos: neu kodiertes JPEG ohne Ort und Gerät, eigener Dateiname; Typ zählt am Inhalt, nicht am Namen", async () => {
    const b = await bestand();
    const mitGps = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#cc3344" } })
      .withExif({ IFD0: { Make: "GeheimKamera", Model: "Geraet-4711" }, IFD3: { GPSLatitude: "52/1 31/1 0/1", GPSLatitudeRef: "N" } })
      .jpeg()
      .toBuffer();
    expect(mitGps.includes("GeheimKamera")).toBe(true);
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG, [quelle(mitGps, "../../Anna zu Hause.exe"), quelle(testPng(30, 30), "x")]);
    const fotos = await db.schadenFoto.findMany({ where: { schadenId: id }, orderBy: { reihenfolge: "asc" } });
    expect(fotos.map((f) => [f.dateiname, f.mimeTyp, f.vomMieter])).toEqual([["foto-1.jpg", "image/jpeg", true], ["foto-2.jpg", "image/jpeg", true]]);
    for (const f of fotos) {
      const datei = await readFile(dateiPfad(f.sha256));
      const meta = await sharp(datei).metadata();
      expect([meta.format, meta.exif, meta.xmp, meta.iptc]).toEqual(["jpeg", undefined, undefined, undefined]);
      expect(datei.includes("GeheimKamera")).toBe(false);
    }
    expect((await portal.holeMeinenSchaden(b.anna, b.mvA.id, id)).fotos).toHaveLength(2);
  });

  it("lehnt andere Inhalte, zu viele Bildpunkte, zu viele und zu große Fotos ab – ohne Meldung und ohne Datei", async () => {
    const b = await bestand();
    const gut = quelle(testPng(20, 20));
    const text = (t: string) => quelle(new TextEncoder().encode(t), "foto.jpg");
    const zuGross = { name: "a.jpg", groesse: 26 * 1024 * 1024, lese: vi.fn() };
    for (const fotos of [
      [text("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")],
      [text("<html></html>")],
      [quelle(testPdf("x"), "foto.jpg")],
      [gut, quelle(riesenPng(), "bombe.png")],
      [quelle(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), "kaputt.jpg")],
      Array.from({ length: MAX_FOTOS_MELDUNG + 1 }, () => gut),
      [zuGross],
    ]) {
      const e = await fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG, fotos));
      expect(e).toBeInstanceOf(EingabeFehler);
      expect((e as EingabeFehler).feldFehler).toHaveProperty("fotos");
    }
    expect(zuGross.lese).not.toHaveBeenCalled();
    expect([await db.schaden.count(), await db.schadenFoto.count()]).toEqual([0, 0]);
    expect(await fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, { titel: "", beschreibung: "" }))).toMatchObject({ feldFehler: { titel: expect.any(String), beschreibung: expect.any(String) } });
  });

  it("Begrenzung je Mietverhältnis und Tag, auch bei gleichzeitigen Anfragen; andere Mietverhältnisse bleiben frei", async () => {
    const b = await bestand();
    const ergebnisse = await Promise.all(Array.from({ length: MAX_MELDUNGEN_JE_TAG + 3 }, () => fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG))));
    expect(ergebnisse.filter((e) => e === null)).toHaveLength(MAX_MELDUNGEN_JE_TAG);
    expect(ergebnisse.filter((e) => e instanceof ZuVieleAnfragenFehler)).toHaveLength(3);
    // Schäden, die die Verwaltung erfasst, zählen nicht; ein anderes Mietverhältnis auch nicht
    await portal.meldeSchaden(b.bernd, b.mvB.id, MELDUNG);
    const foto = { ...quelle(testPng(10, 10)), lese: vi.fn() };
    expect(await fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG, [foto]))).toBeInstanceOf(ZuVieleAnfragenFehler);
    expect(foto.lese).not.toHaveBeenCalled();
    await db.schaden.updateMany({ where: { mietverhaeltnisId: b.mvA.id }, data: { erstelltAm: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    expect(await fehlerVon(portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG))).toBeNull();
  });

  it("der Mieter sieht Status, Mitteilungen und den Termin, aber nichts Internes", async () => {
    const b = await bestand();
    const ed = n.editor.sitzung;
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG, [quelle(testPng(20, 20))]);
    const handwerker = await legeKontaktAn(ed, { rolle: "HANDWERKER", firma: "GEHEIM Sanitär", telefon: "GEHEIM 0123", wohnobjektId: b.objekt.id });
    let x = await aendereSchaden(ed, id, 1, { verlauf: { status: "IN_PRUEFUNG", notiz: "GEHEIM intern", mitteilung: "Wir sehen uns das an." } });
    x = await aendereSchaden(ed, id, x.version, { verlauf: { notiz: "GEHEIM nur Notiz" } });
    await aendereSchaden(ed, id, x.version, {
      vorgang: { kontaktId: handwerker.id, beauftragtAm: "2030-01-02", terminAm: "2030-01-10", terminVon: "08:00", terminBis: "10:00", kostenschaetzung: "4711" },
      kostentraeger: { kostentraeger: "MIETER", kostentraegerNotiz: "GEHEIM", forderung: "4712", forderungNotiz: "GEHEIM" },
      versicherung: { versicherungStatus: "GEMELDET", versicherungName: "GEHEIM Versicherung", schadennummer: "GEHEIM-1" },
    });
    await legeSchadenBuchungAn(ed, id, { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "4713", datum: "2024-02-01", beschreibung: "GEHEIM" }, null);
    const dok = await legeDokumentAn(ed, { titel: "GEHEIM Rechnung", kategorie: "RECHNUNG", mietverhaeltnisId: b.mvA.id }, { name: "r.pdf", inhalt: testPdf("x") });
    await verknuepfeSchadenDokument(ed, id, dok.id, { rolle: "RECHNUNG" });
    await fuegeSchadenFotosHinzu(ed, id, [quelle(testPng(25, 20, [1, 2, 3]))]);

    const s = await portal.holeMeinenSchaden(b.anna, b.mvA.id, id);
    const roh = JSON.stringify([s, await portal.listeMeineSchaeden(b.anna, b.mvA.id)]);
    expect(roh).not.toMatch(/GEHEIM|471[1-3]|notiz|kosten|kontakt|handwerker|beauftragt|versicherung|forderung|nutzer|editor|dringlich/i);
    expect(Object.keys(s).sort()).toEqual(["beschreibung", "dokumente", "fotos", "gemeldetAm", "id", "neuBis", "raum", "status", "terminAm", "terminBis", "terminVon", "titel", "verlauf"]);
    expect(s).toMatchObject({ terminAm: new Date("2030-01-10"), terminVon: "08:00", terminBis: "10:00" });
    expect(s).toMatchObject({ status: "IN_PRUEFUNG", titel: MELDUNG.titel, dokumente: [] });
    expect(s.fotos).toHaveLength(1);
    expect(s.verlauf.map((v) => [v.nachStatus, v.mitteilung])).toEqual([["GEMELDET", null], ["IN_PRUEFUNG", "Wir sehen uns das an."]]);

    // Ausdrücklich für Mieter freigegeben: erscheint, auch am eigenen Mietverhältnis; ein anderer Mieter sieht es nie
    await aendereDokument(ed, dok.id, dok.version, { titel: "Bericht", kategorie: "RECHNUNG", fuerMieter: "ja" });
    expect((await portal.holeMeinenSchaden(b.anna, b.mvA.id, id)).dokumente.map((d) => d.titel)).toEqual(["Bericht"]);

    // Ein von der Verwaltung erfasster Schaden erscheint nicht, auch nicht mit seinem Mietverhältnis
    const intern = await legeSchadenAn(ed, { titel: "GEHEIM", wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id });
    expect(await fehlerVon(portal.holeMeinenSchaden(b.anna, b.mvA.id, intern.id))).toBeInstanceOf(NichtGefundenFehler);
    expect(await portal.listeMeineSchaeden(b.anna, b.mvA.id)).toHaveLength(1);
  });

  it("„Neues“: bei Status, Mitteilung und Termin (auch per Key), je Konto bis zum Öffnen; nicht bei Internem", async () => {
    const b = await bestand();
    const ed = n.editor.sitzung;
    const key: Akteur = { art: "key", nutzer: ed.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    // Mitmieterin mit eigenem Zugang am selben Mietverhältnis
    const mit = await db.mieter.create({ data: { mietverhaeltnisId: b.mvA.id, name: "Mia Mitmieterin", email: "mia@example.com" } });
    const { akteur: mia } = await zugangFuer(n.admin.sitzung, mit.id, "Mia wohnt gern im Haus");
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const neu = async (a: Akteur) => (await portal.listeMeineSchaeden(a, b.mvA.id))[0].neu;
    const oeffne = async (a: Akteur) => {
      const { neuBis } = await portal.holeMeinenSchaden(a, b.mvA.id, id);
      if (neuBis) await portal.merkeSchadenGesehen(a, b.mvA.id, id, neuBis.toISOString());
    };
    let version = 1;
    const aendere = async (a: Akteur, teile: Parameters<typeof aendereSchaden>[3]) => {
      version = (await aendereSchaden(a, id, version, teile)).version;
    };
    expect(await neu(b.anna)).toBe(false);
    // Internes: kein Hinweis
    await aendere(ed, { verlauf: { notiz: "intern" }, kostentraeger: { kostentraeger: "VERMIETER" }, vorgang: { beauftragtAm: "2030-01-01" } });
    await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "Noch etwas" });
    expect(await neu(b.anna)).toBe(false);

    const vorgang = { beauftragtAm: "2030-01-01", terminAm: "2030-01-10", terminVon: "08:00" };
    const schritte: [string, () => Promise<void>][] = [
      ["Status per Key", () => aendere(key, { verlauf: { status: "IN_PRUEFUNG" } })],
      ["Mitteilung", () => aendere(ed, { verlauf: { mitteilung: "Wir melden uns." } })],
      ["Termin per Key", () => aendere(key, { vorgang })],
      ["Zeitfenster geändert", () => aendere(ed, { vorgang: { ...vorgang, terminVon: "09:00" } })],
    ];
    for (const [was, schritt] of schritte) {
      await schritt();
      expect([was, await neu(b.anna), await neu(mia)]).toEqual([was, true, true]);
      expect(await portal.mietverhaeltnisseMitNeuem(b.anna)).toEqual(new Map([[b.mvA.id, [{ id, titel: MELDUNG.titel, gemeldetAm: heute() }]]]));
      await oeffne(b.anna);
      expect([was, await neu(b.anna), await neu(mia)]).toEqual([was, false, true]);
      await oeffne(mia);
      expect(await neu(mia)).toBe(false);
    }
    // derselbe Termin noch einmal gespeichert: nichts Neues
    await aendere(ed, { vorgang: { ...vorgang, terminVon: "09:00", kostenschaetzung: "80" } });
    expect(await neu(b.anna)).toBe(false);
    expect((await portal.mietverhaeltnisseMitNeuem(b.anna)).size).toBe(0);

    // Kommt während des Lesens etwas dazu, bleibt es neu; ein Zeitpunkt in der Zukunft hebt nichts im Voraus auf
    const gezeigt = async () => (await db.schaden.findUniqueOrThrow({ where: { id } })).neuesFuerMieterAm!.toISOString();
    await aendere(ed, { verlauf: { mitteilung: "Eins" } });
    const eins = await gezeigt();
    await aendere(ed, { verlauf: { mitteilung: "Zwei" } });
    await portal.merkeSchadenGesehen(b.anna, b.mvA.id, id, eins);
    expect(await neu(b.anna)).toBe(true);
    await portal.merkeSchadenGesehen(b.anna, b.mvA.id, id, "2999-01-01T00:00:00.000Z");
    await portal.merkeSchadenGesehen(b.anna, b.mvA.id, id, eins);
    expect(await neu(b.anna)).toBe(false);
    await aendere(ed, { verlauf: { status: "ERLEDIGT" } });
    expect(await neu(b.anna)).toBe(true);

    // fremd und Verwaltung: kein Weg
    expect(await fehlerVon(portal.merkeSchadenGesehen(b.bernd, b.mvB.id, id, eins))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(portal.merkeSchadenGesehen(b.bernd, b.mvA.id, id, eins))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(portal.mietverhaeltnisseMitNeuem(ed))).toBeInstanceOf(VerbotenFehler);
    expect((await portal.mietverhaeltnisseMitNeuem(b.bernd)).size).toBe(0);
  });

  it("Paket „kontakte“: Handwerker und Termin setzen `vorgangAm`, nur der Termin „Neues“; der Mieter sieht Tag und Zeitfenster, nie den Kontakt", async () => {
    const b = await bestand();
    const admin = n.admin.sitzung;
    const geheim = { rolle: "HANDWERKER", gewerke: ["SANITAER_HEIZUNG"], bevorzugt: true, telefon: "0341 5550199" };
    const allgemein = await legeKontaktAn(admin, { ...geheim, firma: "GEHEIM Allgemein", ort: "allgemein" });
    const amObjekt = await legeKontaktAn(admin, { ...geheim, firma: "GEHEIM Objekt", wohnobjektId: b.objekt.id });
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const stand = () => db.schaden.findUniqueOrThrow({ where: { id } });
    const ansicht = async () => JSON.stringify([await portal.holeMeinenSchaden(b.anna, b.mvA.id, id), await portal.listeMeineSchaeden(b.anna, b.mvA.id)]);
    const nichtsVomKontakt = (text: string) => {
      for (const x of ["GEHEIM", "5550199", "SANITAER", "Sanitär", "bevorzugt", "gewerke", "kontakt", "vorgangAm", allgemein.id, amObjekt.id]) expect(text, x).not.toContain(x);
    };

    // Nur der Kontakt: Vorgang ja, Neues nein
    await aendereSchaden(admin, id, 1, { vorgang: { kontaktId: allgemein.id } });
    const mitKontakt = await stand();
    expect(mitKontakt.vorgangAm).not.toBeNull();
    expect(mitKontakt.neuesFuerMieterAm).toBeNull();
    nichtsVomKontakt(await ansicht());

    // Anderer Kontakt mit Termin: beides
    await aendereSchaden(admin, id, 2, { vorgang: { kontaktId: amObjekt.id, terminAm: "2030-01-10", terminVon: "08:00", terminBis: "10:00" } });
    const mitTermin = await stand();
    expect(mitTermin.vorgangAm!.getTime()).toBeGreaterThan(mitKontakt.vorgangAm!.getTime());
    expect(mitTermin.neuesFuerMieterAm).toEqual(mitTermin.vorgangAm);
    expect(await portal.holeMeinenSchaden(b.anna, b.mvA.id, id)).toMatchObject({ terminVon: "08:00", terminBis: "10:00" });
    nichtsVomKontakt(await ansicht());

    // Dasselbe noch einmal gespeichert: keine Änderung am Vorgang
    await aendereSchaden(admin, id, 3, { vorgang: { kontaktId: amObjekt.id, terminAm: "2030-01-10", terminVon: "08:00", terminBis: "10:00" } });
    expect(await stand()).toMatchObject({ vorgangAm: mitTermin.vorgangAm, neuesFuerMieterAm: mitTermin.neuesFuerMieterAm });
  });

  it("Paket „kontakte“: Abgleich alter Kontakte und Sofortlauf zum Notfall laufen gleichzeitig, ohne sich zu stören", async () => {
    const b = await bestand();
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, { ...MELDUNG, dringlichkeit: "NOTFALL" });
    const alt = await db.kontakt.create({ data: { rolle: "HAUSMEISTER", name: "Alt", altWohnobjektId: b.objekt.id } });
    await db.schaden.update({ where: { id }, data: { kontaktId: alt.id } });
    const [abgeglichen] = await Promise.all([gleicheAlteKontakteAb(), fuehreErinnerungslaufAus()]);
    expect(abgeglichen).toBe(1);
    expect(await db.kontaktObjekt.count({ where: { kontaktId: alt.id } })).toBe(1);
    expect(await db.erinnerung.count({ where: { anlass: "schaden-notfallmeldung", bezugId: id } })).toBeGreaterThan(0);
    // Der Abgleich legt keinen Job an und nimmt keinen weg: Der Sofortlauf wartet weiter in der Warteschlange
    expect(await db.job.count({ where: { typ: "erinnerungen", status: "OFFEN" } })).toBe(1);
  });

  it(`Grenze ${MAX_FOTOS_MIETER} Fotos des Mieters je Meldung über Ergänzungen, ohne Reste; Fotos der Verwaltung zählen nicht mit`, async () => {
    const b = await bestand();
    let farbe = 0;
    const fotos = (anzahl: number) => Array.from({ length: anzahl }, () => quelle(testPng(20, 20, [(farbe += 7) % 256, farbe % 199, 40])));
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG, fotos(MAX_FOTOS_MELDUNG));
    await fuegeSchadenFotosHinzu(n.editor.sitzung, id, fotos(2));
    for (let n = 2 * MAX_FOTOS_MELDUNG; n < MAX_FOTOS_MIETER; n += MAX_FOTOS_MELDUNG) await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, {}, fotos(MAX_FOTOS_MELDUNG));
    await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, {}, fotos(MAX_FOTOS_MELDUNG - 1));
    const vorher = [await db.schadenFoto.count({ where: { schadenId: id, vomMieter: true } }), await db.schadenVerlauf.count({ where: { schadenId: id } })];
    expect(vorher[0]).toBe(MAX_FOTOS_MIETER - 1);
    const e = await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "zwei zu viel" }, fotos(2)));
    expect(e).toBeInstanceOf(ZugriffsFehler);
    expect((e as Error).message).toContain(String(MAX_FOTOS_MIETER));
    expect([await db.schadenFoto.count({ where: { schadenId: id, vomMieter: true } }), await db.schadenVerlauf.count({ where: { schadenId: id } })]).toEqual(vorher);
    await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, {}, fotos(1));
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, {}, fotos(1)))).toBeInstanceOf(ZugriffsFehler);
    expect((await portal.holeMeinenSchaden(b.anna, b.mvA.id, id)).fotos).toHaveLength(MAX_FOTOS_MIETER);
    // Text allein geht weiter
    await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "Nur Text" });
  });

  it(`Grenze ${MAX_ERGAENZUNGEN_JE_TAG} Ergänzungen je Tag und Mietverhältnis, auch gleichzeitig und über mehrere Meldungen`, async () => {
    const b = await bestand();
    const eins = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const zwei = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const ergaenze = (id: string, i: number) => fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: `Nr. ${i}` }));
    const e = await Promise.all(Array.from({ length: MAX_ERGAENZUNGEN_JE_TAG + 3 }, (_, i) => ergaenze(i % 2 ? eins.id : zwei.id, i)));
    expect(e.filter((x) => x === null)).toHaveLength(MAX_ERGAENZUNGEN_JE_TAG);
    expect(e.filter((x) => x !== null).every((x) => x instanceof ZuVieleAnfragenFehler)).toBe(true);
    // vor dem Lesen der Fotos abgelehnt; andere Mietverhältnisse und neue Meldungen sind nicht betroffen
    const foto = quelle(testPng(20, 20));
    const gelesen = vi.fn(foto.lese);
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, eins.id, {}, [{ ...foto, lese: gelesen }]))).toBeInstanceOf(ZuVieleAnfragenFehler);
    expect(gelesen).not.toHaveBeenCalled();
    const { id: fremd } = await portal.meldeSchaden(b.bernd, b.mvB.id, MELDUNG);
    await portal.ergaenzeSchaden(b.bernd, b.mvB.id, fremd, { text: "geht" });
    await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    // nach 24 Stunden wieder frei
    await db.schadenVerlauf.updateMany({ data: { erstelltAm: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    expect(await ergaenze(eins.id, 99)).toBeNull();
  });

  it("Ergänzung: fügt nur an, ändert nichts am Bisherigen, nicht nach dem Abschluss und nicht leer", async () => {
    const b = await bestand();
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG);
    const vorher = await db.schaden.findUniqueOrThrow({ where: { id } });
    await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "Jetzt läuft es stärker.", titel: "anders", status: "ERLEDIGT" }, [quelle(testPng(20, 20))]);
    const nachher = await db.schaden.findUniqueOrThrow({ where: { id } });
    expect({ ...nachher, bewegtAm: 0, geaendertAm: 0 }).toEqual({ ...vorher, bewegtAm: 0, geaendertAm: 0 });
    expect((await portal.holeMeinenSchaden(b.anna, b.mvA.id, id)).verlauf.at(-1)).toMatchObject({ ergaenzung: "Jetzt läuft es stärker.", fotos: 1, nachStatus: null });
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: " " }))).toBeInstanceOf(EingabeFehler);
    // Datei-Feld ohne Auswahl (leere Datei „blob“ aus der Server Action): Text allein genügt; eine leere Datei mit Namen fällt auf
    await portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "Nur Text" }, [quelle(new Uint8Array(), "blob")]);
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "x" }, [quelle(new Uint8Array(), "leer.jpg")]))).toMatchObject({ feldFehler: { fotos: expect.any(String) } });
    await aendereSchaden(n.editor.sitzung, id, vorher.version, { verlauf: { status: "ERLEDIGT" } });
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "x" }))).toMatchObject({ message: portal.MELDUNG_ABGESCHLOSSEN });
    expect(await fehlerVon(portal.ergaenzeSchaden(b.anna, b.mvA.id, id, { text: "x" }))).toBeInstanceOf(RegelFehler);
  });

  it("Foto-Routen: eigenes Foto 200, fremdes und Fotos der Verwaltung 404, Verwaltungs-Route für Mieter 403, ohne Sitzung 401", async () => {
    const b = await bestand();
    const { id } = await portal.meldeSchaden(b.anna, b.mvA.id, MELDUNG, [quelle(testPng(20, 20))]);
    await fuegeSchadenFotosHinzu(n.editor.sitzung, id, [quelle(testPng(20, 25))]);
    const [eigenes, verwaltung] = await db.schadenFoto.findMany({ where: { schadenId: id }, orderBy: { reihenfolge: "asc" } });
    expect(await abruf(fotoMein, id, eigenes.id)).toBe(401);
    sitzung.akteur = b.anna;
    expect(await abruf(fotoMein, id, eigenes.id)).toBe(200);
    expect(await abruf(fotoMein, id, verwaltung.id)).toBe(404);
    expect(await abruf(fotoVerwaltung, id, eigenes.id)).toBe(403);
    sitzung.akteur = b.bernd;
    expect(await abruf(fotoMein, id, eigenes.id)).toBe(404);
    sitzung.akteur = n.viewer.sitzung;
    expect(await abruf(fotoVerwaltung, id, verwaltung.id)).toBe(200);
    expect(await abruf(fotoMein, id, eigenes.id)).toBe(403);
  });
});
