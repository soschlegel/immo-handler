import { describe, expect, it } from "vitest";
import { bildAbmessungen, cidVerweise, einbettungsMerkmal, KLEINSTBILD_BYTES, pruefeBild } from "./bilder";
import { musterPng } from "./muster-bilder";

/** Kleinstes JPEG-Gerüst mit SOF0 (Abmessungen), aufgefüllt auf `groesse`. */
function jpeg(breite: number, hoehe: number, groesse = 60_000): Buffer {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, hoehe >> 8, hoehe & 0xff, breite >> 8, breite & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  const kopf = Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof]);
  return Buffer.concat([kopf, Buffer.alloc(Math.max(0, groesse - kopf.length - 2), 0x55), Buffer.from([0xff, 0xd9])]);
}

describe("bildAbmessungen", () => {
  it("liest PNG, JPEG, GIF und WebP", () => {
    expect(bildAbmessungen(musterPng(180, 60))).toEqual({ breite: 180, hoehe: 60 });
    expect(bildAbmessungen(jpeg(4032, 3024))).toEqual({ breite: 4032, hoehe: 3024 });
    expect(bildAbmessungen(Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0]))).toEqual({ breite: 1, hoehe: 1 });
    const webp = Buffer.alloc(30);
    webp.write("RIFF", 0, "ascii");
    webp.write("WEBP", 8, "ascii");
    webp.write("VP8X", 12, "ascii");
    webp.writeUIntLE(639, 24, 3);
    webp.writeUIntLE(479, 27, 3);
    expect(bildAbmessungen(webp)).toEqual({ breite: 640, hoehe: 480 });
    expect(bildAbmessungen(Buffer.from("%PDF-1.7"))).toBeNull();
  });
});

describe("einbettungsMerkmal", () => {
  const basis = { mimeTyp: "image/png", disposition: null, contentId: null, dateiname: "logo.png", verweise: new Set<string>() };
  it("inline, cid-Verweis (auch mit attachment), Content-ID, Outlook-Name", () => {
    expect(einbettungsMerkmal({ ...basis, disposition: 'inline; filename="IMG_1.JPG"' })).toBe("inline");
    expect(
      einbettungsMerkmal({ ...basis, disposition: "attachment", contentId: "<Image001.png@01DB>", verweise: cidVerweise('<img src="cid:image001.png@01DB">') }),
    ).toBe("cid-verweis");
    expect(einbettungsMerkmal({ ...basis, contentId: "<logo>" })).toBe("content-id");
    expect(einbettungsMerkmal({ ...basis, disposition: "attachment", dateiname: "image003.jpg" })).toBe("outlook-name");
  });
  it("gewöhnliche Anhänge und Nicht-Bilder ohne Merkmal (Gmail gibt auch Anhängen eine Content-ID)", () => {
    expect(einbettungsMerkmal({ ...basis, disposition: "attachment", contentId: "<f_abc>" })).toBeNull();
    expect(einbettungsMerkmal({ ...basis, mimeTyp: "application/pdf", disposition: "inline" })).toBeNull();
  });
});

describe("pruefeBild", () => {
  it("Kleinstbilder immer, kleine eingebettete Bilder übersprungen", () => {
    expect(pruefeBild({ mimeTyp: "image/png", inhalt: musterPng(16, 16), merkmal: null }).ueberspringen).toBe(true);
    const logo = musterPng(180, 60, 12_000);
    expect(logo.length).toBeGreaterThan(KLEINSTBILD_BYTES);
    const r = pruefeBild({ mimeTyp: "image/png", inhalt: logo, merkmal: "cid-verweis" });
    expect(r).toEqual({ ueberspringen: true, grund: expect.stringContaining("180 × 60 px") });
  });
  it("Fotos bleiben, auch inline gesendet (Apple Mail) oder in den Text eingefügt (Outlook image002.jpg)", () => {
    expect(pruefeBild({ mimeTyp: "image/jpeg", inhalt: jpeg(4032, 3024), merkmal: "inline" }).ueberspringen).toBe(false);
    expect(pruefeBild({ mimeTyp: "image/jpeg", inhalt: jpeg(1200, 900), merkmal: "outlook-name" }).ueberspringen).toBe(false);
  });
  it("kleines Bild ohne Merkmal bleibt (als Anhang gesendet); PDFs bleiben immer", () => {
    expect(pruefeBild({ mimeTyp: "image/png", inhalt: musterPng(180, 60, 12_000), merkmal: null }).ueberspringen).toBe(false);
    expect(pruefeBild({ mimeTyp: "application/pdf", inhalt: Buffer.alloc(10), merkmal: "inline" }).ueberspringen).toBe(false);
  });
  it("ohne lesbare Abmessungen entscheidet die Größe (50 KB)", () => {
    const unbekannt = Buffer.alloc(20_000, 1);
    expect(pruefeBild({ mimeTyp: "image/heic", inhalt: unbekannt, merkmal: "inline" }).ueberspringen).toBe(true);
    expect(pruefeBild({ mimeTyp: "image/heic", inhalt: Buffer.alloc(80_000, 1), merkmal: "inline" }).ueberspringen).toBe(false);
  });
});
