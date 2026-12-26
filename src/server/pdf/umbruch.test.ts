// Paket „umbruch“: Grußformel und Unterschrift bleiben mit dem letzten Absatz davor auf einer Seite; Seitenzahlen
// stimmen; kurze Schreiben bleiben einseitig. Erfundene Daten aus ./test-schreiben.ts.

import { describe, expect, it } from "vitest";
import type { Brief } from "@/lib/schreiben/brief";
import { nebenkostenAlsPdf } from "@/server/nebenkosten/pdf";
import { briefAlsPdf } from "./brief";
import { PdfSatz, type BlockTeil } from "./satz";
import { lesePdf } from "./test-hilfe";
import { TEST_AUFSTELLUNG, TEST_DATUM, testKaution, testMahnung, testNebenkostenSchreiben, type Beteiligte } from "./test-schreiben";

const normal = (s: string) => s.replace(/\u00A0/g, " ").replace(/\s+/g, " ");
const BETEILIGTE: Beteiligte[] = [{}, { zweiMieter: true, mehrereEigentuemer: true }];

/** Prüft: Auf der Seite mit dem Gruß steht auch das Ende des letzten Absatzes davor; „Seite n von m“ stimmt. */
async function pruefeSchluss(pdf: Buffer, letzterAbsatz: string, unterschrift: readonly string[]) {
  const { seiten } = await lesePdf(pdf);
  seiten.forEach((s, i) => expect(s).toContain(`Seite ${i + 1} von ${seiten.length}`));
  const mitGruss = seiten.map(normal).filter((s) => s.includes("Mit freundlichen Grüßen"));
  expect(mitGruss).toHaveLength(1);
  expect(mitGruss[0]).toContain(normal(letzterAbsatz).slice(-30));
  for (const name of unterschrift) expect(mitGruss[0]).toContain(normal(name));
  return seiten.length;
}

const alsPdf = (b: Brief) => briefAlsPdf(b, { thema: "Test", erstelltAm: TEST_DATUM });

// Viele PDFs je Test: unter Last (mehrere Prüfläufe nebeneinander) reichen 5 s nicht.
describe("Schluss der Schreiben (Paket „umbruch“)", { timeout: 30_000 }, () => {
  it("Mahnung mit 13, 14, 15 offenen Monaten: Gruß und Namen nie allein auf der letzten Seite", async () => {
    for (const b of BETEILIGTE) {
      for (const n of [13, 14, 15, 16]) {
        const brief = testMahnung(n, b);
        const seiten = await pruefeSchluss(await alsPdf(brief), brief.nachTabelle.at(-1)!, brief.unterschrift);
        expect(seiten).toBe(2);
      }
    }
  });

  it("Zahlungserinnerung im Grenzbereich, auch mit Zusatztext", async () => {
    for (const b of BETEILIGTE) {
      for (const n of [13, 14, 15, 16, 17]) {
        for (const zusatz of [undefined, "Wir haben Ihnen auch eine E-Mail geschickt."]) {
          const brief = testMahnung(n, { ...b, art: "ERINNERUNG", zusatz });
          await pruefeSchluss(await alsPdf(brief), brief.nachTabelle.at(-1)!, brief.unterschrift);
        }
      }
    }
  });

  it("Kautionsabrechnung mit vielen Bewegungen (Tabelle über zwei und drei Seiten)", async () => {
    for (const b of BETEILIGTE) {
      for (const n of [8, 9, 10, 11, 34, 35, 36, 37, 38]) {
        const brief = testKaution(n, b);
        await pruefeSchluss(await alsPdf(brief), brief.nachTabelle.at(-1)!, brief.unterschrift);
      }
    }
  });

  it("Anschreiben der Nebenkostenabrechnung: Gruß bleibt beim letzten Absatz, die Aufstellung folgt", async () => {
    for (const b of BETEILIGTE) {
      for (let n = 0; n <= 10; n++) {
        const s = testNebenkostenSchreiben(n, b);
        await pruefeSchluss(await nebenkostenAlsPdf(s, TEST_AUFSTELLUNG, { erstelltAm: TEST_DATUM }), s.nachTabelle.at(-1)!, s.unterschrift);
      }
    }
  });

  it("kurze Schreiben bleiben einseitig", async () => {
    for (const b of BETEILIGTE) {
      for (const n of [1, 3, 6, 10]) {
        expect((await lesePdf(await alsPdf(testMahnung(n, b)))).seiten).toHaveLength(1);
        expect((await lesePdf(await alsPdf(testMahnung(n, { ...b, art: "ERINNERUNG" })))).seiten).toHaveLength(1);
      }
      for (const n of [1, 3, 6]) expect((await lesePdf(await alsPdf(testKaution(n, b)))).seiten).toHaveLength(1);
    }
  });
});

describe("PdfSatz.zusammenhalten", () => {
  const fuellen = (satz: PdfSatz, rest: number) => {
    while (satz.platz > rest + satz.absatzHoehe("Füllzeile")) satz.absatz("Füllzeile");
  };

  it("beginnt den Block auf der nächsten Seite, wenn er nicht mehr ganz passt", async () => {
    const satz = new PdfSatz({ titel: "Block", kopfzeile: "Kopf", erstelltAm: new Date(0) });
    fuellen(satz, 60);
    const teile: BlockTeil[] = [
      { art: "absatz", text: "Letzter Absatz vor dem Gruß." },
      { art: "absatz", text: "Mit freundlichen Grüßen", optionen: { ausrichtung: "left", abstandDanach: 18 } },
      { art: "unterschriften", felder: [{ beschriftung: "Vermieter", name: "Max Mustermann" }, { beschriftung: "Mieterin", name: "Erika Musterfrau" }] },
    ];
    expect(satz.blockHoehe(teile)).toBeGreaterThan(satz.platz);
    satz.zusammenhalten(teile);
    const { seiten } = await lesePdf(await satz.alsBuffer());
    expect(seiten).toHaveLength(2);
    expect(seiten[0]).not.toContain("Letzter Absatz");
    for (const t of ["Letzter Absatz", "Mit freundlichen Grüßen", "Erika Musterfrau", "Seite 2 von 2"]) expect(seiten[1]).toContain(t);
  });

  it("bleibt auf der Seite, wenn der Block genau passt", async () => {
    const satz = new PdfSatz({ titel: "Block", kopfzeile: "Kopf", erstelltAm: new Date(0) });
    const teile: BlockTeil[] = [
      { art: "ueberschrift", text: "Unterschriften", ebene: 2 },
      { art: "absatz", text: "Ort, Datum: Musterstadt, 22.12.2026" },
    ];
    fuellen(satz, satz.blockHoehe(teile) + 1);
    satz.zusammenhalten(teile);
    expect(satz.seitenzahl).toBe(1);
  });

  it("bricht einen Block, der höher als eine Seite ist, normal um (keine leere Seite, kein Umbruch ohne Ende)", async () => {
    const satz = new PdfSatz({ titel: "Block", kopfzeile: "Kopf", erstelltAm: new Date(0) });
    satz.absatz("Einleitung.");
    const lang = "Ein sehr langer Absatz mit vielen Wörtern, der über die Seite hinausläuft. ".repeat(120);
    satz.zusammenhalten([
      { art: "absatz", text: lang },
      { art: "absatz", text: "Mit freundlichen Grüßen" },
    ]);
    const { seiten } = await lesePdf(await satz.alsBuffer());
    expect(seiten[0]).toContain("Einleitung.");
    expect(seiten[0]).toContain("Ein sehr langer Absatz");
    expect(seiten.at(-1)).toContain("Mit freundlichen Grüßen");
    expect(seiten.length).toBeLessThanOrEqual(3);
  });
});
