// Datenbank-Tests: Eingang (Paket „App-Installation“) – nur eigene Einträge, Zuordnen, Verwerfen, Aufräumen,
// Grenzen, Rechte und die Datei in der Ablage (gegen DATABASE_URL_TEST).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_OFFENE_EINTRAEGE } from "@/lib/eingang";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { JOB_EINGANG_AUFRAEUMEN, planeEingangAufraeumen } from "@/server/jobs/arten/eingang";
import { JOB_TEXT_AUSLESEN } from "@/server/jobs/warteschlange";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, sha256 } from "@/server/speicher";
import { legeAbrechnungAn } from "./abrechnungen";
import { legeDokumentAn, loescheDokument, raeumeDateiAuf } from "./dokumente";
import {
  AblageFehler,
  holeEingang,
  ladeEingangsDatei,
  legeInEingangAb,
  listeEingang,
  raeumeEingangAuf,
  verwerfeEingang,
  zaehleEingang,
} from "./eingang";
import { ordneEingangZu } from "./eingang-zuordnen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { testPdf } from "./test-pdf";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const pdf = { name: "Rechnung.pdf", inhalt: new Uint8Array(testPdf("Rechnung Heizung")) };
const text = { name: "notiz.txt", inhalt: new TextEncoder().encode("Zählerstand 1234") };
const TAG = 24 * 60 * 60 * 1000;

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

async function bestand(a: Akteur) {
  const objekt = await legeWohnobjektAn(a, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(a, objekt.id, { bezeichnung: "WE 1" });
  const mv = await legeMietverhaeltnisAn(a, wohnung.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
  const abrechnung = await legeAbrechnungAn(a, wohnung.id, { art: "HAUSGELD", jahr: 2024 });
  return { objekt, wohnung, mv, abrechnung };
}

describe.skipIf(!hatTestDatenbank)("Eingang (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-eingang-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("legt eigene Einträge ab; Liste, Zähler und Datei nur für den Eigentümer, Fremdes ist 404", async () => {
    const e = await legeInEingangAb(n.editor.sitzung, [pdf, text], { titel: "  Geteilt aus Mail  ", text: "a\r\nb" });
    expect(e.angelegt).toHaveLength(2);
    expect(e.abgelehnt).toEqual([]);
    const liste = await listeEingang(n.editor.sitzung);
    expect(liste.map((x) => x.dateiname).sort()).toEqual(["Rechnung.pdf", "notiz.txt"]);
    expect(liste[0]).toMatchObject({ titel: "Geteilt aus Mail", text: "a\nb" });
    expect(await zaehleEingang(n.editor.sitzung)).toBe(2);
    expect(await dateiVorhanden(sha256(pdf.inhalt))).toBe(true);

    const id = liste.find((x) => x.dateiname === "Rechnung.pdf")!.id;
    const datei = await ladeEingangsDatei(n.editor.sitzung, id);
    expect(datei.mimeTyp).toBe("application/pdf");
    expect(Buffer.compare(datei.inhalt, Buffer.from(pdf.inhalt))).toBe(0);

    // Der Administrator ist ein anderer Nutzer: sein Eingang ist leer, die fremde Id unbekannt.
    expect(await listeEingang(n.admin.sitzung)).toEqual([]);
    expect(await zaehleEingang(n.admin.sitzung)).toBe(0);
    const b = await bestand(n.admin.sitzung);
    for (const aufruf of [
      () => ladeEingangsDatei(n.admin.sitzung, id),
      () => ordneEingangZu(n.admin.sitzung, id, { kategorie: "SONSTIGES", wohnobjektId: b.objekt.id }),
      () => verwerfeEingang(n.admin.sitzung, id),
      () => ladeEingangsDatei(n.editor.sitzung, "gibt-es-nicht"),
    ]) {
      expect(await fehlerVon(aufruf())).toBeInstanceOf(NichtGefundenFehler);
    }
    expect(await db.eingangsDatei.count()).toBe(2);
    expect(await db.dokument.count()).toBe(0);
    expect(await db.auditLog.count({ where: { aktion: "eingang-ablegen" } })).toBe(2);
  });

  it("Zuordnen legt das Dokument an (mit Job „Text auslesen“) und entfernt den Eintrag in einem Schritt", async () => {
    const b = await bestand(n.editor.sitzung);
    const [id] = (await legeInEingangAb(n.editor.sitzung, [pdf])).angelegt;
    const dok = await ordneEingangZu(n.editor.sitzung, id, {
      ort: `abrechnung:${b.abrechnung.id}`,
      titel: "Heizkosten 2024",
      kategorie: "ABRECHNUNG",
      datum: "2025-03-01",
      abrechnungsRolle: "HEIZKOSTENABRECHNUNG",
    });
    expect(dok).toMatchObject({
      titel: "Heizkosten 2024",
      kategorie: "ABRECHNUNG",
      abrechnungId: b.abrechnung.id,
      abrechnungsRolle: "HEIZKOSTENABRECHNUNG",
      dateiname: "Rechnung.pdf",
      mimeTyp: "application/pdf",
      sha256: sha256(pdf.inhalt),
    });
    expect(await db.eingangsDatei.count()).toBe(0);
    expect(await dateiVorhanden(dok.sha256)).toBe(true);
    expect(await db.job.count({ where: { typ: JOB_TEXT_AUSLESEN, nutzlast: { path: ["objekt"], equals: dok.id } } })).toBe(1);
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "eingang-zuordnen", objektId: id } });
    expect(audit.details).toMatchObject({ dokumentId: dok.id, ort: `abrechnung:${b.abrechnung.id}` });
    expect(await db.auditLog.count({ where: { aktion: "anlegen", objektArt: "Dokument", objektId: dok.id } })).toBe(1);

    // Ohne Titel: Vorschlag aus lesbarem Dateinamen und Ort; Ort Wohnobjekt.
    const [id2] = (await legeInEingangAb(n.editor.sitzung, [text])).angelegt;
    const dok2 = await ordneEingangZu(n.editor.sitzung, id2, { ort: `wohnobjekt:${b.objekt.id}`, kategorie: "SONSTIGES" });
    expect(dok2).toMatchObject({ titel: `notiz – ${b.objekt.name}`, wohnobjektId: b.objekt.id });
  });

  it("Zuordnen mit manipuliertem Ort, Rolle am falschen Ort oder ohne Ort: nichts passiert, Eintrag bleibt", async () => {
    const b = await bestand(n.editor.sitzung);
    const [id] = (await legeInEingangAb(n.editor.sitzung, [pdf])).angelegt;
    const versuche: [unknown, unknown][] = [
      [{ ort: "wohnung:erfunden123", kategorie: "SONSTIGES" }, NichtGefundenFehler],
      [{ ort: `wohnung:${b.wohnung.id}'; DROP TABLE x`, kategorie: "SONSTIGES" }, EingabeFehler],
      [{ ort: `mietverhaeltnis:${b.mv.id}`, kategorie: "SONSTIGES", abrechnungsRolle: "BELEG" }, EingabeFehler],
      [{ kategorie: "SONSTIGES" }, EingabeFehler],
      [{ ort: `wohnung:${b.wohnung.id}`, kategorie: "UNSINN" }, EingabeFehler],
    ];
    for (const [eingabe, art] of versuche) {
      expect(await fehlerVon(ordneEingangZu(n.editor.sitzung, id, eingabe))).toBeInstanceOf(art as typeof Error);
    }
    expect(await db.eingangsDatei.count()).toBe(1);
    expect(await db.dokument.count()).toBe(0);
    expect(await dateiVorhanden(sha256(pdf.inhalt))).toBe(true);
  });

  it("Datei bleibt, solange ein Dokument oder Eintrag auf den Hash verweist; Verwerfen räumt sonst auf", async () => {
    const b = await bestand(n.admin.sitzung);
    const hash = sha256(pdf.inhalt);
    const dok = await legeDokumentAn(n.admin.sitzung, { kategorie: "SONSTIGES", wohnungId: b.wohnung.id }, pdf);
    const [id] = (await legeInEingangAb(n.editor.sitzung, [pdf])).angelegt;

    // Dokument löschen: der Eintrag verweist noch auf die Datei.
    await loescheDokument(n.admin.sitzung, dok.id);
    expect(await dateiVorhanden(hash)).toBe(true);
    expect(await raeumeDateiAuf(hash)).toBe(false);

    // Zweiter Eintrag mit demselben Inhalt (anderer Nutzer); Verwerfen des ersten lässt die Datei liegen.
    const [id2] = (await legeInEingangAb(n.admin.sitzung, [pdf])).angelegt;
    await verwerfeEingang(n.editor.sitzung, id);
    expect(await dateiVorhanden(hash)).toBe(true);
    await verwerfeEingang(n.admin.sitzung, id2);
    expect(await dateiVorhanden(hash)).toBe(false);
    expect(await db.auditLog.count({ where: { aktion: "eingang-verwerfen" } })).toBe(2);
    expect(await fehlerVon(verwerfeEingang(n.admin.sitzung, id2))).toBeInstanceOf(NichtGefundenFehler);
  });

  it("Grenzen: leer, mehr als 10 Dateien, Eingang voll; unpassende Dateien werden einzeln abgelehnt", async () => {
    expect(await fehlerVon(legeInEingangAb(n.editor.sitzung, []))).toMatchObject({ grund: "leer" });
    const elf = Array.from({ length: 11 }, (_, i) => ({ name: `t${i}.txt`, inhalt: new TextEncoder().encode(`Text ${i}`) }));
    expect(await fehlerVon(legeInEingangAb(n.editor.sitzung, elf))).toMatchObject({ grund: "anzahl" });

    const r = await legeInEingangAb(n.editor.sitzung, [
      { name: "bild.png", inhalt: new TextEncoder().encode("kein PNG") },
      { name: "programm.exe", inhalt: new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]) },
      { name: "leer.pdf", inhalt: new Uint8Array(0) },
      { name: "", inhalt: new Uint8Array(pdf.inhalt) },
    ]);
    expect(r.abgelehnt.map((a) => a.name)).toEqual(["bild.png", "programm.exe", "leer.pdf"]);
    expect(r.angelegt).toHaveLength(1);
    expect((await listeEingang(n.editor.sitzung))[0].dateiname).toBe("geteilt-4.pdf");

    // Voll: 50 offene Einträge (hier direkt angelegt), danach lehnt die Ablage alles ab.
    await db.eingangsDatei.createMany({
      data: Array.from({ length: MAX_OFFENE_EINTRAEGE - 1 }, (_, i) => ({
        nutzerId: n.editor.id,
        dateiname: `alt-${i}.txt`,
        mimeTyp: "text/plain",
        groesse: 1,
        sha256: sha256(new TextEncoder().encode(`alt ${i}`)),
      })),
    });
    const voll = await fehlerVon(legeInEingangAb(n.editor.sitzung, [text]));
    expect(voll).toBeInstanceOf(AblageFehler);
    expect(voll).toMatchObject({ grund: "voll" });
    expect(await db.eingangsDatei.count({ where: { nutzerId: n.editor.id } })).toBe(MAX_OFFENE_EINTRAEGE);
    expect(await dateiVorhanden(sha256(text.inhalt))).toBe(false);
    // Andere Nutzer sind davon nicht betroffen.
    expect((await legeInEingangAb(n.admin.sitzung, [text])).angelegt).toHaveLength(1);
  });

  it("Rechte: Betrachter, Mieter und READ-Keys werden abgelehnt; Schreib-Keys nicht beim Verwerfen und der Datei", async () => {
    const [id] = (await legeInEingangAb(n.editor.sitzung, [pdf])).angelegt;
    const editorKey: Akteur = { art: "key", nutzer: n.editor.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    const readKey: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "READ", keyPraefix: "immo_test" };
    const mieter: Akteur = { art: "sitzung", nutzer: { ...n.viewer.sitzung.nutzer, rolle: "MIETER" } };
    for (const a of [n.viewer.sitzung, mieter, readKey]) {
      for (const aufruf of [
        () => legeInEingangAb(a, [text]),
        () => listeEingang(a),
        () => holeEingang(a, id, true),
        () => ladeEingangsDatei(a, id),
        () => ordneEingangZu(a, id, { kategorie: "SONSTIGES", ort: "wohnobjekt:x" }),
        () => verwerfeEingang(a, id),
      ]) {
        expect(await fehlerVon(aufruf())).toBeInstanceOf(VerbotenFehler);
      }
      expect(await zaehleEingang(a)).toBeNull();
    }
    // Schreib-Key: Verwerfen und die Datei selbst nur in der Web-Oberfläche; der Zähler gilt nur für die Navigation.
    expect(await fehlerVon(ladeEingangsDatei(editorKey, id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(verwerfeEingang(editorKey, id))).toBeInstanceOf(VerbotenFehler);
    expect(await zaehleEingang(editorKey)).toBeNull();
    expect((await listeEingang(editorKey)).map((e) => e.id)).toEqual([id]);
    expect(await db.eingangsDatei.count()).toBe(1);
  });

  it("Schreib-Key: ablegen (AuditLog Kanal KEY), lesen mit Textauszug beim Abruf, zuordnen; fremde Einträge 404", async () => {
    const b = await bestand(n.admin.sitzung);
    const editorKey: Akteur = { art: "key", nutzer: n.editor.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    const [id] = (await legeInEingangAb(editorKey, [pdf])).angelegt;
    const log = await db.auditLog.findFirstOrThrow({ where: { aktion: "eingang-ablegen", objektId: id } });
    expect(log).toMatchObject({ kanal: "KEY", keyPraefix: "immo_test" });

    const ohne = await holeEingang(editorKey, id);
    expect(ohne).toMatchObject({ dateiname: "Rechnung.pdf", auszug: null });
    const mit = await holeEingang(editorKey, id, true);
    expect(mit.auszug).toContain("Rechnung Heizung");
    expect(await db.job.count({ where: { typ: JOB_TEXT_AUSLESEN } })).toBe(0); // nichts gespeichert, kein Job

    expect(await fehlerVon(holeEingang(n.admin.sitzung, id))).toBeInstanceOf(NichtGefundenFehler);
    const dok = await ordneEingangZu(editorKey, id, { kategorie: "RECHNUNG", titel: "Heizung", mietverhaeltnisId: b.mv.id });
    expect(dok).toMatchObject({ titel: "Heizung", mietverhaeltnisId: b.mv.id });
    expect(await db.eingangsDatei.count()).toBe(0);
  });

  it("Aufräum-Job: entfernt Einträge älter als 30 Tage samt Datei; der Worker plant ihn höchstens täglich", async () => {
    const [altId, neuId] = [
      ...(await legeInEingangAb(n.editor.sitzung, [text])).angelegt,
      ...(await legeInEingangAb(n.editor.sitzung, [pdf])).angelegt,
    ];
    await db.eingangsDatei.update({ where: { id: altId }, data: { erstelltAm: new Date(Date.now() - 31 * TAG) } });

    expect(await planeEingangAufraeumen()).toBe(true);
    expect(await planeEingangAufraeumen()).toBe(false);
    expect(await planeEingangAufraeumen(new Date(Date.now() + 2 * TAG))).toBe(false); // noch offen
    expect(await bearbeiteNaechstenJob()).toBe("fertig");
    expect(await db.job.findFirstOrThrow({ where: { typ: JOB_EINGANG_AUFRAEUMEN } })).toMatchObject({ status: "FERTIG" });

    expect((await db.eingangsDatei.findMany({ select: { id: true } })).map((e) => e.id)).toEqual([neuId]);
    expect(await dateiVorhanden(sha256(text.inhalt))).toBe(false);
    expect(await dateiVorhanden(sha256(pdf.inhalt))).toBe(true);
    // Der Job schreibt einen AuditLog-Eintrag mit Kanal SYSTEM, ohne Nutzer und ohne Dateinamen.
    const protokoll = await db.auditLog.findMany({ where: { aktion: "eingang-aufraeumen" } });
    expect(protokoll).toHaveLength(1);
    expect(protokoll[0]).toMatchObject({ kanal: "SYSTEM", nutzerId: null, objektArt: "EingangsDatei", details: { entfernt: 1, nutzer: 1 } });
    expect(JSON.stringify(protokoll[0].details)).not.toContain(".txt");
    expect(await raeumeEingangAuf(new Date(Date.now() + 31 * TAG))).toBe(1);
    expect(await dateiVorhanden(sha256(pdf.inhalt))).toBe(false);
    expect(await planeEingangAufraeumen(new Date(Date.now() + 2 * TAG))).toBe(true);
  });
});
