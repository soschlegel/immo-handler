// Datenbank-Test (Paket „unterschrift“): Bild hinterlegen, ersetzen, löschen (Rechte, Vorschau, Ablage, Protokoll), Wahl und Einsetzen in
// Schreiben, und dass Keys, REST und MCP weder ein Schreiben mit Bild erzeugen noch an das Bild kommen. Erfundene Daten.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as mcp from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as unter from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { datumZuEingabe, formatiereDatum, heute, plusTage } from "@/lib/datum";
import type { Angaben } from "@/lib/mietvertrag/angaben";
import { MELDUNG_KI_UNTERSCHRIFT } from "@/lib/ki-grundlage";
import { testUnterschrift } from "@/lib/unterschrift/test-hilfe";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { kiAuswertung } from "@/server/jobs/arten/dokumente";
import { setzeKiAufruf } from "@/server/ki/aufruf";
import { grossesFoto, lesePdf, riesenPng } from "@/server/pdf/test-hilfe";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { ladeDokumentDatei } from "./dokumente";
import { setzeEigentumsanteile } from "./eigentum";
import { loescheEigentuemer } from "./eigentuemer";
import { sendeDokumentAnKi } from "./dokument-ki";
import { erzeugeMietangebot, erzeugeVertragsentwurf, ladeInteressentSchreiben } from "./interessenten-schreiben";
import { interessentenBestand, neuerInteressent, version as interessentVersion } from "./interessenten-test-hilfe";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { rechneKautionAb } from "./kaution-abrechnung";
import { erstelleMahnschreiben } from "./mahnwesen";
import { erzeugeHandwerkerauftrag, erzeugeTerminankuendigung } from "./schaeden-schreiben";
import { holeMailStand } from "./mail-listen";
import { aendereMietvertragsentwurf, erzeugeMietvertrag, holeMietvertragsentwurf, legeMietvertragsentwurfAn } from "./mietvertraege";
import { beginneNeuvermietung } from "./neuvermietungen";
import { bauePruefbestand, ernaAkteur, type Pruefbestand } from "./sicht-test-hilfe";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { einsetzerAusFormular, einsetzerAusWerten, holeUnterschriftWahl, MELDUNG_ART, MELDUNG_VERMIETER, unterschriftEinsetzer } from "./unterschrift-einsetzen";
import { holeUnterschriftsbild, loescheUnterschriftsbild, setzeUnterschriftVorgaben, speichereUnterschriftsbild, zeigeUnterschriftVorschau } from "./unterschriftsbild";
import { ladeVertragsakte } from "./vertragsakte";
import { erzeugeAuszugsbestaetigung, erzeugeWohnungsgeberbestaetigung } from "./wohnungsgeber";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e);
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
const BASIS = "http://localhost/api/v1";

async function foto(o: Parameters<typeof testUnterschrift>[0] = {}) {
  const t = testUnterschrift(o);
  return new Uint8Array(await sharp(Buffer.from(t.daten.buffer), { raw: { width: t.breite, height: t.hoehe, channels: 4 } }).removeAlpha().withExif({ IFD0: { Make: "GeheimeKamera" } }).jpeg({ quality: 92 }).toBuffer());
}

async function bilderIm(pdf: Buffer): Promise<number> {
  const seiten = (await PDFDocument.load(pdf)).getPages();
  return seiten.reduce((n, s) => n + (s.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)?.keys().length ?? 0), 0);
}

describe.skipIf(!hatTestDatenbank)("Unterschriftsbild (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  let ablage = "";
  const vorher = process.env.DATA_DIR;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-unterschrift-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    if (vorher === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = vorher;
    await rm(ablage, { recursive: true, force: true });
  });

  afterEach(() => setzeKiAufruf(null));

  const hinterlege = async (a: Akteur, id: string, version: number, datei: Uint8Array, ohneHintergrund = true) => {
    const v = await zeigeUnterschriftVorschau(a, id, { datei, ohneHintergrund });
    await speichereUnterschriftsbild(a, id, version, { datei, ohneHintergrund, gezeigt: v.gezeigt });
    return v;
  };
  const zeile = (id: string) => db.unterschriftsbild.findUniqueOrThrow({ where: { eigentuemerId: id } });
  const pdfVon = async (dokumentId: string) => leseAbgelegteDatei((await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } })).sha256);
  const mitBild = (a: Akteur, b: Pruefbestand) => unterschriftEinsetzer(a, { einsetzen: true, eigentuemerId: b.eigen.E.id });

  it("hinterlegen, ersetzen, Vorgaben, löschen: ohne Metadaten und Papier, nur wie gezeigt, mit Protokoll und aufgeräumter Ablage", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const id = b.eigen.E.id;
    const erna = () => ernaAkteur(b.ernaId);
    expect(await holeUnterschriftsbild(erna(), id)).toEqual({ hinterlegt: false });
    const datei = await foto();
    expect(Buffer.from(datei).includes("GeheimeKamera")).toBe(true);

    // Speichern ohne oder mit anderer Vorschau geht nicht
    expect(await fehlerVon(speichereUnterschriftsbild(erna(), id, 0, { datei, ohneHintergrund: true, gezeigt: "" }))).toBeInstanceOf(EingabeFehler);
    const mitPapier = await zeigeUnterschriftVorschau(erna(), id, { datei, ohneHintergrund: false });
    expect(await fehlerVon(speichereUnterschriftsbild(erna(), id, 0, { datei, ohneHintergrund: true, gezeigt: mitPapier.gezeigt }))).toBeInstanceOf(EingabeFehler);
    expect(await db.unterschriftsbild.count({ where: { eigentuemerId: id } })).toBe(0);

    const v = await hinterlege(erna(), id, 0, datei);
    const erste = await zeile(id);
    const png = await leseAbgelegteDatei(erste.sha256);
    expect(png.includes("GeheimeKamera")).toBe(false);
    const meta = await sharp(png).metadata();
    expect(meta).toMatchObject({ format: "png", hasAlpha: true, width: erste.breite, height: erste.hoehe });
    expect(v.breite).toBeLessThan(mitPapier.breite); // Rand beschnitten
    expect((await holeUnterschriftsbild(erna(), id)) as object).toMatchObject({ hinterlegt: true, bild: v.bild, vorgaben: [], version: 1 });

    // Vorgaben: nur erlaubte Schreiben; Ersetzen behält sie; alte Version → Konflikt
    expect(await fehlerVon(setzeUnterschriftVorgaben(erna(), id, 1, { vorgaben: [{ wert: "MIETVERTRAG" }] }))).toBeInstanceOf(EingabeFehler);
    await setzeUnterschriftVorgaben(erna(), id, 1, { vorgaben: [{ wert: "MAHNUNG" }, { wert: "ZAHLUNGSERINNERUNG" }] });
    expect(await fehlerVon(hinterlege(erna(), id, 1, datei))).toBeInstanceOf(KonfliktFehler);
    expect(await dateiVorhanden(erste.sha256)).toBe(true); // das Bild vor dem Konflikt bleibt
    await hinterlege(n.admin.sitzung, id, 2, datei, false);
    const zweite = await zeile(id);
    expect(zweite).toMatchObject({ version: 3, vorgaben: ["ZAHLUNGSERINNERUNG", "MAHNUNG"] });
    expect(await dateiVorhanden(erste.sha256)).toBe(false);

    await loescheUnterschriftsbild(erna(), id);
    expect(await dateiVorhanden(zweite.sha256)).toBe(false);
    expect(await fehlerVon(loescheUnterschriftsbild(erna(), id))).toBeInstanceOf(NichtGefundenFehler);
    const audit = await db.auditLog.findMany({ where: { objektArt: "Unterschriftsbild", objektId: id }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => a.aktion)).toEqual(["anlegen", "aendern", "aendern", "loeschen"]);
    expect(JSON.stringify(audit)).not.toMatch(new RegExp(`${erste.sha256}|${zweite.sha256}|base64`));
  });

  it("nimmt ein Foto über 10 MB an und verkleinert es (Paket „kleinkram“)", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const datei = await grossesFoto(6);
    expect(datei.length).toBeGreaterThan(10 * 1024 * 1024);
    const v = await zeigeUnterschriftVorschau(n.admin.sitzung, b.eigen.E.id, { datei, ohneHintergrund: false });
    expect(v).toMatchObject({ breite: 600, hoehe: 900 });
  });

  it("lehnt Ungeeignetes mit Meldung am Feld ab", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const zeige = (datei: Uint8Array | null) => fehlerVon(zeigeUnterschriftVorschau(n.admin.sitzung, b.eigen.E.id, { datei, ohneHintergrund: true }));
    const faelle: [Uint8Array | null, RegExp][] = [
      [null, /auswählen/],
      [new Uint8Array(25 * 1024 * 1024 + 1), /25 MB/],
      [new TextEncoder().encode("%PDF-1.4"), /PNG oder JPEG/],
      [riesenPng(), /50 Megapixel/],
      [await foto({ leer: true }), /keine Unterschrift/],
      [await foto({ papier: [60, 40], tinte: [250, 250, 250] }), /zu dunkel/],
      [await foto({ breite: 60, hoehe: 40 }), /zu klein/],
    ];
    for (const [datei, text] of faelle) {
      const e = await zeige(datei);
      expect(e).toBeInstanceOf(EingabeFehler);
      expect((e as EingabeFehler).feldFehler.datei).toMatch(text);
    }
  });

  it("Rechte: nur Administratoren und verknüpfte Personen in der Web-Oberfläche; andere sehen weder Karte noch Haken", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const id = b.eigen.E.id;
    const datei = await foto();
    await hinterlege(n.admin.sitzung, id, 0, datei);
    const ort = { wohnungId: b.eigen.w1.id };
    const key: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    for (const a of [n.editor.sitzung, n.viewer.sitzung, key, ernaAkteur(b.ernaId, "key")]) {
      expect(await holeUnterschriftsbild(a, id)).toBeNull();
      expect(await holeUnterschriftWahl(a, ort)).toBeNull();
      for (const p of [
        () => zeigeUnterschriftVorschau(a, id, { datei, ohneHintergrund: true }),
        () => speichereUnterschriftsbild(a, id, 1, { datei, ohneHintergrund: true, gezeigt: "" }),
        () => setzeUnterschriftVorgaben(a, id, 1, {}),
        () => loescheUnterschriftsbild(a, id),
        () => unterschriftEinsetzer(a, { einsetzen: true, eigentuemerId: id })!.lade("MAHNUNG", [{ id }]),
      ]) expect(await fehlerVon(p())).toBeInstanceOf(VerbotenFehler);
    }
    for (const a of [n.admin.sitzung, ernaAkteur(b.ernaId)]) expect(await holeUnterschriftWahl(a, ort)).toEqual({ eigentuemerId: id, name: "Erna Eigen", vertretenDurch: null, vorgaben: [] });
    // Fremder Eigentümer (Erna): 403, nie das Bild
    expect(await fehlerVon(loescheUnterschriftsbild(ernaAkteur(b.ernaId), b.fremd.F.id))).toBeInstanceOf(Error);
    expect(await db.unterschriftsbild.count()).toBe(2);
  });

  it("Haken nur bei genau einem Vermieter mit Bild: nicht bei mehreren, nicht beim Betreiber", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const a = n.admin.sitzung;
    expect(await holeUnterschriftWahl(a, { wohnobjektId: b.eigen.o1.id })).toBeNull(); // noch kein Bild
    await hinterlege(a, b.eigen.E.id, 0, await foto());
    expect(await holeUnterschriftWahl(a, { wohnobjektId: b.eigen.o1.id })).toMatchObject({ eigentuemerId: b.eigen.E.id });
    await setzeEigentumsanteile(a, { wohnungId: b.eigen.w1.id }, "", [{ eigentuemerId: b.eigen.E.id, anteil: "50" }, { eigentuemerId: b.fremd.F.id, anteil: "50" }]);
    expect(await holeUnterschriftWahl(a, { wohnungId: b.eigen.w1.id })).toBeNull();
    // Der Dialog war noch offen: kein Schreiben statt eines ohne Bild
    const dokumente = await db.dokument.count();
    expect(String(await fehlerVon(erstelleMahnschreiben(a, b.eigen.mv1.id, { art: "ERINNERUNG" }, mitBild(a, b))))).toContain("Vermieter dieses Schreibens hat sich geändert");
    expect(await db.dokument.count()).toBe(dokumente);
    await db.eigentumsanteil.deleteMany({ where: { OR: [{ wohnungId: b.eigen.w1.id }, { wohnobjektId: b.eigen.o1.id }] } });
    await db.vermieterangaben.create({ data: { name: "Betreiber GmbH", anschrift: "Weg 9, 12345 Berlin" } });
    expect(await holeUnterschriftWahl(a, { wohnungId: b.eigen.w1.id })).toBeNull();
  });

  it("Schreiben mit Bild: im PDF, Vermerk am Dokument, zwei Einträge im Protokoll; ohne Haken keins", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const erna = () => ernaAkteur(b.ernaId);
    await hinterlege(erna(), b.eigen.E.id, 0, await foto());
    const mv = b.eigen.mv1.id;
    const h = heute();
    const kontakt = await db.kontakt.create({ data: { rolle: "HANDWERKER", name: "Rolf Rohr", fuerAlleObjekte: true } });
    const schaden = await db.schaden.create({ data: { wohnungId: b.eigen.w1.id, mietverhaeltnisId: mv, titel: "Hahn tropft", gemeldetAm: h, kontaktId: kontakt.id, terminAm: plusTage(h, 5) } });
    await db.mietverhaeltnis.update({ where: { id: mv }, data: { ende: plusTage(h, -10), kautionCent: 100_000 } });
    const tag = datumZuEingabe(plusTage(h, -10));

    const wege: [string, (e: ReturnType<typeof mitBild>) => Promise<{ dokumentId: string }>][] = [
      ["Zahlungserinnerung", (e) => erstelleMahnschreiben(erna(), mv, { art: "ERINNERUNG" }, e)],
      ["Bestätigung des Auszugs", (e) => erzeugeAuszugsbestaetigung(erna(), mv, { auszug: tag }, e)],
      ["Auftrag oder Anfrage an einen Handwerker", (e) => erzeugeHandwerkerauftrag(erna(), schaden.id, { beschreibung: "Dichtung tauschen" }, e)],
      ["Terminankündigung an den Mieter", (e) => erzeugeTerminankuendigung(erna(), schaden.id, { anlass: "Hahn tropft" }, e)],
      ["Abrechnung der Mietkaution", (e) => rechneKautionAb(erna(), mv, {}, e)],
    ];
    for (const [name, erzeuge] of wege) {
      const ohne = await erzeuge(undefined);
      expect(await bilderIm(await pdfVon(ohne.dokumentId)), name).toBe(0);
      expect(await db.dokument.findUnique({ where: { id: ohne.dokumentId } }), name).toMatchObject({ mitUnterschriftsbild: false });
      const mit = await erzeuge(mitBild(erna(), b));
      expect(await bilderIm(await pdfVon(mit.dokumentId)), name).toBeGreaterThan(0);
      expect(await db.dokument.findUnique({ where: { id: mit.dokumentId } }), name).toMatchObject({ mitUnterschriftsbild: true });
      const audit = await db.auditLog.findMany({ where: { details: { path: ["dokumentId"], equals: mit.dokumentId }, aktion: { in: ["exportieren", "einsetzen"] } } });
      expect(audit.find((x) => x.aktion === "exportieren")?.details, name).toMatchObject({ unterschriftsbild: true, unterschriftVonEigentuemerId: b.eigen.E.id });
      expect(audit.find((x) => x.aktion === "einsetzen"), name).toMatchObject({ objektArt: "Unterschriftsbild", objektId: b.eigen.E.id, nutzerId: b.ernaId, details: { schreiben: name } });
    }

    // Schriftform: Der Dienst nimmt keinen Einsetzer, ein Feld in der Eingabe bewirkt nichts; der Einsetzer lehnt die Art auch selbst ab.
    const wgb = await erzeugeWohnungsgeberbestaetigung(erna(), mv, { einzug: "2024-01-01", unterschriftsbild: "ja", unterschriftVon: b.eigen.E.id });
    expect(await bilderIm(await pdfVon(wgb.dokumentId))).toBe(0);
    expect(await fehlerVon(mitBild(erna(), b)!.lade("MIETVERTRAG", [{ id: b.eigen.E.id }]))).toBeInstanceOf(RegelFehler);

    // Formular: Haken über alle Werte, das versteckte „nein“ steht vorweg
    const f = new FormData();
    f.append("unterschriftsbild", "nein");
    expect(einsetzerAusFormular(erna(), f)).toBeUndefined();
    f.append("unterschriftsbild", "ja");
    expect(einsetzerAusFormular(erna(), f)).toBeDefined();
    expect(einsetzerAusWerten(erna(), {})).toBeUndefined();

    // Bild gelöscht, während der Dialog offen war: kein Schreiben
    await loescheUnterschriftsbild(erna(), b.eigen.E.id);
    expect(await fehlerVon(erstelleMahnschreiben(erna(), mv, { art: "ERINNERUNG" }, mitBild(erna(), b)))).toBeInstanceOf(NichtGefundenFehler);
  });

  it("Mietvertrag mit Bild: nur unbefristet ohne Staffel und Index, nur mit Erna als einziger Vermieterin; Zustand bleibt „erzeugt“; Datei nicht per Key, nie an eine KI", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const erna = () => ernaAkteur(b.ernaId);
    await hinterlege(erna(), b.eigen.E.id, 0, await foto());
    const mv = b.eigen.mv1.id;
    const entwurf = async (aendern: (a: Angaben) => void = () => {}) => {
      const { id } = await legeMietvertragsentwurfAn(erna(), mv);
      const a = structuredClone((await holeMietvertragsentwurf(erna(), id)).angaben);
      a.mieter = [{ name: "Tom Tinte", geburtsdatum: "", anschrift: "", email: "", telefon: "" }];
      a.vermieter = { ...a.vermieter, anschrift: "Federweg 1, 12345 Musterstadt", vertreter: "" };
      a.mietsache = { ...a.mietsache, wohnflaeche: "50", zimmer: "2", schluessel: [{ art: "Haustür", anzahl: "2" }] };
      a.miete.grundmiete = "500";
      a.betriebskosten.betrag = "100";
      a.kaution.betrag = "1000";
      a.zustand.art = "UNRENOVIERT";
      a.zahlung = { iban: "DE89370400440532013000", inhaber: "Erna Eigen", bank: "", lastschrift: false };
      a.abschluss = { ort: "", datum: "" };
      a.mietzeit.beginn = "2099-02-01";
      aendern(a);
      await aendereMietvertragsentwurf(erna(), id, 1, { angaben: a });
      return id;
    };
    const erzeuge = (id: string, a = erna(), e = mitBild(a, b)) => erzeugeMietvertrag(a, id, 2, {}, e);

    // Abgelehnt: nichts entsteht, der Entwurf bleibt offen
    const vorher = await db.dokument.count();
    const gesperrt: [string, (a: Angaben) => void, string][] = [
      ["Zeitmietvertrag", (a) => (a.mietzeit = { ...a.mietzeit, art: "ZEITMIETVERTRAG", ende: "2101-01-31", grund: "EIGENNUTZUNG", grundText: "Einzug der Tochter" }), MELDUNG_ART],
      ["Staffel", (a) => (a.miete = { ...a.miete, erhoehung: "STAFFEL", staffeln: [{ ab: "2100-02-01", betrag: "520" }] }), MELDUNG_ART],
      ["Index", (a) => (a.miete.erhoehung = "INDEX"), MELDUNG_ART],
      ["anderer Vermieter", (a) => (a.vermieter.name = "Petra Beispiel"), MELDUNG_VERMIETER],
      ["zweiter Vermieter", (a) => (a.weitereVermieter = [{ name: "Petra Beispiel", anschrift: "Ahornweg 1, 12345 Musterstadt" }]), MELDUNG_VERMIETER],
    ];
    for (const [name, aendern, meldung] of gesperrt) {
      const id = await entwurf(aendern);
      const f = await fehlerVon(erzeuge(id));
      expect(f, name).toBeInstanceOf(RegelFehler);
      expect(f!.message, name).toBe(meldung);
      expect((await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id } })).status, name).toBe("ENTWURF");
      if (name === "Index") await erzeugeMietvertrag(erna(), id, 2).then((d) => db.dokument.delete({ where: { id: d.dokumentId } })); // ohne Bild geht es
    }
    expect(await db.dokument.count()).toBe(vorher);
    // Bearbeiter ohne Verknüpfung und Keys: nie; ein Feld in den Optionen bewirkt nichts
    const id = await entwurf();
    expect(await fehlerVon(erzeuge(id, n.editor.sitzung))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(erzeuge(id, ernaAkteur(b.ernaId, "key")))).toBeInstanceOf(VerbotenFehler);

    const { dokumentId } = await erzeuge(id);
    const pdf = await pdfVon(dokumentId);
    expect(await bilderIm(pdf)).toBe(1);
    expect((await lesePdf(pdf)).text.replace(/\s+/g, " ")).toContain(`Ort, Datum (Vermieter): Musterstadt, ${formatiereDatum(heute())}`);
    expect(await db.dokument.findUnique({ where: { id: dokumentId } })).toMatchObject({ mitUnterschriftsbild: true });
    const audit = await db.auditLog.findMany({ where: { details: { path: ["dokumentId"], equals: dokumentId }, aktion: { in: ["erzeugen", "einsetzen"] } } });
    expect(audit.find((x) => x.aktion === "erzeugen")?.details).toMatchObject({ unterschriftsbild: true, unterschriftVonEigentuemerId: b.eigen.E.id });
    expect(audit.find((x) => x.aktion === "einsetzen")).toMatchObject({ objektArt: "Unterschriftsbild", objektId: b.eigen.E.id, details: { schreiben: "Mietvertrag" } });
    expect((await ladeVertragsakte(erna(), mv)).vertraege.find((v) => v.id === id)).toMatchObject({ zustand: "erzeugt", exemplar: null, mitBild: true });

    const ohneFeld = await erzeugeMietvertrag(erna(), await entwurf(), 2, { unterschriftsbild: "ja" } as never);
    expect(await bilderIm(await pdfVon(ohneFeld.dokumentId))).toBe(0);

    // Dieselben Sperren wie bei den anderen Schreiben mit Bild
    const { key } = await neuerKey(n.admin, "WRITE");
    const datei = (d: string) => unter.GET(new Request(`${BASIS}/dokumente/${d}/datei`, { headers: { authorization: `Bearer ${key}` } }), ctx({ art: "dokumente", id: d, unterpfad: "datei" }));
    expect((await datei(dokumentId)).status).toBe(403);
    expect((await datei(ohneFeld.dokumentId)).status).toBe(200);
    const rest = await einzel.GET(new Request(`${BASIS}/mietverhaeltnisse/${mv}`, { headers: { authorization: `Bearer ${key}` } }), ctx({ art: "mietverhaeltnisse", id: mv }));
    expect(rest.status).toBe(200);
    expect(await rest.text()).not.toMatch(/unterschriftsbild|mitBild/i);
    setzeKiAufruf(async () => ({}));
    expect(String(await fehlerVon(sendeDokumentAnKi(n.admin.sitzung, dokumentId)))).toContain(MELDUNG_KI_UNTERSCHRIFT);
    // Als Schreiben an die Mieter per E-Mail sendbar (Knopf; gesendet wird nur aus der Vorschau)
    expect((await holeMailStand(erna(), [dokumentId])).mailbar.has(dokumentId)).toBe(true);
  });

  it("Keys, REST und MCP: kein Schreiben, kein Bild, kein Hinweis darauf; die Datei eines Schreibens mit Bild gibt es nur im Web", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const a = n.admin.sitzung;
    await hinterlege(a, b.eigen.E.id, 0, await foto());
    const hash = (await zeile(b.eigen.E.id)).sha256;
    const mit = await erstelleMahnschreiben(a, b.eigen.mv1.id, { art: "ERINNERUNG" }, mitBild(a, b));
    const ohne = await erstelleMahnschreiben(a, b.eigen.mv1.id, { art: "ERINNERUNG" });
    const { key } = await neuerKey(n.admin, "WRITE");
    const keyAkteur: Akteur = { art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    const anfrage = (pfad: string, init: RequestInit = {}) => new Request(`${BASIS}/${pfad}`, { ...init, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" } });

    // Dienst: Keys erzeugen nie ein Schreiben, auch nicht mit Einsetzer oder Feld
    const anzahl = await db.dokument.count();
    expect(await fehlerVon(erstelleMahnschreiben(keyAkteur, b.eigen.mv1.id, { art: "ERINNERUNG", unterschriftsbild: "ja" }, mitBild(keyAkteur, b)))).toBeInstanceOf(VerbotenFehler);
    const felder = { art: "ERINNERUNG", mietverhaeltnisId: b.eigen.mv1.id, unterschriftsbild: "ja", unterschriftVon: b.eigen.E.id };
    for (const art of ["mahnschreiben", "mieterhoehungen", "kautionen", "eigentuemer", "unterschriftsbilder", "unterschriftsbild"]) {
      expect((await liste.POST(anfrage(art, { method: "POST", body: JSON.stringify(felder) }), ctx({ art }))).status, art).toBeGreaterThanOrEqual(400);
    }
    expect(await db.dokument.count()).toBe(anzahl);

    // REST: keine Antwort nennt Bild oder Hash; die Datei des Schreibens mit Bild ist gesperrt, die andere nicht
    const antworten: string[] = [];
    for (const [art, id] of [["eigentuemer", b.eigen.E.id], ["dokumente", mit.dokumentId], ["wohnungen", b.eigen.w1.id], ["wohnobjekte", b.eigen.o1.id], ["mahnschreiben", mit.id]]) {
      const r = await einzel.GET(anfrage(`${art}/${id}`), ctx({ art, id }));
      expect(r.status, art).toBe(200);
      antworten.push(await r.text());
    }
    for (const art of ["eigentuemer", "dokumente"]) antworten.push(await (await liste.GET(anfrage(art), ctx({ art }))).text());
    expect((await einzel.GET(anfrage(`unterschriftsbild/${b.eigen.E.id}`), ctx({ art: "unterschriftsbild", id: b.eigen.E.id }))).status).toBe(404);
    const datei = (id: string) => unter.GET(anfrage(`dokumente/${id}/datei`), ctx({ art: "dokumente", id, unterpfad: "datei" }));
    const gesperrt = await datei(mit.dokumentId);
    expect(gesperrt.status).toBe(403);
    expect(await gesperrt.text()).toContain("nur in der Web-Oberfläche");
    expect((await datei(ohne.dokumentId)).status).toBe(200);
    expect((await ladeDokumentDatei(a, mit.dokumentId)).inhalt.length).toBeGreaterThan(1000);

    // MCP mit echtem Key: kein Werkzeug dazu, kein Parameter, keine Angabe
    const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
      const r = new Request(input, init);
      return r.method === "POST" ? mcp.POST(r) : r.method === "DELETE" ? mcp.DELETE(r) : mcp.GET(r);
    };
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    expect(JSON.stringify((await client.listTools()).tools)).not.toMatch(/unterschrift(sbild|Von)/i);
    antworten.push(JSON.stringify(await client.callTool({ name: "get_eigentuemer", arguments: { id: b.eigen.E.id } })));
    antworten.push(JSON.stringify(await client.callTool({ name: "get_dokument", arguments: { id: mit.dokumentId } })));
    await client.close();
    for (const t of antworten) {
      expect(t).not.toContain(hash);
      expect(t).not.toMatch(/unterschriftsbild|data:image/i);
    }
  });

  it("Mietangebot mit Bild: Vermerk am Schreiben, zieht beim Übernehmen ans Dokument um; Vertragsentwurf nie; Key nie", async () => {
    const a = n.admin.sitzung;
    const { objekt, w1 } = await interessentenBestand(a);
    const e = await db.eigentuemer.create({ data: { name: "Siegrid Signatur", anschrift: "Federweg 1, 12345 Berlin" } });
    await setzeEigentumsanteile(a, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: e.id, anteil: "100" }]);
    await hinterlege(a, e.id, 0, await foto());
    await setzeUnterschriftVorgaben(a, e.id, 1, { vorgaben: [{ wert: "MIETANGEBOT" }] });
    expect(await holeUnterschriftWahl(a, { wohnungId: w1.id })).toMatchObject({ vorgaben: ["MIETANGEBOT"] });
    await beginneNeuvermietung(a, w1.id, { kaltmiete: "600", kalteNebenkosten: "120", heizkosten: "80", kaution: "1.800", freiAb: "2099-02-01" });
    const id = await neuerInteressent(a, w1.id, "AUSGEWAEHLT");
    const einsetzer = unterschriftEinsetzer(a, { einsetzen: true, eigentuemerId: e.id });

    const ohne = await erzeugeMietangebot(a, id, {});
    expect(await bilderIm((await ladeInteressentSchreiben(a, id, ohne.id)).inhalt)).toBe(0);
    await db.interessentSchreiben.update({ where: { id: ohne.id }, data: { erstelltAm: new Date("2026-01-01") } });
    const mit = await erzeugeMietangebot(a, id, {}, einsetzer);
    expect(await bilderIm((await ladeInteressentSchreiben(a, id, mit.id)).inhalt)).toBeGreaterThan(0);
    const entwurf = await erzeugeVertragsentwurf(a, id, { unterschriftsbild: "ja", unterschriftVon: e.id });
    expect(await bilderIm((await ladeInteressentSchreiben(a, id, entwurf.id)).inhalt)).toBe(0);
    expect(Object.fromEntries((await db.interessentSchreiben.findMany()).map((s) => [s.id, s.mitUnterschriftsbild]))).toEqual({ [ohne.id]: false, [mit.id]: true, [entwurf.id]: false });
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "einsetzen" } });
    expect(audit).toMatchObject({ objektArt: "Unterschriftsbild", objektId: e.id, details: { schreiben: "Mietangebot zur Vorlage", interessentSchreibenId: mit.id } });
    expect(JSON.stringify(audit.details)).not.toContain("Muster");

    // Key: weder erzeugen noch abrufen
    const key: Akteur = { art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    expect(await fehlerVon(erzeugeMietangebot(key, id, { unterschriftsbild: "ja" }, einsetzer))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(ladeInteressentSchreiben(key, id, mit.id))).toBeInstanceOf(VerbotenFehler);

    // Übernehmen: Das Dokument behält den Vermerk und damit die Sperren
    const { gezeigt } = await uebernahmeVorgaben(a, id);
    const { mietverhaeltnisId } = await uebernimmAlsMieter(a, id, await interessentVersion(id), { beginn: "2099-02-01", kaltmiete: "600", mieter: mieterEingabe, mietangebot: "UEBERNEHMEN", gezeigt });
    const dok = await db.dokument.findFirstOrThrow({ where: { mietverhaeltnisId, titel: { startsWith: "Mietangebot" } } });
    expect(dok.mitUnterschriftsbild).toBe(true);
    expect(await fehlerVon(ladeDokumentDatei(key, dok.id))).toBeInstanceOf(VerbotenFehler);
    setzeKiAufruf(async () => ({}));
    expect(String(await fehlerVon(sendeDokumentAnKi(a, dok.id)))).toContain(MELDUNG_KI_UNTERSCHRIFT);
  });

  it("KI: Ein Schreiben mit Bild geht nie hinaus – nicht aus der Oberfläche, nicht über REST, nicht aus einem wartenden Auftrag", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const a = n.admin.sitzung;
    await hinterlege(a, b.eigen.E.id, 0, await foto());
    const mit = (await erstelleMahnschreiben(a, b.eigen.mv1.id, { art: "ERINNERUNG" }, mitBild(a, b))).dokumentId;
    const ohne = (await erstelleMahnschreiben(a, b.eigen.mv1.id, { art: "ERINNERUNG" })).dokumentId;
    let gesendet = 0;
    setzeKiAufruf(async () => {
      gesendet++;
      return {};
    });
    expect(String(await fehlerVon(sendeDokumentAnKi(a, mit)))).toContain(MELDUNG_KI_UNTERSCHRIFT);
    const { key } = await neuerKey(n.admin, "WRITE");
    const ki = (id: string) => unter.POST(new Request(`${BASIS}/dokumente/${id}/ki-auswertung`, { method: "POST", headers: { authorization: `Bearer ${key}` } }), ctx({ art: "dokumente", id, unterpfad: "ki-auswertung" }));
    const abgelehnt = await ki(mit);
    expect(abgelehnt.status).toBeGreaterThanOrEqual(400);
    expect(await abgelehnt.text()).toContain(MELDUNG_KI_UNTERSCHRIFT);
    expect((await ki(ohne)).status).toBeLessThan(300); // ohne Bild wie bisher
    // Worker: auch ein Auftrag, der schon wartet, sendet nichts
    const job = (objekt: string) => ({ nutzlast: { objekt } }) as unknown as Parameters<typeof kiAuswertung.ausfuehren>[0];
    expect(String(await fehlerVon(Promise.resolve(kiAuswertung.ausfuehren(job(mit)))))).toContain(MELDUNG_KI_UNTERSCHRIFT);
    expect(gesendet).toBe(0);
    await fehlerVon(Promise.resolve(kiAuswertung.ausfuehren(job(ohne))));
    expect(gesendet).toBe(1);
  });

  it("Eigentümer löschen räumt Bild und Datei mit auf", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const e = await db.eigentuemer.create({ data: { name: "Otto Ohneort", anschrift: "Weg 3" } });
    await hinterlege(n.admin.sitzung, e.id, 0, await foto());
    const { sha256 } = await zeile(e.id);
    await loescheEigentuemer(n.admin.sitzung, e.id);
    expect(await dateiVorhanden(sha256)).toBe(false);
    expect(await db.unterschriftsbild.findUnique({ where: { eigentuemerId: e.id } })).toBeNull();
    expect(b.eigen.E.id).toBeTruthy();
  });
});
