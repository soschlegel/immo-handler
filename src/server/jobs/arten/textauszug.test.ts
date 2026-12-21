// Textauszug aus PDFs mit Seiten- und Zeitgrenze (Paket „sicher“): Teiltext mit Vermerk statt Fehler.

import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { leseTextMitSeiten, TEXT_MAX_SEITEN } from "./dokumente";

async function pdfMitSeiten(anzahl: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const schrift = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= anzahl; i++) doc.addPage([300, 200]).drawText(`Seite ${i}`, { x: 20, y: 100, size: 14, font: schrift });
  return Buffer.from(await doc.save());
}

describe("Textauszug aus PDFs mit Grenzen", () => {
  it("unter den Grenzen: ganzer Text, Seitenzahl", async () => {
    const r = await leseTextMitSeiten(await pdfMitSeiten(3), "application/pdf");
    expect(r.seiten).toBe(3);
    expect(r.text).toContain("Seite 1");
    expect(r.text).toContain("Seite 3");
    expect(r.text).not.toContain("gekürzt");
    expect(TEXT_MAX_SEITEN).toBeGreaterThanOrEqual(100);
  });

  it("Seitengrenze: Teiltext mit Vermerk, kein Fehler", async () => {
    const r = await leseTextMitSeiten(await pdfMitSeiten(5), "application/pdf", { maxSeiten: 3 });
    expect(r.seiten).toBe(5);
    expect(r.text).toContain("Seite 3");
    expect(r.text).not.toContain("Seite 4");
    expect(r.text).toContain("[Textauszug gekürzt: 3 von 5 Seiten gelesen");
  });

  it("Zeitgrenze: nach Ablauf keine weiteren Seiten, Vermerk", async () => {
    let uhr = 0;
    const jetzt = () => (uhr += 25_000);
    const r = await leseTextMitSeiten(await pdfMitSeiten(6), "application/pdf", { maxMs: 60_000, jetzt });
    expect(r.text).toContain("Seite 1");
    expect(r.text).not.toContain("Seite 6");
    expect(r.text).toMatch(/\[Textauszug gekürzt: \d von 6 Seiten gelesen \(Zeitlimit 60 s\)\.\]/);
  });
});
