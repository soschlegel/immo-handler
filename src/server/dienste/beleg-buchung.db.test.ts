// Datenbank-Tests: Paket „beleg“ – Buchung mit hochgeladenem Beleg, Beleg nachträglich, „Als Beleg buchen“ im Eingang,
// Filter „ohne Beleg“. Fehlerfälle: Buchung scheitert → kein Dokument und keine Datei; Datei scheitert → keine
// Buchung (Meldung am Feld `belegDatei`); Duplikat → vorhandenes Dokument; fremder Ort → 404 ohne abgelegte Datei.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { riesenPng } from "@/server/pdf/test-hilfe";
import { JOB_TEXT_AUSLESEN } from "@/server/jobs/warteschlange";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, sha256 } from "@/server/speicher";
import { aendereBuchungMitBeleg, BELEG_DATEI_FELD, bucheEingangAlsBeleg, legeBuchungMitBelegAn } from "./beleg-buchung";
import { leseBuchungFilter } from "./buchung-filter";
import { legeBuchungAn, listeBuchungen } from "./buchungen";
import { legeDokumentAn } from "./dokumente";
import { legeInEingangAb, listeEingang } from "./eingang";
import { finanzBestand } from "./finanz-test-hilfe";
import { bauePruefbestand } from "./sicht-test-hilfe";
import { testPdf } from "./test-pdf";
import { hatTestDatenbank } from "./test-hilfe";

const pdf = (text: string) => ({ name: "Rechnung Maler.pdf", inhalt: new Uint8Array(testPdf(text)) });
const handwerker = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "480,00", datum: "2025-03-14", beschreibung: "Maler Treppenhaus" };

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

describe.skipIf(!hatTestDatenbank)("Buchung mit Beleg (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-beleg-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("legt Buchung und Beleg in einem Schritt an: Rechnung am Ort, Titel aus der Beschreibung, Datum der Buchung, Text-Job", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const datei = pdf("Rechnung Maler 480 Euro");
    const { buchung, vorhanden } = await legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, ort: `wohnung:${b.wohnungA.id}` }, datei);
    expect(vorhanden).toBe(false);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: buchung.dokumentId! } });
    expect(dok).toMatchObject({ kategorie: "RECHNUNG", titel: "Maler Treppenhaus", wohnungId: b.wohnungA.id, dateiname: "Rechnung Maler.pdf", sha256: sha256(datei.inhalt) });
    expect(dok.datum?.toISOString().slice(0, 10)).toBe("2025-03-14");
    expect(await dateiVorhanden(dok.sha256)).toBe(true);
    expect(await db.job.count({ where: { typ: JOB_TEXT_AUSLESEN, nutzlast: { path: ["objekt"], equals: dok.id } } })).toBe(1);
    const audit = await db.auditLog.findMany({ where: { objektId: { in: [dok.id, buchung.id] } }, select: { aktion: true, objektArt: true } });
    expect(audit).toEqual(expect.arrayContaining([{ aktion: "anlegen", objektArt: "Dokument" }, { aktion: "anlegen", objektArt: "Buchung" }]));

    // Ohne Beschreibung: Titel aus Kategorie und Datum.
    const ohne = await legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, beschreibung: "", wohnobjektId: b.objekt.id }, pdf("Zweite Rechnung"));
    expect((await db.dokument.findUniqueOrThrow({ where: { id: ohne.buchung.dokumentId! } })).titel).toBe("Instandhaltung vom 14.03.2025");
  });

  it("Buchung scheitert → kein Dokument, keine Datei in der Ablage", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const datei = pdf("Rechnung, die nie gebucht wird");
    // Mietverhältnis einer anderen Wohnung: Fehler erst in der Transaktion, nach dem Ablegen der Datei.
    const f = await fehlerVon(
      legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, wohnungId: b.wohnungB.id, mietverhaeltnisId: b.mvA.id }, datei),
    );
    expect(f).toBeInstanceOf(EingabeFehler);
    expect((f as EingabeFehler).feldFehler.mietverhaeltnisId).toBeTruthy();
    expect(await db.dokument.count()).toBe(0);
    expect(await db.buchung.count()).toBe(0);
    expect(await dateiVorhanden(sha256(datei.inhalt))).toBe(false);
  });

  it("Datei scheitert (Typ, Bildmaße) → keine Buchung; Meldung am Dateifeld, zusammen mit Fehlern der Buchungsfelder", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const falsch = { name: "rechnung.pdf", inhalt: new TextEncoder().encode("kein PDF") };
    const f1 = (await fehlerVon(legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, wohnungId: b.wohnungA.id }, falsch))) as EingabeFehler;
    expect(f1).toBeInstanceOf(EingabeFehler);
    expect(Object.keys(f1.feldFehler)).toEqual([BELEG_DATEI_FELD]);

    const riesig = { name: "foto.png", inhalt: new Uint8Array(riesenPng()) };
    const f2 = (await fehlerVon(legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, betrag: "", wohnungId: b.wohnungA.id }, riesig))) as EingabeFehler;
    expect(f2.feldFehler[BELEG_DATEI_FELD]).toMatch(/Megapixel/);
    expect(f2.feldFehler.betrag).toBeTruthy();
    expect(await db.buchung.count()).toBe(0);
    expect(await db.dokument.count()).toBe(0);
    expect(await dateiVorhanden(sha256(riesig.inhalt))).toBe(false);
  });

  it("Duplikat: dieselbe Datei am Ort (auch an einem Mietverhältnis der Wohnung) wird verknüpft, nicht doppelt angelegt", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const datei = pdf("Rechnung Heizung");
    const alt = await legeDokumentAn(n.admin.sitzung, { kategorie: "KORRESPONDENZ", mietverhaeltnisId: b.mvA.id, titel: "Alt" }, datei);
    const r = await legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, wohnungId: b.wohnungA.id }, datei);
    expect(r).toMatchObject({ vorhanden: true, buchung: { dokumentId: alt.id } });
    expect(await db.dokument.count()).toBe(1);
    // An einer anderen Wohnung entsteht ein eigenes Dokument; die Datei bleibt eine.
    const andere = await legeBuchungMitBelegAn(n.editor.sitzung, { ...handwerker, wohnungId: b.wohnungB.id }, datei);
    expect(andere.vorhanden).toBe(false);
    expect(await db.dokument.count()).toBe(2);
    expect(await dateiVorhanden(sha256(datei.inhalt))).toBe(true);
  });

  it("Beleg nachträglich an einer Buchung ohne Beleg; Filter „ohne Beleg“ wie die Lücken der Jahresmappe", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const ort = { wohnungId: b.wohnungA.id };
    const ohne = await legeBuchungAn(n.admin.sitzung, { ...handwerker, ...ort });
    await legeBuchungAn(n.admin.sitzung, { ...ort, art: "EINNAHME", kategorie: "MIETE", betrag: "800", datum: "2025-03-01" });
    const filter = leseBuchungFilter({ beleg: "ohne" });
    expect(filter.ohneBeleg).toBe(true);
    expect(() => leseBuchungFilter({ beleg: "mit" })).toThrow(EingabeFehler);
    expect((await listeBuchungen(n.editor.sitzung, filter)).eintraege.map((x) => x.id)).toEqual([ohne.id]);

    const r = await aendereBuchungMitBeleg(n.editor.sitzung, ohne.id, 1, { ...handwerker, beschreibung: "Maler, Rechnung nachgereicht" }, pdf("Nachgereicht"));
    expect(r.buchung).toMatchObject({ version: 2, beschreibung: "Maler, Rechnung nachgereicht" });
    expect((await db.dokument.findUniqueOrThrow({ where: { id: r.buchung.dokumentId! } })).titel).toBe("Maler, Rechnung nachgereicht");
    expect((await listeBuchungen(n.editor.sitzung, filter)).gesamt).toBe(0);

    // Veraltete Version: Konflikt, kein zweites Dokument, keine Datei.
    const spaet = pdf("Zu spät");
    expect(await fehlerVon(aendereBuchungMitBeleg(n.editor.sitzung, ohne.id, 1, handwerker, spaet))).toBeInstanceOf(KonfliktFehler);
    expect(await db.dokument.count()).toBe(1);
    expect(await dateiVorhanden(sha256(spaet.inhalt))).toBe(false);
  });

  it("Rechte: Betrachter 403; fremder Ort und fremde Buchung → 404 ohne abgelegte Datei", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const datei = pdf("Rechte");
    expect(await fehlerVon(legeBuchungMitBelegAn(n.viewer.sitzung, { ...handwerker, wohnungId: b.wohnungA.id }, datei))).toBeInstanceOf(VerbotenFehler);

    const p = await bauePruefbestand(n.admin.sitzung);
    const vorher = await db.dokument.count();
    const fremd = pdf("Fremder Ort");
    const f1 = await fehlerVon(legeBuchungMitBelegAn(p.erna, { ...handwerker, wohnungId: p.fremd.w2.id }, fremd));
    expect(f1).toBeInstanceOf(NichtGefundenFehler);
    const f2 = await fehlerVon(aendereBuchungMitBeleg(p.erna, p.fremd.bu.id, 1, handwerker, fremd));
    expect(f2).toBeInstanceOf(NichtGefundenFehler);
    expect(await dateiVorhanden(sha256(fremd.inhalt))).toBe(false);
    expect(await db.dokument.count()).toBe(vorher);
    // Am eigenen Ort geht es (eingeschränkte Person mit Änderungsrecht).
    const eigen = await legeBuchungMitBelegAn(p.erna, { ...handwerker, wohnungId: p.eigen.w1.id }, fremd);
    expect(eigen.buchung.dokumentId).toBeTruthy();
  });

  it("Eingang „Als Beleg buchen“: Dokument und Buchung in einem Schritt, Eintrag erledigt; Fehler lassen den Eintrag stehen", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const datei = pdf("Quittung Baumarkt");
    await legeInEingangAb(n.editor.sitzung, [{ ...datei, name: "IMG_0815.pdf" }], { titel: "Baumarkt" });
    const [e] = await listeEingang(n.editor.sitzung);

    // Buchung ungültig → nichts angelegt, Eintrag bleibt.
    expect(await fehlerVon(bucheEingangAlsBeleg(n.editor.sitzung, e.id, { ...handwerker, betrag: "", wohnungId: b.wohnungA.id }))).toBeInstanceOf(EingabeFehler);
    // Fremde Person: der Eintrag ist unbekannt.
    expect(await fehlerVon(bucheEingangAlsBeleg(n.admin.sitzung, e.id, { ...handwerker, wohnungId: b.wohnungA.id }))).toBeInstanceOf(NichtGefundenFehler);
    expect(await listeEingang(n.editor.sitzung)).toHaveLength(1);
    expect(await db.dokument.count()).toBe(0);

    const r = await bucheEingangAlsBeleg(n.editor.sitzung, e.id, { ...handwerker, beschreibung: "", ort: `wohnobjekt:${b.objekt.id}` });
    expect(r.vorhanden).toBe(false);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r.buchung.dokumentId! } });
    expect(dok).toMatchObject({ kategorie: "RECHNUNG", titel: "Baumarkt", wohnobjektId: b.objekt.id, dateiname: "IMG_0815.pdf" });
    expect(await listeEingang(n.editor.sitzung)).toEqual([]);
    expect(await dateiVorhanden(dok.sha256)).toBe(true);
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "eingang-zuordnen", objektId: e.id } });
    expect(audit.details).toMatchObject({ dokumentId: dok.id, buchungId: r.buchung.id });

    // Dieselbe Datei noch einmal über den Eingang: vorhandenes Dokument wird verknüpft.
    await legeInEingangAb(n.editor.sitzung, [datei]);
    const [e2] = await listeEingang(n.editor.sitzung);
    const r2 = await bucheEingangAlsBeleg(n.editor.sitzung, e2.id, { ...handwerker, wohnobjektId: b.objekt.id });
    expect(r2).toMatchObject({ vorhanden: true, buchung: { dokumentId: dok.id } });
    expect(await db.dokument.count()).toBe(1);
  });
});
