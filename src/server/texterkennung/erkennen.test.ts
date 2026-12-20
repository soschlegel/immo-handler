// Texterkennung mit nachgestellten Programmen: Seitenlimit, Zeitlimit, Fehler, fehlendes Programm, Aufräumen.

import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { testPdf } from "@/server/dienste/test-pdf";
import { setzeAufrufer } from "./aufrufer";
import { bildMasse } from "./bildmasse";
import { ocrEinstellungen } from "./einstellungen";
import { erkenneText, OcrFehler, OcrNichtVerfuegbarFehler } from "./erkennen";
import { pngKopf, testAufrufer, type TestProgramme } from "./test-aufrufer";
import { texterkennungVerfuegbar, vergissVerfuegbarkeit } from "./verfuegbar";

const pdf = testPdf(" ");
const grenzen = { ...ocrEinstellungen({}), maxSeiten: 3 };

function mit(p: TestProgramme = {}) {
  const t = testAufrufer(p);
  setzeAufrufer(t.aufrufer);
  vergissVerfuegbarkeit();
  return t;
}

afterEach(() => {
  setzeAufrufer();
  vergissVerfuegbarkeit();
  delete process.env.OCR_ENABLED;
});

describe("Texterkennung", () => {
  it("erkennt ein PDF Seite für Seite, ohne Shell, mit nice und räumt den Arbeitsordner auf", async () => {
    const t = mit({ seiten: 2 });
    const e = await erkenneText(pdf, "application/pdf", grenzen);
    expect(e).toMatchObject({ seiten: 2, seitenGesamt: 2, abgebrochen: null });
    expect(e.text).toContain("Seite 1:");
    expect(e.text).toContain("Seite 2:");
    expect(e.text).not.toContain("\f");
    const tess = t.aufrufe.filter((a) => a.startsWith("nice -n 19 tesseract") && a.includes("stdout"));
    expect(tess).toHaveLength(2);
    expect(tess[0]).toContain("-l deu --psm 1");
    expect(t.aufrufe.some((a) => a.includes("pdftoppm -f 1 -l 1 -singlefile -gray -scale-to 3508"))).toBe(true);
    expect(t.ordner.size).toBe(1);
    for (const o of t.ordner) expect(existsSync(o)).toBe(false);
  });

  it("verarbeitet nur die ersten N Seiten", async () => {
    mit({ seiten: 7 });
    const e = await erkenneText(pdf, "application/pdf", grenzen);
    expect(e).toMatchObject({ seiten: 3, seitenGesamt: 7, abgebrochen: "seitenlimit" });
  });

  it("ohne osd-Daten Seitenaufteilung 3, ohne nice direkt", async () => {
    const t = mit({ sprachen: ["deu"], nice: false });
    await erkenneText(pngKopf(2000, 1500), "image/png", grenzen);
    expect(t.aufrufe.at(-1)).toMatch(/^tesseract .*bild\.png stdout -l deu --psm 3$/);
  });

  it("Zeitlimit: endgültiger Fehler, Arbeitsordner trotzdem weg", async () => {
    const t = mit({ seiten: 2, zeitlimitBeiSeite: 1 });
    const fehler = await erkenneText(pdf, "application/pdf", grenzen).catch((f: unknown) => f);
    expect(fehler).toBeInstanceOf(OcrFehler);
    expect((fehler as OcrFehler).endgueltig).toBe(true);
    expect((fehler as Error).message).toContain("Zeitlimit");
    for (const o of t.ordner) expect(existsSync(o)).toBe(false);
  });

  it("Fehler von tesseract: wiederholbar", async () => {
    mit({ fehlerBeiSeite: 1 });
    const fehler = await erkenneText(pdf, "application/pdf", grenzen).catch((f: unknown) => f);
    expect(fehler).toBeInstanceOf(OcrFehler);
    expect((fehler as OcrFehler).endgueltig).toBe(false);
  });

  it("fehlendes Programm, fehlende Sprache, ausgeschaltet: nicht verfügbar", async () => {
    mit({ vorhanden: false });
    expect(await texterkennungVerfuegbar()).toMatchObject({ verfuegbar: false, grund: "fehlt" });
    await expect(erkenneText(pdf, "application/pdf", grenzen)).rejects.toBeInstanceOf(OcrNichtVerfuegbarFehler);
    mit({ sprachen: ["eng"] });
    expect(await texterkennungVerfuegbar()).toMatchObject({ verfuegbar: false, grund: "sprache" });
    process.env.OCR_ENABLED = "false";
    const t = mit();
    expect(await texterkennungVerfuegbar()).toMatchObject({ verfuegbar: false, grund: "ausgeschaltet" });
    expect(t.aufrufe).toHaveLength(0);
  });

  it("Größenlimit und Bildmaße", async () => {
    const t = mit();
    await expect(erkenneText(pdf, "application/pdf", { ...grenzen, maxBytes: 10 })).rejects.toThrow(/zu groß/);
    await expect(erkenneText(pngKopf(400, 300), "image/png", grenzen)).rejects.toThrow(/zu klein/);
    await expect(erkenneText(pngKopf(20000, 20000), "image/png", grenzen)).rejects.toThrow(/zu groß/);
    await expect(erkenneText(Buffer.from("kaputt"), "image/png", grenzen)).rejects.toThrow(/nicht lesbar/);
    expect(t.aufrufe.filter((a) => a.includes("stdout"))).toHaveLength(0);
  });

  it("liest Maße aus PNG, JPEG und WebP", () => {
    expect(bildMasse(pngKopf(1234, 567), "image/png")).toEqual({ breite: 1234, hoehe: 567 });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(bildMasse(jpeg, "image/jpeg")).toEqual({ breite: 800, hoehe: 600 });
    const vp8x = Buffer.alloc(30);
    vp8x.write("RIFF", 0, "latin1");
    vp8x.write("WEBPVP8X", 8, "latin1");
    vp8x.writeUIntLE(1999, 24, 3);
    vp8x.writeUIntLE(999, 27, 3);
    expect(bildMasse(vp8x, "image/webp")).toEqual({ breite: 2000, hoehe: 1000 });
    expect(bildMasse(Buffer.from("x"), "image/jpeg")).toBeNull();
  });

  it("Einstellungen: Standard, Grenzen, Schalter", () => {
    expect(ocrEinstellungen({})).toMatchObject({ eingeschaltet: true, maxSeiten: 20, maxBytes: 25 * 1024 * 1024, zeitlimitMs: 120_000 });
    expect(ocrEinstellungen({ OCR_ENABLED: "false", OCR_MAX_PAGES: "0", OCR_TIMEOUT_SECONDS: "9999", OCR_MAX_MB: "abc" })).toMatchObject({
      eingeschaltet: false,
      maxSeiten: 1,
      zeitlimitMs: 540_000,
      maxBytes: 25 * 1024 * 1024,
    });
  });
});
