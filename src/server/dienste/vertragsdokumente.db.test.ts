// Datenbank-Tests (Paket „vertrag“): unterschriebenes Exemplar anhängen (Datei, abgelegtes Dokument), ändern, lösen,
// Dokument gelöscht → Rückfall, Nachträge, extern erstellter Vertrag, Neu-Erzeugen mit Rückfrage, Erinnerung
// erscheint/verschwindet/abgeschaltet/milder Hinweis, „Einrichten“, Freigabe für Mieter nur durch Menschen, Mieterbereich.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { leseEinstellungen } from "@/lib/erinnerungen/einstellungen";
import { findeAlles } from "@/lib/einrichtung/pruefungen";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeEinrichtungsDaten } from "@/server/einrichtung/daten";
import { beschreibe } from "@/server/erinnerungen/anzeige";
import { unterschriftAnlass } from "@/server/erinnerungen/anlaesse/unterschrift";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { aendereDokument, legeDokumentAn, loescheDokument, MELDUNG_FREIGABE_NUR_MENSCH } from "./dokumente";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { listeMeineDokumente } from "./mieterportal";
import { erzeugeMietvertrag, listeMietvertraege, MELDUNG_SCHON_UNTERSCHRIEBEN } from "./mietvertraege";
import { loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { testPdf } from "./test-pdf";
import { akteur, hatTestDatenbank } from "./test-hilfe";
import { ladeVertragsakte } from "./vertragsakte";
import {
  aendereVertragsdokument,
  haengeVertragsdokumentAn,
  holeVertragsdokument,
  listeVertragsdokumente,
  loeseVertragsdokument,
  MELDUNG_ERZEUGTES_PDF,
  MELDUNG_EXEMPLAR_VORHANDEN,
  MELDUNG_FALSCHER_ORT,
  MELDUNG_SCHON_VERKNUEPFT,
  setzeUnterschriftErinnerung,
  waehlbareVertragsdokumente,
} from "./vertragsdokumente";

const editorKey = akteur("EDITOR", "key");
const TAG = 24 * 60 * 60 * 1000;
const datei = (name: string) => ({ name: `${name}.pdf`, inhalt: testPdf(name) });
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe.skipIf(!hatTestDatenbank)("Paket „vertrag“: unterschriebene Exemplare (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-vertrag-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Zwei Mietverhältnisse; an A ein vor `tageHer` Tagen erzeugter Vertrag mit PDF (ohne PDF-Erzeugung angelegt). */
  async function bestand(tageHer = 20) {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const pdf = await legeDokumentAn(ed, { titel: "Mietvertrag erzeugt", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvA.id }, datei("erzeugt"));
    const erzeugtAm = new Date(Date.now() - tageHer * TAG);
    const vertrag = await db.mietvertragsentwurf.create({
      data: {
        mietverhaeltnisId: b.mvA.id,
        angaben: { vermieter: { name: "Vera Vermieterin" }, mieter: [{ name: "Anna Mieterin" }] },
        vorlageVersion: "test",
        status: "ERZEUGT",
        erzeugtAm,
        dokumentId: pdf.id,
      },
    });
    return { ...b, ed, pdf, vertrag, erzeugtAm };
  }

  const exemplar = (vertragId: string, teil: Record<string, unknown> = {}) => ({
    mietvertragsentwurfId: vertragId,
    art: "VERTRAG",
    unterschriebenAm: iso(heute()),
    vermieterUnterschrieben: "ja",
    mieterUnterschrieben: "ja",
    ...teil,
  });

  async function erinnerungen(a: Akteur) {
    const sicht = await ladeSicht(a);
    const k = { akteur: a, sicht, heute: heute(), jetzt: new Date(), einstellungen: leseEinstellungen(null), lauf: {} };
    return (await unterschriftAnlass.finde(k)).funde;
  }

  it("Datei anhängen: neues Dokument (Kategorie Mietvertrag, nicht freigegeben), Zustand unterschrieben; PDF bleibt", async () => {
    const b = await bestand();
    const e = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { notiz: "Original im Ordner" }), datei("scan"));
    expect(e).toMatchObject({ art: "VERTRAG", mietverhaeltnisId: b.mvA.id, notiz: "Original im Ordner" });
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: e.dokumentId! } });
    expect(dok).toMatchObject({ kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvA.id, fuerMieter: false, titel: "Mietvertrag (unterschrieben)" });
    const akte = await ladeVertragsakte(n.viewer.sitzung, b.mvA.id);
    expect(akte.vertraege[0]).toMatchObject({ zustand: "unterschrieben", dokumentId: b.pdf.id, namen: { vermieter: ["Vera Vermieterin"], mieter: ["Anna Mieterin"] } });
    expect(akte.geltend?.id).toBe(e.id);
    expect((await listeMietvertraege(n.viewer.sitzung, b.mvA.id))[0].unterschriften).toHaveLength(1);
    expect(await db.auditLog.count({ where: { objektArt: "Vertragsunterschrift", aktion: "anhaengen" } })).toBe(1);
    // zweites Exemplar zum selben Vertrag: abgelehnt
    await expect(haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id), datei("scan2"))).rejects.toThrow(MELDUNG_EXEMPLAR_VORHANDEN);
  });

  it("abgelegtes Dokument wählen: nur am Mietverhältnis oder seiner Einheit, nie das erzeugte PDF, nie doppelt", async () => {
    const b = await bestand();
    const scan = await legeDokumentAn(b.ed, { titel: "Scan", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvA.id }, datei("scan"));
    const anEinheit = await legeDokumentAn(b.ed, { titel: "An der Einheit", kategorie: "SONSTIGES", wohnungId: b.wohnungA.id }, datei("einheit"));
    const fremd = await legeDokumentAn(b.ed, { titel: "Fremd", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvB.id }, datei("fremd"));
    const waehlbar = (await waehlbareVertragsdokumente(b.ed, b.mvA.id)).map((d) => d.id);
    expect(waehlbar).toContain(scan.id); // Reihenfolge und „Passend“: src/lib/dokumente/passend.test.ts
    expect(waehlbar).toContain(anEinheit.id);
    expect(waehlbar).not.toContain(b.pdf.id);
    expect(waehlbar).not.toContain(fremd.id);

    const pdf = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { dokumentId: b.pdf.id })).catch((x) => x);
    expect((pdf as EingabeFehler).feldFehler.dokumentId).toBe(MELDUNG_ERZEUGTES_PDF);
    const falsch = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { dokumentId: fremd.id })).catch((x) => x);
    expect((falsch as EingabeFehler).feldFehler.dokumentId).toBe(MELDUNG_FALSCHER_ORT);
    const e = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { dokumentId: scan.id }));
    expect(e.dokumentId).toBe(scan.id);
    const doppelt = await haengeVertragsdokumentAn(b.ed, { ...exemplar(b.vertrag.id, { dokumentId: scan.id }), art: "ANLAGE", bezeichnung: "X" }).catch((x) => x);
    expect((doppelt as EingabeFehler).feldFehler.dokumentId).toBe(MELDUNG_SCHON_VERKNUEPFT);
  });

  it("Regeln: Datum nicht in der Zukunft, mindestens eine Seite, beides oder keine Quelle abgelehnt", async () => {
    const b = await bestand();
    const morgen = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { unterschriebenAm: iso(plusTage(heute(), 1)) }), datei("a")).catch((x) => x);
    expect((morgen as EingabeFehler).feldFehler.unterschriebenAm).toMatch(/Zukunft/);
    const keiner = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { vermieterUnterschrieben: "nein", mieterUnterschrieben: "nein" }), datei("a")).catch((x) => x);
    expect((keiner as EingabeFehler).feldFehler.vermieterUnterschrieben).toMatch(/mindestens eine Seite/);
    await expect(haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id))).rejects.toThrow(EingabeFehler);
    const scan = await legeDokumentAn(b.ed, { titel: "Scan", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvA.id }, datei("s"));
    await expect(haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { dokumentId: scan.id }), datei("a"))).rejects.toThrow(EingabeFehler);
    const nachtragOhneName = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { art: "NACHTRAG" }), datei("n")).catch((x) => x);
    expect((nachtragOhneName as EingabeFehler).feldFehler.bezeichnung).toBeTruthy();
    // Entwurf (nicht erzeugt): kein Exemplar
    const entwurf = await db.mietvertragsentwurf.create({ data: { mietverhaeltnisId: b.mvA.id, angaben: {}, vorlageVersion: "t" } });
    await expect(haengeVertragsdokumentAn(b.ed, exemplar(entwurf.id), datei("e"))).rejects.toThrow(RegelFehler);
    // nichts angelegt, keine Datei verwaist (kein Dokument „a“)
    expect(await db.vertragsunterschrift.count()).toBe(0);
    expect(await db.dokument.count({ where: { titel: "Mietvertrag (unterschrieben)" } })).toBe(0);
  });

  it("teilweise unterschrieben, ändern (Seite dazu), lösen – das Dokument bleibt", async () => {
    const b = await bestand();
    const e = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { vermieterUnterschrieben: "nein" }), datei("scan"));
    expect((await ladeVertragsakte(b.ed, b.mvA.id)).vertraege[0].zustand).toBe("teilweise");
    const g = await aendereVertragsdokument(b.ed, e.id, e.version, { ...exemplar(b.vertrag.id), mietvertragsentwurfId: undefined });
    expect(g.version).toBe(2);
    expect((await ladeVertragsakte(b.ed, b.mvA.id)).vertraege[0].zustand).toBe("unterschrieben");
    await expect(aendereVertragsdokument(b.ed, e.id, 1, exemplar(b.vertrag.id))).rejects.toThrow(/inzwischen|geändert/);
    await expect(aendereVertragsdokument(b.ed, e.id, 2, { ...exemplar(b.vertrag.id), art: "NACHTRAG", bezeichnung: "x" })).rejects.toThrow(EingabeFehler);
    // Lösen nur in der Web-Oberfläche
    await expect(loeseVertragsdokument(editorKey, e.id)).rejects.toThrow(VerbotenFehler);
    await loeseVertragsdokument(b.ed, e.id);
    expect(await db.dokument.count({ where: { id: e.dokumentId! } })).toBe(1);
    expect((await ladeVertragsakte(b.ed, b.mvA.id)).vertraege[0]).toMatchObject({ zustand: "erzeugt", dokumentGeloescht: false, exemplar: null });
  });

  it("Dokument gelöscht → Zustand fällt sichtbar auf „erzeugt“ zurück, Erinnerung kommt wieder", async () => {
    const b = await bestand();
    const e = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id), datei("scan"));
    expect(await erinnerungen(b.ed)).toHaveLength(0);
    await loescheDokument(n.admin.sitzung, e.dokumentId!);
    const akte = await ladeVertragsakte(b.ed, b.mvA.id);
    expect(akte.vertraege[0]).toMatchObject({ zustand: "erzeugt", dokumentGeloescht: true });
    expect(akte.geltend).toBeNull();
    expect((await holeVertragsdokument(b.ed, e.id)).dokumentId).toBeNull();
    expect((await erinnerungen(b.ed)).map((f) => f.anlass)).toEqual(["unterschrift-fehlt"]);
    // Neues Dokument an dieselbe Verknüpfung (Ändern mit Datei)
    await aendereVertragsdokument(b.ed, e.id, 1, exemplar(b.vertrag.id), datei("scan-neu"));
    expect((await ladeVertragsakte(b.ed, b.mvA.id)).vertraege[0].zustand).toBe("unterschrieben");
  });

  it("Nachträge und Anlagen: beliebig viele, nach Datum, ändern nichts am Mietverhältnis", async () => {
    const b = await bestand();
    const vorher = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: b.mvA.id } });
    await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { art: "NACHTRAG", bezeichnung: "Mieterhöhung", unterschriebenAm: "2026-03-01", gueltigAb: "2026-05-01" }), datei("n1"));
    await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { art: "ANLAGE", bezeichnung: "Hausordnung", unterschriebenAm: "2025-01-10", mieterUnterschrieben: "nein" }), datei("n2"));
    const liste = await listeVertragsdokumente(n.viewer.sitzung, b.mvA.id);
    expect(liste.map((x) => x.bezeichnung)).toEqual(["Hausordnung", "Mieterhöhung"]);
    expect(liste[1].gueltigAb?.toISOString().slice(0, 10)).toBe("2026-05-01");
    const nachher = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: b.mvA.id } });
    expect(nachher.kaltmieteCent).toBe(vorher.kaltmieteCent);
    expect(nachher.version).toBe(vorher.version);
    const akte = await ladeVertragsakte(b.ed, b.mvA.id);
    expect(akte.vertraege[0]).toMatchObject({ zustand: "erzeugt" });
    expect(akte.vertraege[0].weitere).toHaveLength(2);
    // Mietverhältnis lässt sich nicht still mit Verknüpfungen löschen
    await expect(loescheMietverhaeltnis(n.admin.sitzung, b.mvA.id)).rejects.toThrow(/unterschriebene Dokumente zum Mietvertrag/);
  });

  it("extern erstellter Vertrag: Dokument als geltenden, unterschriebenen Vertrag kennzeichnen (ohne erzeugten Vertrag)", async () => {
    const b = await bestand();
    const alt = await legeDokumentAn(b.ed, { titel: "Mietvertrag 2019", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvB.id }, datei("alt"));
    const e = await haengeVertragsdokumentAn(b.ed, { mietverhaeltnisId: b.mvB.id, art: "VERTRAG", dokumentId: alt.id, unterschriebenAm: "2019-03-01", vermieterUnterschrieben: true, mieterUnterschrieben: true });
    expect(e.mietvertragsentwurfId).toBeNull();
    const akte = await ladeVertragsakte(n.viewer.sitzung, b.mvB.id);
    expect(akte.vertraege).toHaveLength(0);
    expect(akte.extern?.zustand).toBe("unterschrieben");
    expect(akte.geltend?.dokumentId).toBe(alt.id);
    const zweit = await legeDokumentAn(b.ed, { titel: "noch einer", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvB.id }, datei("zweit"));
    await expect(haengeVertragsdokumentAn(b.ed, { mietverhaeltnisId: b.mvB.id, dokumentId: zweit.id, unterschriebenAm: "2019-03-01", vermieterUnterschrieben: true })).rejects.toThrow(MELDUNG_EXEMPLAR_VORHANDEN);
    // Nachtrag zum externen Vertrag
    await haengeVertragsdokumentAn(b.ed, { mietverhaeltnisId: b.mvB.id, art: "NACHTRAG", bezeichnung: "Stellplatz", dokumentId: zweit.id, unterschriebenAm: "2021-01-01", mieterUnterschrieben: true });
    expect((await ladeVertragsakte(b.ed, b.mvB.id)).extern?.weitere).toHaveLength(1);
  });

  it("neu erzeugen bei unterschriebenem Vertrag nur mit ausdrücklicher Bestätigung", async () => {
    const b = await bestand();
    await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id), datei("scan"));
    const neu = await db.mietvertragsentwurf.create({ data: { mietverhaeltnisId: b.mvA.id, angaben: {}, vorlageVersion: "t" } });
    await expect(erzeugeMietvertrag(b.ed, neu.id, 1)).rejects.toThrow(MELDUNG_SCHON_UNTERSCHRIEBEN);
    // Mit Bestätigung geht es weiter bis zur Prüfung der Angaben (hier unvollständig)
    await expect(erzeugeMietvertrag(b.ed, neu.id, 1, { trotzUnterschrift: true })).rejects.toThrow(EingabeFehler);
  });

  it("Erinnerung: erst ab 14 Tagen, verschwindet mit dem Exemplar, abschaltbar, nicht für beendete Mietverhältnisse", async () => {
    const jung = await bestand(5);
    expect(await erinnerungen(jung.ed)).toHaveLength(0);
    await db.mietvertragsentwurf.update({ where: { id: jung.vertrag.id }, data: { erzeugtAm: new Date(Date.now() - 20 * TAG) } });
    const funde = await erinnerungen(jung.ed);
    expect(funde).toHaveLength(1);
    expect(funde[0]).toMatchObject({ anlass: "unterschrift-fehlt", bezugId: jung.vertrag.id });
    // Anzeige: Titel aus dem Verweis, Ziel je Recht
    const texte = await beschreibe(jung.ed, [{ id: "h1", anlass: "unterschrift-fehlt", bezugId: jung.vertrag.id, datum: funde[0].datum, daten: null }]);
    expect(texte.get("h1")).toMatchObject({ titel: "Mietvertrag noch nicht unterschrieben: Anna Mieterin", ziel: `/mietvertraege/${jung.vertrag.id}` });
    const fuerViewer = await beschreibe(n.viewer.sitzung, [{ id: "h1", anlass: "unterschrift-fehlt", bezugId: jung.vertrag.id, datum: funde[0].datum, daten: null }]);
    expect(fuerViewer.get("h1")?.ziel).toBe(`/mietverhaeltnisse/${jung.mvA.id}?reiter=vertrag#mietvertrag`);
    // abschalten / wieder einschalten
    await setzeUnterschriftErinnerung(jung.ed, jung.vertrag.id, true);
    expect(await erinnerungen(jung.ed)).toHaveLength(0);
    await setzeUnterschriftErinnerung(jung.ed, jung.vertrag.id, false);
    expect(await erinnerungen(jung.ed)).toHaveLength(1);
    // beendet (Ende gestern)
    await db.mietverhaeltnis.update({ where: { id: jung.mvA.id }, data: { ende: plusTage(heute(), -1) } });
    expect(await erinnerungen(jung.ed)).toHaveLength(0);
    await db.mietverhaeltnis.update({ where: { id: jung.mvA.id }, data: { ende: null } });
    // Exemplar angehängt → erledigt
    await haengeVertragsdokumentAn(jung.ed, exemplar(jung.vertrag.id), datei("scan"));
    expect(await erinnerungen(jung.ed)).toHaveLength(0);
  });

  it("milder Hinweis „verknüpfen?“, wenn nach dem Erzeugen ein Dokument „Mietvertrag“ abgelegt wurde; auch auf „Einrichten“", async () => {
    const b = await bestand();
    const scan = await legeDokumentAn(b.ed, { titel: "Scan unterschrieben", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvA.id }, datei("scan"));
    const funde = await erinnerungen(b.ed);
    expect(funde.map((f) => f.anlass)).toEqual(["unterschrift-verknuepfen"]);
    const akte = await ladeVertragsakte(b.ed, b.mvA.id);
    expect(akte.erinnerung).toMatchObject({ art: "verknuepfen", dokumentId: scan.id, vertragId: b.vertrag.id });
    const daten = await ladeEinrichtungsDaten(b.ed, heute());
    const fund = findeAlles(daten).get("mietvertrag-unterschrift") ?? [];
    expect(fund).toHaveLength(1);
    expect(fund[0].eintrag).toMatchObject({ id: b.mvA.id, zusatz: "Unterschriebenes Exemplar verknüpfen?" });
    await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { dokumentId: scan.id }));
    expect(await erinnerungen(b.ed)).toHaveLength(0);
    expect(findeAlles(await ladeEinrichtungsDaten(b.ed, heute())).get("mietvertrag-unterschrift")).toHaveLength(0);
  });

  it("Freigabe für Mieter: nichts von selbst; nur ein Mensch am Dokument; Mieter sieht „Mietvertrag (unterschrieben)“", async () => {
    const b = await bestand();
    const e = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id), datei("scan"));
    const n1 = await haengeVertragsdokumentAn(b.ed, exemplar(b.vertrag.id, { art: "NACHTRAG", bezeichnung: "Mieterhöhung", unterschriebenAm: "2026-03-01" }), datei("nachtrag"));
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    expect(await listeMeineDokumente(anna, b.mvA.id)).toHaveLength(0);
    // Key-Akteur darf die Freigabe nicht setzen (auch nicht über das Anhängen: kein Feld dafür)
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: e.dokumentId! } });
    await expect(aendereDokument(editorKey, dok.id, dok.version, { titel: dok.titel, kategorie: dok.kategorie, fuerMieter: "ja" })).rejects.toThrow(MELDUNG_FREIGABE_NUR_MENSCH);
    const anlage = await legeDokumentAn(b.ed, { titel: "Anlage", kategorie: "MIETVERTRAG", mietverhaeltnisId: b.mvA.id }, datei("anlage"));
    // Ein Key darf verknüpfen; eine mitgeschickte Freigabe wird nicht gelesen
    await haengeVertragsdokumentAn(editorKey, { ...exemplar(b.vertrag.id, { art: "ANLAGE", bezeichnung: "X", dokumentId: anlage.id }), fuerMieter: "ja" });
    expect(await db.dokument.count({ where: { mietverhaeltnisId: b.mvA.id, fuerMieter: true } })).toBe(0);
    // Mensch in der Web-Oberfläche: derselbe Schalter wie am Dokument
    await aendereDokument(b.ed, dok.id, dok.version, { titel: dok.titel, kategorie: dok.kategorie, notiz: "", fuerMieter: "ja" });
    const d2 = await db.dokument.findUniqueOrThrow({ where: { id: n1.dokumentId! } });
    await aendereDokument(b.ed, d2.id, d2.version, { titel: d2.titel, kategorie: d2.kategorie, datum: "2026-03-01", fuerMieter: "ja" });
    const meine = await listeMeineDokumente(anna, b.mvA.id);
    expect(meine.map((m) => m.vertragsunterschrift?.art).sort()).toEqual(["NACHTRAG", "VERTRAG"]); // die Anlage ist nicht freigegeben
    expect(await db.dokument.count({ where: { id: b.pdf.id, fuerMieter: true } })).toBe(0);
    // Mieter hat keinen Zugriff auf die Dienste
    await expect(listeVertragsdokumente(anna, b.mvA.id)).rejects.toThrow();
  });
});
