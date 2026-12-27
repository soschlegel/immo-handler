// Datenbank-Tests: tägliche Wartung (alte Jobs löschen, Ablage mit der Datenbank abgleichen).

import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { ablageStand } from "@/server/dienste/wartung";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank } from "@/server/dienste/test-hilfe";
import { holeDokument, legeDokumentAn } from "@/server/dienste/dokumente";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { planeWartung } from "@/server/jobs/arten/wartung";
import { dateiPfad, sha256 } from "@/server/speicher";
import { pruefeAblage } from "./ablage";
import { raeumeJobsAuf } from "./jobs";

const TAG = 24 * 60 * 60 * 1000;

describe.skipIf(!hatTestDatenbank)("Wartung (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-wartung-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("löscht erledigte und fehlgeschlagene Jobs älter als 30 Tage, offene und laufende bleiben", async () => {
    const alt = new Date(Date.now() - 31 * TAG);
    await db.job.createMany({
      data: [
        { typ: "t", nutzlast: { objekt: "a" }, status: "FERTIG" },
        { typ: "t", nutzlast: { objekt: "b" }, status: "FEHLER" },
        { typ: "t", nutzlast: { objekt: "c" }, status: "OFFEN" },
        { typ: "t", nutzlast: { objekt: "d" }, status: "LAEUFT" },
        { typ: "t", nutzlast: { objekt: "e" }, status: "FERTIG" },
      ],
    });
    await db.$executeRaw`UPDATE "Job" SET "geaendertAm" = ${alt} WHERE nutzlast->>'objekt' IN ('a','b','c','d')`;
    expect(await raeumeJobsAuf()).toBe(2);
    expect((await db.job.findMany({ select: { nutzlast: true } })).map((j) => (j.nutzlast as { objekt: string }).objekt).sort()).toEqual(["c", "d", "e"]);
  });

  it("KI-Fehler eines Dokuments ohne gespeicherten Job: fester Text statt keiner Meldung", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const d = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: o.id }, { name: "a.txt", inhalt: Buffer.from("Hallo Welt") });
    await db.dokument.update({ where: { id: d.id }, data: { kiStatus: "FEHLER", kiFehler: null } });
    expect((await holeDokument(admin, d.id)).kiFehler).toMatch(/fehlgeschlagen/);
  });

  it("Ablage: .tmp älter als eine Stunde gelöscht; ohne Verweis und ohne Datei nur gezählt; neue Dateien zählen nicht", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const d = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: o.id }, { name: "a.txt", inhalt: Buffer.from("Inhalt eins") });
    const fehlt = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: o.id }, { name: "b.txt", inhalt: Buffer.from("Inhalt zwei") });
    await rm(dateiPfad(fehlt.sha256));
    const lege = async (inhalt: string, alterMs: number, endung = "") => {
      const hash = sha256(Buffer.from(inhalt));
      const pfad = dateiPfad(hash) + endung;
      await mkdir(join(pfad, ".."), { recursive: true });
      await writeFile(pfad, inhalt);
      const t = new Date(Date.now() - alterMs);
      await utimes(pfad, t, t);
      return pfad;
    };
    const waise = await lege("verwaist", 2 * TAG);
    // Schreiben an Interessenten und Unterschriftsbilder zählen als Verweis
    await lege("Mietangebot", 2 * TAG);
    await lege("Unterschrift", 2 * TAG);
    const w = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: "WE 1" } });
    await db.interessent.create({ data: { wohnungId: w.id, standSeit: new Date("2026-01-01"), schreiben: { create: { art: "MIETANGEBOT", dateiname: "a.pdf", groesse: 1, sha256: sha256(Buffer.from("Mietangebot")) } } } });
    await db.eigentuemer.create({ data: { name: "Otto Ohneort", anschrift: "Weg 3", unterschriftsbild: { create: { sha256: sha256(Buffer.from("Unterschrift")), breite: 1, hoehe: 1 } } } });
    await lege("ganz neu", 60_000);
    const tmpAlt = await lege("tmp alt", 2 * 60 * 60 * 1000, ".abc.tmp");
    const tmpNeu = await lege("tmp neu", 60_000, ".def.tmp");
    const alt = new Date(Date.now() - 2 * TAG);
    await utimes(dateiPfad(d.sha256), alt, alt);

    const r = await pruefeAblage();
    expect(r).toMatchObject({ ohneVerweis: { anzahl: 1, bytes: 8 }, ohneDatei: { anzahl: 1, beispiele: [{ art: "Dokument", id: fehlt.id }] }, tmpGeloescht: 1 });
    const { stat } = await import("node:fs/promises");
    await expect(stat(tmpAlt)).rejects.toThrow();
    await expect(stat(tmpNeu)).resolves.toBeTruthy();
    await expect(stat(waise)).resolves.toBeTruthy(); // nur gezählt, nicht gelöscht
    expect(await ablageStand(admin)).toMatchObject({ ohneVerweis: { anzahl: 1 }, ohneDatei: { anzahl: 1 } });
    await expect(ablageStand(editor)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("wird höchstens einmal am Tag eingeplant", async () => {
    expect(await planeWartung()).toBe(true);
    expect(await planeWartung()).toBe(false);
    await db.job.updateMany({ where: { typ: "wartung" }, data: { status: "FERTIG" } });
    expect(await planeWartung(new Date(Date.now() + 25 * 60 * 60 * 1000))).toBe(true);
  });
});
