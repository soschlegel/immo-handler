// Datenbank-Tests: Sicht der Mieter unter /mein – nur das eigene Mietverhältnis, nur Freigegebenes.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { aendereDokument, legeDokumentAn } from "./dokumente";
import { loeseKontaktVonObjekt, setzeKontaktFreigabe } from "./kontakt-objekte";
import { aendereKontakt, legeKontaktAn } from "./kontakte";
import { legeWohnobjektAn } from "./wohnobjekte";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { sperreMieterZugang } from "./mieter-zugang";
import {
  holeMeinMietverhaeltnis,
  holeMeineAbrechnung,
  ladeMeineDokumentDatei,
  listeMeineAbrechnungen,
  listeMeineDokumente,
  listeMeineKontakte,
  listeMeineMietverhaeltnisse,
} from "./mieterportal";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { testPdf } from "./test-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnungAn } from "./wohnungen";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

describe.skipIf(!hatTestDatenbank)("Mieter-Bereich (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-mieter-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Bestand mit Dokumenten (frei/nicht frei), Abrechnungen (Entwurf/versendet, Hausgeld) und Kontakten. */
  async function bestand() {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const datei = (name: string) => ({ name: `${name}.pdf`, inhalt: testPdf(name) });
    const dok = (titel: string, ort: Record<string, string>, fuerMieter: boolean) =>
      legeDokumentAn(ed, { titel, kategorie: "SONSTIGES", notiz: `NOTIZ ${titel}`, fuerMieter: fuerMieter ? "ja" : "nein", ...ort }, datei(titel));

    const nkA = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id, notiz: "NOTIZ NK", posten: [{ bezeichnung: "Wasser", betrag: "300", umlagefaehig: "ja" }] });
    await setzeAbrechnungsStatus(ed, nkA.id, nkA.version, { status: "VERSENDET" });
    const nkEntwurfA = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: b.mvA.id });
    const hgA = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "HAUSGELD", jahr: 2024, status: "ERHALTEN" });
    const nkB = await legeAbrechnungAn(ed, b.wohnungB.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvB.id });
    await setzeAbrechnungsStatus(ed, nkB.id, nkB.version, { status: "VERSENDET" });

    const d = {
      mvFrei: await dok("A Vertrag frei", { mietverhaeltnisId: b.mvA.id }, true),
      mvGeheim: await dok("A Vertrag intern", { mietverhaeltnisId: b.mvA.id }, false),
      nkFrei: await dok("A NK 2024 frei", { abrechnungId: nkA.id }, true),
      nkEntwurf: await dok("A NK 2025 Entwurf frei", { abrechnungId: nkEntwurfA.id }, true),
      objektFrei: await dok("Hausordnung", { wohnobjektId: b.objekt.id }, true),
      objektGeheim: await dok("Objekt intern", { wohnobjektId: b.objekt.id }, false),
      wohnung: await dok("Kaufvertrag A", { wohnungId: b.wohnungA.id }, false),
      hausgeld: await dok("Hausgeld A", { abrechnungId: hgA.id }, false),
      bFrei: await dok("B Vertrag frei", { mietverhaeltnisId: b.mvB.id }, true),
      nkBFrei: await dok("B NK frei", { abrechnungId: nkB.id }, true),
    };
    // Freigabe an Wohnung/Hausgeld lässt sich über den Dienst nicht setzen; hier direkt, um die Sicht zu prüfen.
    await db.dokument.updateMany({ where: { id: { in: [d.wohnung.id, d.hausgeld.id] } }, data: { fuerMieter: true } });

    const kontaktFrei = await legeKontaktAn(ed, { rolle: "HAUSMEISTER", name: "Herr Hausmeister", notiz: "NOTIZ KONTAKT", wohnobjektId: b.objekt.id, fuerMieter: "ja" });
    const kontaktIntern = await legeKontaktAn(ed, { rolle: "WEG_VERWALTUNG", firma: "WEG GmbH", wohnobjektId: b.objekt.id });
    const kontaktMv = await legeKontaktAn(ed, { rolle: "BUERGE", name: "Bürge A", mietverhaeltnisId: b.mvA.id });
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    return { ...b, nkA, nkEntwurfA, hgA, nkB, d, kontaktFrei, kontaktIntern, kontaktMv, anna };
  }

  it("Übersicht: eigenes Mietverhältnis mit Eckdaten, ohne Notiz und Kaufdaten", async () => {
    const b = await bestand();
    expect((await listeMeineMietverhaeltnisse(b.anna)).map((m) => m.id)).toEqual([b.mvA.id]);
    const mv = await holeMeinMietverhaeltnis(b.anna, b.mvA.id);
    expect(mv).toMatchObject({ kaltmieteCent: 80000, nebenkostenVorauszahlungCent: 15000, kautionCent: 240000, mieter: [{ name: "Anna Mieterin" }] });
    expect(mv.wohnung.wohnobjekt).toEqual({ name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
    const text = JSON.stringify(mv);
    expect(text).not.toMatch(/GEHEIME NOTIZ|notiz|kaufpreis|200000|Bernd/i);
  });

  it("fremde und unbekannte Ids → 404, auch für Abrechnungen und Dateien", async () => {
    const b = await bestand();
    for (const p of [
      () => holeMeinMietverhaeltnis(b.anna, b.mvB.id),
      () => holeMeinMietverhaeltnis(b.anna, "gibt-es-nicht"),
      () => listeMeineDokumente(b.anna, b.mvB.id),
      () => listeMeineAbrechnungen(b.anna, b.mvB.id),
      () => listeMeineKontakte(b.anna, b.mvB.id),
      () => holeMeineAbrechnung(b.anna, b.mvB.id, b.nkB.id),
      () => holeMeineAbrechnung(b.anna, b.mvA.id, b.nkB.id),
      () => holeMeineAbrechnung(b.anna, b.mvA.id, b.nkEntwurfA.id),
      () => holeMeineAbrechnung(b.anna, b.mvA.id, b.hgA.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.bFrei.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.nkBFrei.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.mvGeheim.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.objektGeheim.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.nkEntwurf.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.wohnung.id),
      () => ladeMeineDokumentDatei(b.anna, b.d.hausgeld.id),
      () => ladeMeineDokumentDatei(b.anna, "gibt-es-nicht"),
    ]) {
      expect(await fehlerVon(p())).toBeInstanceOf(NichtGefundenFehler);
    }
  });

  it("Dokumente: nur freigegebene am Mietverhältnis, an versendeten NK-Abrechnungen und am Wohnobjekt", async () => {
    const b = await bestand();
    const titel = (await listeMeineDokumente(b.anna, b.mvA.id)).map((x) => x.titel).sort();
    expect(titel).toEqual(["A NK 2024 frei", "A Vertrag frei", "Hausordnung"]);
    const roh = JSON.stringify(await listeMeineDokumente(b.anna, b.mvA.id));
    expect(roh).not.toMatch(/NOTIZ|kiStatus|"text"/);
    const datei = await ladeMeineDokumentDatei(b.anna, b.d.objektFrei.id);
    expect(datei.mimeTyp).toBe("application/pdf");
    expect(Buffer.from(datei.inhalt).subarray(0, 5).toString()).toBe("%PDF-");

    // Bernd (B) sieht das Dokument am Wohnobjekt ebenfalls, aber nichts von A.
    const { akteur: bernd } = await zugangFuer(n.admin.sitzung, b.mieterB.id, "Bernd wohnt nebenan");
    expect((await listeMeineDokumente(bernd, b.mvB.id)).map((x) => x.titel).sort()).toEqual(["B NK frei", "B Vertrag frei", "Hausordnung"]);
  });

  it("Freigabe zurückgenommen → sofort unsichtbar; Umhängen an die Wohnung lässt sie wegfallen", async () => {
    const b = await bestand();
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: b.d.mvFrei.id } });
    const v2 = await aendereDokument(n.editor.sitzung, dok.id, dok.version, { titel: dok.titel, kategorie: dok.kategorie, fuerMieter: "nein" });
    expect(v2.fuerMieter).toBe(false);
    expect(await fehlerVon(ladeMeineDokumentDatei(b.anna, dok.id))).toBeInstanceOf(NichtGefundenFehler);
    expect((await listeMeineDokumente(b.anna, b.mvA.id)).map((x) => x.id)).not.toContain(dok.id);

    const frei = await db.dokument.findUniqueOrThrow({ where: { id: b.d.objektFrei.id } });
    const umgehaengt = await aendereDokument(n.editor.sitzung, frei.id, frei.version, { titel: frei.titel, kategorie: frei.kategorie, ort: `wohnung:${b.wohnungA.id}` });
    expect(umgehaengt.fuerMieter).toBe(false);
    expect(await db.auditLog.count({ where: { objektId: frei.id, aktion: "umhaengen" } })).toBe(1);
  });

  it("Freigabe-Regel je Ort im Dienst: Wohnung und Hausgeld abgelehnt, nur ab EDITOR", async () => {
    const b = await bestand();
    for (const ort of [{ wohnungId: b.wohnungA.id }, { abrechnungId: b.hgA.id }]) {
      const f = await fehlerVon(legeDokumentAn(n.editor.sitzung, { kategorie: "SONSTIGES", fuerMieter: "ja", ...ort }, { name: "x.pdf", inhalt: testPdf("x") }));
      expect((f as EingabeFehler).feldFehler.fuerMieter).toBeDefined();
    }
    const h = await db.dokument.findUniqueOrThrow({ where: { id: b.d.hausgeld.id } });
    const f = await fehlerVon(aendereDokument(n.editor.sitzung, h.id, h.version, { titel: h.titel, kategorie: h.kategorie, fuerMieter: "ja" }));
    expect(f).toBeInstanceOf(EingabeFehler);
    const g = await db.dokument.findUniqueOrThrow({ where: { id: b.d.mvGeheim.id } });
    expect(await fehlerVon(aendereDokument(n.viewer.sitzung, g.id, g.version, { titel: g.titel, kategorie: g.kategorie, fuerMieter: "ja" }))).toBeInstanceOf(VerbotenFehler);
    const kf = await fehlerVon(legeKontaktAn(n.editor.sitzung, { rolle: "BUERGE", name: "X", mietverhaeltnisId: b.mvA.id, fuerMieter: "ja" }));
    expect((kf as EingabeFehler).feldFehler.fuerMieter).toBeDefined();
  });

  it("Freigabe nur durch Menschen: ein Key-Akteur darf sie weder setzen noch ändern (403), Umhängen bleibt", async () => {
    const b = await bestand();
    const key: Akteur = { art: "key", nutzer: n.editor.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_freigabe" };
    const vorher = await db.auditLog.count();
    const neu = await fehlerVon(legeDokumentAn(key, { kategorie: "SONSTIGES", fuerMieter: "ja", mietverhaeltnisId: b.mvA.id }, { name: "k.pdf", inhalt: testPdf("k") }));
    expect(neu).toBeInstanceOf(VerbotenFehler);
    expect((neu as VerbotenFehler).message).toMatch(/nur ein Mensch/);
    const g = await db.dokument.findUniqueOrThrow({ where: { id: b.d.mvGeheim.id } });
    for (const fuerMieter of ["ja", "nein", true, false]) {
      expect(await fehlerVon(aendereDokument(key, g.id, g.version, { titel: g.titel, kategorie: g.kategorie, fuerMieter }))).toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.auditLog.count()).toBe(vorher);
    // Ohne Freigabe-Angabe darf der Key ändern; die Freigabe bleibt, wie sie ist
    const f = await db.dokument.findUniqueOrThrow({ where: { id: b.d.mvFrei.id } });
    const geaendert = await aendereDokument(key, f.id, f.version, { titel: "Neu benannt", kategorie: f.kategorie });
    expect(geaendert).toMatchObject({ titel: "Neu benannt", fuerMieter: true });
    // Hochladen ohne Freigabe geht weiter
    const ok = await legeDokumentAn(key, { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id }, { name: "ok.pdf", inhalt: testPdf("ok") });
    expect(ok.fuerMieter).toBe(false);
  });

  it("Abrechnungen: nur NK des eigenen Mietverhältnisses ab VERSENDET; ohne Notiz und KI-Felder", async () => {
    const b = await bestand();
    expect((await listeMeineAbrechnungen(b.anna, b.mvA.id)).map((a) => a.id)).toEqual([b.nkA.id]);
    const a = await holeMeineAbrechnung(b.anna, b.mvA.id, b.nkA.id);
    expect(a.posten).toEqual([expect.objectContaining({ bezeichnung: "Wasser", betragCent: 30000 })]);
    expect(a.dokumente.map((x) => x.titel)).toEqual(["A NK 2024 frei"]);
    // Ids ausgenommen: zufällige cuids können „ki“ enthalten.
    expect(JSON.stringify(a, (k, v) => (k === "id" ? undefined : v))).not.toMatch(/NOTIZ|notiz|ki|grundlage/i);
  });

  it("Kontakte: nur freigegebene am Wohnobjekt, ohne Notiz; Rücknahme wirkt sofort", async () => {
    const b = await bestand();
    const liste = await listeMeineKontakte(b.anna, b.mvA.id);
    expect(liste.map((k) => k.name)).toEqual(["Herr Hausmeister"]);
    expect(JSON.stringify(liste)).not.toMatch(/NOTIZ/);
    await aendereKontakt(n.editor.sitzung, b.kontaktFrei.id, b.kontaktFrei.version, { rolle: "HAUSMEISTER", name: "Herr Hausmeister", fuerMieter: "nein" });
    expect(await listeMeineKontakte(b.anna, b.mvA.id)).toEqual([]);

    // Paket „kontakte“: Die Freigabe gilt je Objekt; allgemeine Kontakte erscheinen nie, andere Objekte bleiben ungenannt
    const anderes = await legeWohnobjektAn(n.editor.sitzung, { name: "ANDERES HAUS", strasse: "Weg 9", plz: "12345", ort: "Berlin" });
    const beide = await legeKontaktAn(n.admin.sitzung, { rolle: "HANDWERKER", name: "Beide", wohnobjektIds: [anderes.id, b.objekt.id] });
    await legeKontaktAn(n.admin.sitzung, { rolle: "HANDWERKER", name: "Allgemein", ort: "allgemein" });
    await setzeKontaktFreigabe(n.admin.sitzung, beide.id, anderes.id, { fuerMieter: "ja" });
    expect(await listeMeineKontakte(b.anna, b.mvA.id)).toEqual([]);
    await setzeKontaktFreigabe(n.admin.sitzung, beide.id, b.objekt.id, { fuerMieter: "ja" });
    const jetzt = await listeMeineKontakte(b.anna, b.mvA.id);
    expect(jetzt.map((k) => k.name)).toEqual(["Beide"]);
    expect(JSON.stringify(jetzt)).not.toContain(anderes.id);
    await loeseKontaktVonObjekt(n.admin.sitzung, beide.id, b.objekt.id);
    expect(await listeMeineKontakte(b.anna, b.mvA.id)).toEqual([]);
  });

  it("nach dem Auszug (Paket „sicher“): Freigaben am Objekt nur bis zum Ende-Tag, Eigenes bleibt bis zur Sperre", async () => {
    const b = await bestand();
    const titel = async () => (await listeMeineDokumente(b.anna, b.mvA.id)).map((x) => x.titel).sort();
    expect(await titel()).toContain("Hausordnung");
    // Ende heute (Berliner Tag): läuft noch
    const heuteText = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: new Date(`${heuteText}T00:00:00Z`) } });
    expect(await titel()).toContain("Hausordnung");
    expect((await listeMeineKontakte(b.anna, b.mvA.id)).map((k) => k.name)).toEqual(["Herr Hausmeister"]);
    // Ende gestern: Objekt-Freigaben weg (Liste, Kontakte, Datei), Eigenes bleibt
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: new Date(new Date(`${heuteText}T00:00:00Z`).getTime() - 24 * 60 * 60 * 1000) } });
    expect(await titel()).toEqual(["A NK 2024 frei", "A Vertrag frei"]);
    expect(await listeMeineKontakte(b.anna, b.mvA.id)).toEqual([]);
    await expect(ladeMeineDokumentDatei(b.anna, b.d.objektFrei.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    expect((await ladeMeineDokumentDatei(b.anna, b.d.mvFrei.id)).dateiname).toBe("A Vertrag frei.pdf");
    expect((await listeMeineAbrechnungen(b.anna, b.mvA.id)).map((a) => a.jahr)).toEqual([2024]);
  });

  it("mehrere Mietverhältnisse desselben Menschen; gesperrter Zugang zeigt nichts mehr", async () => {
    const b = await bestand();
    const wohnungC = await legeWohnungAn(n.admin.sitzung, b.objekt.id, { bezeichnung: "WE C" });
    const mvC = await legeMietverhaeltnisAn(n.admin.sitzung, wohnungC.id, { beginn: "2025-01-01", kaltmiete: "500", mieter: [{ name: "Anna Mieterin", email: "ANNA@mieter.test" }] });
    const mieterC = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mvC.id } });
    const { akteur } = await zugangFuer(n.admin.sitzung, mieterC.id, "noch ein langes passwort");
    expect(akteur.nutzer.id).toBe(b.anna.nutzer.id);
    expect((await listeMeineMietverhaeltnisse(b.anna)).map((m) => m.id).sort()).toEqual([b.mvA.id, mvC.id].sort());

    await sperreMieterZugang(n.admin.sitzung, b.mieterA.id);
    expect((await listeMeineMietverhaeltnisse(b.anna)).map((m) => m.id)).toEqual([mvC.id]);
    expect(await fehlerVon(holeMeinMietverhaeltnis(b.anna, b.mvA.id))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(ladeMeineDokumentDatei(b.anna, b.d.mvFrei.id))).toBeInstanceOf(NichtGefundenFehler);
  });

  it("nur Rolle MIETER über die Web-Sitzung", async () => {
    const b = await bestand();
    expect(await fehlerVon(listeMeineMietverhaeltnisse(n.admin.sitzung))).toBeInstanceOf(VerbotenFehler);
    const alsKey = { ...b.anna, art: "key" as const, scope: "READ" as const, keyPraefix: "immo_x" };
    expect(await fehlerVon(holeMeinMietverhaeltnis(alsKey, b.mvA.id))).toBeInstanceOf(VerbotenFehler);
  });
});
