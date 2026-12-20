import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bereinigeDateiname, darfInlineAnzeigen, dateiPfad, erkenneTyp, MAX_GROESSE, pruefeDatei, sha256 } from "./speicher";

const bytes = (...b: number[]) => new Uint8Array(b);
const text = (s: string) => new TextEncoder().encode(s);
const pdf = text("%PDF-1.7\n%âãÏÓ\n1 0 obj\n");
const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13);
const jpeg = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 16);
const webp = new Uint8Array([...text("RIFF"), 0x24, 0, 0, 0, ...text("WEBPVP8 ")]);
const exe = bytes(0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00);

describe("erkenneTyp (Signatur)", () => {
  it("erkennt PDF, JPEG, PNG, WebP und Klartext", () => {
    expect(erkenneTyp(pdf)).toBe("application/pdf");
    expect(erkenneTyp(jpeg)).toBe("image/jpeg");
    expect(erkenneTyp(png)).toBe("image/png");
    expect(erkenneTyp(webp)).toBe("image/webp");
    expect(erkenneTyp(bytes(0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0))).toBe("image/tiff");
    expect(erkenneTyp(bytes(0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8))).toBe("image/tiff");
    expect(erkenneTyp(bytes(0x49, 0x49, 0x2b, 0x00, 8, 0, 0, 0))).toBeNull(); // BigTIFF
    expect(erkenneTyp(text("Hallo Welt\nÄÖÜ ß\n"))).toBe("text/plain");
  });

  it("lehnt Binärdaten und ungültiges UTF-8 ab", () => {
    expect(erkenneTyp(exe)).toBeNull();
    expect(erkenneTyp(bytes(0xc3, 0x28, 0x41))).toBeNull();
    expect(erkenneTyp(text("abc\u0000def"))).toBeNull();
    expect(erkenneTyp(new Uint8Array())).toBeNull();
    expect(erkenneTyp(text("RIFF1234AVI "))).toBe("text/plain");
  });
});

describe("pruefeDatei", () => {
  it("akzeptiert passende Endung", () => {
    expect(pruefeDatei(pdf, "Kaufvertrag.PDF")).toEqual({ ok: true, mimeTyp: "application/pdf" });
    expect(pruefeDatei(jpeg, "foto.jpeg")).toEqual({ ok: true, mimeTyp: "image/jpeg" });
    expect(pruefeDatei(text("x"), "notiz.txt")).toEqual({ ok: true, mimeTyp: "text/plain" });
    const tiff = bytes(0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0);
    expect(pruefeDatei(tiff, "Scan.TIF")).toEqual({ ok: true, mimeTyp: "image/tiff" });
    expect(pruefeDatei(tiff, "scan.tiff")).toEqual({ ok: true, mimeTyp: "image/tiff" });
    expect(pruefeDatei(tiff, "scan.png")).toMatchObject({ ok: false });
  });

  it("lehnt eine als PDF getarnte Datei ab", () => {
    expect(pruefeDatei(exe, "rechnung.pdf")).toMatchObject({ ok: false, meldung: expect.stringMatching(/nicht erlaubt/) });
    expect(pruefeDatei(png, "rechnung.pdf")).toMatchObject({ ok: false, meldung: expect.stringMatching(/passt nicht/) });
    expect(pruefeDatei(text("<html>"), "rechnung.pdf")).toMatchObject({ ok: false });
    expect(pruefeDatei(text("<svg/>"), "bild.svg")).toMatchObject({ ok: false });
  });

  it("lehnt leere und zu große Dateien ab", () => {
    expect(pruefeDatei(new Uint8Array(), "a.pdf")).toMatchObject({ ok: false, meldung: "Die Datei ist leer." });
    const gross = new Uint8Array(MAX_GROESSE + 1);
    gross.set(pdf);
    expect(pruefeDatei(gross, "a.pdf")).toMatchObject({ ok: false, meldung: expect.stringMatching(/25 MB/) });
  });
});

describe("Pfadbildung der Ablage", () => {
  const hash = sha256(text("Inhalt"));

  it("legt unter <erste 2 Zeichen>/<sha256> ab", () => {
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(dateiPfad(hash, "/ablage")).toBe(join("/ablage", hash.slice(0, 2), hash));
  });

  it("wirft bei allem, was kein SHA-256 ist (kein Pfad aus Nutzereingaben)", () => {
    for (const boese of ["../../etc/passwd", `${hash.slice(0, 62)}/x`, hash.toUpperCase(), "", `${hash}0`]) {
      expect(() => dateiPfad(boese, "/ablage")).toThrow();
    }
  });
});

describe("Dateiname und Anzeige", () => {
  it("bereinigt Pfade, Anführungszeichen und Steuerzeichen", () => {
    expect(bereinigeDateiname("C:\\Users\\x\\Ab\"rech\u0007nung.pdf")).toBe("Abrechnung.pdf");
    expect(bereinigeDateiname("../../")).toBe("datei");
  });

  it("nur PDF und Bilder inline", () => {
    expect(darfInlineAnzeigen("application/pdf")).toBe(true);
    expect(darfInlineAnzeigen("image/png")).toBe(true);
    expect(darfInlineAnzeigen("text/plain")).toBe(false);
    expect(darfInlineAnzeigen("image/tiff")).toBe(false);
  });
});
