// Paket „nacharbeit8“: Zuordnen aus dem Eingang mit und ohne Zuschnitt. Ohne Zuschnitt wird die Datei Byte für Byte abgelegt, samt
// Angaben der Kamera; mit Zuschnitt verschwindet das Original erst nach dem erfolgreichen Ablegen.

import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EingabeFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { bucheEingangAlsBeleg } from "./beleg-buchung";
import { legeInEingangAb } from "./eingang";
import { ordneEingangZu } from "./eingang-zuordnen";
import { finanzBestand } from "./finanz-test-hilfe";
import { fuegeEingangZusammen } from "./fotos-dokument";
import { hatTestDatenbank } from "./test-hilfe";

/** Einfarbiges Foto mit erfundener Kamera-Angabe */
async function foto(width: number, height: number, r: number): Promise<Uint8Array> {
  const bild = sharp({ create: { width, height, channels: 3, background: { r, g: 90, b: 90 } } }).withExif({ IFD0: { Model: "Testkamera" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } });
  return new Uint8Array(await bild.jpeg().toBuffer());
}

describe.skipIf(!hatTestDatenbank)("Eingang mit Zuschnitt (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeEach(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-zuschnitt-"));
    process.env.DATA_DIR = ablage;
  });
  afterEach(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  const anzahlDateien = async () => (await readdir(join(ablage, "files"), { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).length;
  const lege = async (name: string, inhalt: Uint8Array) => (await legeInEingangAb(n.editor.sitzung, [{ name, inhalt }])).angelegt[0];
  const buchung = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "80", datum: "2025-03-01" };

  it("ohne Zuschnitt: Byte für Byte dieselbe Datei mit allen Angaben", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const roh = await foto(3000, 2000, 1);
    const dok = await ordneEingangZu(n.editor.sitzung, await lege("IMG_1.jpg", roh), { kategorie: "SONSTIGES", wohnungId: b.wohnungA.id });
    expect([dok.sha256, dok.dateiname, dok.groesse]).toEqual([sha256(roh), "IMG_1.jpg", roh.length]);
    expect((await leseAbgelegteDatei(dok.sha256)).includes("Testkamera")).toBe(true);
  });

  it("mit Zuschnitt: ersetzt das Bild erst mit dem Ablegen, unverändert gespeichert; Fehler lassen den Eintrag stehen; nie über Keys", async () => {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(n.admin.sitzung);
    const ziel = { kategorie: "KORRESPONDENZ", wohnungId: b.wohnungA.id };
    const roh = await foto(900, 600, 2);
    const id = await lege("scan.jpg", roh);
    const zuschnitt = { name: "scan.jpg", inhalt: await foto(500, 700, 3) };

    await expect(ordneEingangZu({ ...ed, art: "key" } as typeof ed, id, ziel, zuschnitt)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(ordneEingangZu(ed, id, ziel, { name: "x.txt", inhalt: new TextEncoder().encode("kein Bild") })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(ordneEingangZu(ed, id, ziel, { ...zuschnitt, name: "scan.png" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(ordneEingangZu(ed, id, { ...ziel, wohnungId: "gibtsnicht" }, zuschnitt)).rejects.toThrow();
    expect([(await db.eingangsDatei.findUniqueOrThrow({ where: { id } })).sha256, await dateiVorhanden(sha256(roh)), await anzahlDateien()]).toEqual([sha256(roh), true, 1]);

    const dok = await ordneEingangZu(ed, id, ziel, zuschnitt);
    expect([dok.dateiname, dok.mimeTyp, dok.sha256]).toEqual(["scan.jpg", "image/jpeg", sha256(zuschnitt.inhalt)]);
    expect([await dateiVorhanden(sha256(roh)), await anzahlDateien(), await db.eingangsDatei.count()]).toEqual([false, 1, 0]);

    const text = await lege("brief.txt", new TextEncoder().encode("Text"));
    await expect(ordneEingangZu(ed, text, ziel, zuschnitt)).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("als Beleg buchen und zu einem PDF zusammenfügen, je Bild mit oder ohne Zuschnitt", async () => {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(n.admin.sitzung);
    const zuschnitt = { name: "z.jpg", inhalt: await foto(500, 700, 4) };
    const r = await bucheEingangAlsBeleg(ed, await lege("beleg.jpg", await foto(900, 600, 5)), { wohnungId: b.wohnungA.id, ...buchung }, zuschnitt);
    expect((await db.dokument.findUniqueOrThrow({ where: { id: r.buchung.dokumentId! } })).sha256).toBe(sha256(zuschnitt.inhalt));
    const [s1, s2] = [await lege("s1.jpg", await foto(900, 600, 6)), await lege("s2.jpg", await foto(900, 600, 7))];
    const pdf = await fuegeEingangZusammen(ed, [s1, s2], {}, new Map([[s2, zuschnitt]]));
    const { sha256: hash } = await db.eingangsDatei.findUniqueOrThrow({ where: { id: pdf.id } });
    const seiten = (await PDFDocument.load(await leseAbgelegteDatei(hash))).getPages().map((x) => (x.getWidth() > x.getHeight() ? "quer" : "hoch"));
    expect(seiten).toEqual(["quer", "hoch"]);
  });
});
