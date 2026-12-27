// Unterschriftsbild im Schluss eines Schreibens (Paket „unterschrift“): verzerrungsfrei zwischen Gruß und Namen, der Block bleibt zusammen.

import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { briefAlsPdf, briefSatz, setzeBrief } from "./brief";
import { PdfSatz } from "./satz";
import { UNTERSCHRIFT_MASSE } from "./satz-typen";
import { lesePdf, testPng } from "./test-hilfe";
import { TEST_DATUM, testKaution, testMahnung } from "./test-schreiben";

/** Seiten (ab 0), auf denen ein Bild eingebunden ist. */
async function bildSeiten(pdf: Buffer): Promise<number[]> {
  const seiten = (await PDFDocument.load(pdf)).getPages();
  return seiten.flatMap((s, i) => {
    const x = s.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    return x && x.keys().length > 0 ? [i] : [];
  });
}

const O = { thema: "Test", erstelltAm: TEST_DATUM };
const BILD = testPng(600, 200);

describe("Unterschriftsbild im Schreiben", () => {
  it("steht auf der Seite mit Gruß und Namen, auch im Grenzbereich des Umbruchs", async () => {
    const briefe = [...[3, 11, 12, 13, 14, 15, 16].map((n) => testMahnung(n)), ...[7, 8, 9, 10, 11].map((n) => testKaution(n))];
    for (const b of briefe) {
      const pdf = await briefAlsPdf(b, { ...O, unterschrift: BILD });
      const { seiten } = await lesePdf(pdf);
      const mitGruss = seiten.findIndex((s) => s.includes("Mit freundlichen Grüßen"));
      expect(seiten[mitGruss]).toContain(b.unterschrift[0]);
      expect(await bildSeiten(pdf)).toEqual([mitGruss]);
    }
  });

  it("ohne Wahl enthält das PDF kein Bild", async () => {
    expect(await bildSeiten(await briefAlsPdf(testMahnung(3), O))).toEqual([]);
  });

  it("behält das Seitenverhältnis und bleibt in seiner Fläche", () => {
    for (const [breite, hoehe] of [[900, 100], [600, 200], [200, 400], [80, 20]]) {
      const satz = briefSatz(testMahnung(1), O);
      const gesetzt: { width: number; height: number }[] = [];
      const doc = satz.doc as unknown as { image: (...a: unknown[]) => unknown };
      const echt = doc.image.bind(doc);
      doc.image = (...a) => {
        gesetzt.push(a[3] as { width: number; height: number });
        return echt(...a);
      };
      setzeBrief(satz, testMahnung(1), testPng(breite, hoehe));
      expect(gesetzt).toHaveLength(1);
      expect(gesetzt[0].width / gesetzt[0].height).toBeCloseTo(breite / hoehe, 5);
      expect(gesetzt[0].width).toBeLessThanOrEqual(130);
      expect(gesetzt[0].height).toBeLessThanOrEqual(40);
    }
  });

  it("ein unlesbares Bild bricht ab, statt still zu fehlen", async () => {
    await expect(briefAlsPdf(testMahnung(1), { ...O, unterschrift: new Uint8Array([1, 2, 3]) })).rejects.toThrow("ließ sich nicht lesen");
  });
});

describe("Unterschriftsbild im Unterschriftsfeld", () => {
  it("bleibt mit bildMax klein, statt das halbe Blatt zu füllen", () => {
    for (const [breite, hoehe] of [[1600, 300], [600, 200], [200, 400]]) {
      const satz = new PdfSatz({ titel: "Test", kopfzeile: "Test", thema: "Test" });
      const gesetzt: { width: number; height: number }[] = [];
      const doc = satz.doc as unknown as { image: (...a: unknown[]) => unknown };
      const echt = doc.image.bind(doc);
      doc.image = (...a) => {
        gesetzt.push(a[3] as { width: number; height: number });
        return echt(...a);
      };
      satz.unterschriften([{ beschriftung: "Ort, Datum" }, { beschriftung: "Unterschrift", bild: testPng(breite, hoehe), bildMax: UNTERSCHRIFT_MASSE }], { hoehe: 56 });
      expect(gesetzt).toHaveLength(1);
      expect(gesetzt[0].width / gesetzt[0].height).toBeCloseTo(breite / hoehe, 5);
      expect(gesetzt[0].width).toBeLessThanOrEqual(130);
      expect(gesetzt[0].height).toBeLessThanOrEqual(40);
    }
  });
});
