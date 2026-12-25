// Metadaten aus Bildern entfernen (Paket „nacharbeit8“): Bilder mit erfundenen Ortsdaten, selbst erzeugt.

import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MELDUNG_BILD_UNLESBAR, ohneMetadaten, verlangeOhneMetadaten } from "./bild-metadaten";
import { kodiereNeu } from "./bild-neu";
import { gpsBild, hatOrtsdaten } from "./gps-test-hilfe";
import { sha256 } from "./speicher";

const pixel = async (b: Uint8Array) => (await sharp(b).raw().toBuffer()).toString("base64");

describe("ohneMetadaten", () => {
  it.each(["jpeg", "png", "webp"] as const)("%s: EXIF samt Ort und Gerät weg, Pixel und Drehung gleich, zweiter Lauf ändert nichts", async (format) => {
    const roh = await gpsBild({ format, drehung: 6 });
    expect(hatOrtsdaten(roh)).toBe(true);
    const neu = ohneMetadaten(roh, `image/${format}`)!;
    expect(hatOrtsdaten(neu)).toBe(false);
    expect(await pixel(neu)).toBe(await pixel(roh));
    expect((await sharp(neu).metadata()).orientation).toBe(6);
    expect(ohneMetadaten(neu, `image/${format}`)).toBe(neu);
    const gerade = ohneMetadaten(await gpsBild({ format }), `image/${format}`)!;
    expect((await sharp(gerade).metadata()).exif).toBeUndefined();
  });

  it("PNG und WebP behalten die Transparenz", async () => {
    for (const format of ["png", "webp"] as const) {
      const neu = ohneMetadaten(await gpsBild({ format, transparent: true }), `image/${format}`)!;
      expect((await sharp(neu).metadata()).hasAlpha).toBe(true);
    }
  });

  it("alles hinter dem Bildende fällt weg", async () => {
    const roh = await gpsBild({ format: "jpeg" });
    const sauber = ohneMetadaten(roh, "image/jpeg")!;
    expect(ohneMetadaten(new Uint8Array(Buffer.concat([sauber, roh])), "image/jpeg")).toEqual(sauber);
  });

  it("nicht lesbar: ohne Spuren unverändert, mit EXIF nie das Original", async () => {
    const kaputt = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
    expect(ohneMetadaten(kaputt, "image/jpeg")).toBe(kaputt);
    const mitExif = (await gpsBild({ format: "jpeg" })).slice(0, 80);
    expect(ohneMetadaten(mitExif, "image/jpeg")).toBeNull();
    expect(() => verlangeOhneMetadaten(mitExif, "image/jpeg", "foto")).toThrow(expect.objectContaining({ feldFehler: { foto: MELDUNG_BILD_UNLESBAR } }));
    const pdf = new Uint8Array(Buffer.from("%PDF-1.7 Exif\0"));
    expect(ohneMetadaten(pdf, "application/pdf")).toBe(pdf);
  });
});

describe("kodiereNeu", () => {
  it("JPEG: gedreht, höchstens 2200 px, ohne Metadaten; derselbe Hash bei gleicher Datei und nach dem zweiten Lauf", async () => {
    const roh = await gpsBild({ format: "jpeg", drehung: 6, breite: 3000, hoehe: 2000 });
    const a = await kodiereNeu({ name: "IMG_1.JPG", inhalt: roh });
    const m = await sharp(a.inhalt).metadata();
    expect([m.format, m.width, m.height, m.exif, m.orientation]).toEqual(["jpeg", 1467, 2200, undefined, undefined]);
    expect([a.name, a.urHash]).toEqual(["IMG_1.JPG", sha256(roh)]);
    expect(sha256((await kodiereNeu({ name: "b.jpg", inhalt: roh })).inhalt)).toBe(sha256(a.inhalt));
    expect((await kodiereNeu(a)).inhalt).toBe(a.inhalt);
  });

  it("PNG und WebP: Format und Pixel bleiben; pixelBehalten gilt auch für JPEG; PDF und kaputte Endung unverändert", async () => {
    for (const format of ["png", "webp"] as const) {
      const roh = await gpsBild({ format, breite: 2600, hoehe: 100, transparent: true });
      const neu = (await kodiereNeu({ name: `plan.${format}`, inhalt: roh })).inhalt;
      expect(hatOrtsdaten(neu)).toBe(false);
      expect(await pixel(neu)).toBe(await pixel(roh));
    }
    const gross = await gpsBild({ format: "jpeg", breite: 3000, hoehe: 400 });
    const grundriss = (await kodiereNeu({ name: "g.jpg", inhalt: gross }, { pixelBehalten: true })).inhalt;
    expect([(await sharp(grundriss).metadata()).width, hatOrtsdaten(grundriss)]).toEqual([3000, false]);
    const pdf = { name: "a.pdf", inhalt: new Uint8Array(Buffer.from("%PDF-1.7")) };
    expect(await kodiereNeu(pdf)).toBe(pdf);
    const falsch = { name: "a.png", inhalt: gross };
    expect(await kodiereNeu(falsch)).toBe(falsch);
  });
});
