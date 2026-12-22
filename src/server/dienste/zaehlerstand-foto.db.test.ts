// Zählerstand mit Foto (Paket „kaution“) gegen DATABASE_URL_TEST: Hochladen beim Erfassen und Bearbeiten, Prüfung der
// Datei (nur Bilder, Bildmaße), fremder Ort ohne abgelegte Datei, Dokument bleibt beim Löschen des Stands.

import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { testPdf } from "./test-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { legeZaehlerAn } from "./zaehler";
import { aendereZaehlerstandMitFoto, legeZaehlerstandMitFotoAn } from "./zaehlerstand-foto";
import { loescheZaehlerstand } from "./zaehlerstaende";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

describe.skipIf(!hatTestDatenbank)("Zählerstand mit Foto (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-zaehlerfoto-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Foto beim Erfassen und Bearbeiten; Prüfung; Löschen des Stands lässt das Dokument", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const zaehler = await legeZaehlerAn(ed, { ort: `wohnung:${wohnung.id}`, art: "WASSER_KALT", nummer: "W-7" });
    const allgemein = await legeZaehlerAn(ed, { ort: `wohnobjekt:${objekt.id}`, art: "STROM", nummer: "TH-1" });

    const s = await legeZaehlerstandMitFotoAn(ed, zaehler.id, { datum: "2026-12-01", stand: "123,4", quelle: "ABLESUNG" }, { name: "ablesung.png", inhalt: testPng(60, 40) });
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: s.dokumentId! } });
    expect(dok).toMatchObject({ wohnungId: wohnung.id, kategorie: "PROTOKOLL", mimeTyp: "image/png", titel: "Zählerfoto Kaltwasser W-7 vom 01.12.2026" });
    expect(await db.auditLog.count({ where: { objektArt: "Zaehlerstand", aktion: "anlegen", objektId: s.id } })).toBe(1);

    // Allgemeinzähler: Dokument am Wohnobjekt
    const a = await legeZaehlerstandMitFotoAn(ed, allgemein.id, { datum: "2026-12-01", stand: "5" }, { name: "th.png", inhalt: testPng(30, 30) });
    expect(await db.dokument.findUniqueOrThrow({ where: { id: a.dokumentId! } })).toMatchObject({ wohnobjektId: objekt.id, wohnungId: null });

    // Kein Bild, zu groß, Feldfehler zusammen
    const pdf = await fehlerVon(legeZaehlerstandMitFotoAn(ed, zaehler.id, { datum: "", stand: "1" }, { name: "x.pdf", inhalt: testPdf("Hallo") }));
    expect(pdf).toBeInstanceOf(EingabeFehler);
    expect(Object.keys((pdf as EingabeFehler).feldFehler).sort()).toEqual(["datum", "foto"]);
    expect(await fehlerVon(legeZaehlerstandMitFotoAn(ed, zaehler.id, { datum: "2026-12-02", stand: "1" }, { name: "r.png", inhalt: riesenPng() }))).toBeInstanceOf(EingabeFehler);

    // Fremder Ort (Betrachter ohne Schreibrecht bzw. unbekannter Zähler) → keine Datei abgelegt
    const vorher = (await readdir(ablage, { recursive: true })).length;
    expect(await fehlerVon(legeZaehlerstandMitFotoAn(ed, "gibt-es-nicht", { datum: "2026-12-02", stand: "1" }, { name: "c.png", inhalt: testPng(20, 21) }))).toBeInstanceOf(NichtGefundenFehler);
    expect((await readdir(ablage, { recursive: true })).length).toBe(vorher);

    // Bearbeiten mit neuem Foto ersetzt den Verweis; das alte Dokument bleibt
    const neu = await aendereZaehlerstandMitFoto(ed, s.id, String(s.version), { datum: "2026-12-01", stand: "123,5", quelle: "ABLESUNG" }, { name: "neu.png", inhalt: testPng(61, 40) });
    expect(neu.dokumentId).not.toBe(s.dokumentId);
    expect(await db.dokument.count({ where: { id: s.dokumentId! } })).toBe(1);
    // Bearbeiten ohne Foto und ohne dokumentId lässt den Verweis
    const ohne = await aendereZaehlerstandMitFoto(ed, s.id, String(neu.version), { datum: "2026-12-01", stand: "123,6", quelle: "ABLESUNG" }, null);
    expect(ohne.dokumentId).toBe(neu.dokumentId);

    await loescheZaehlerstand(n.admin.sitzung, s.id);
    expect(await db.dokument.count({ where: { id: neu.dokumentId! } })).toBe(1);
  });
});
