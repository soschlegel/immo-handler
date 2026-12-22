// Sammel-PDF: Stimmt die Seitenzahl der Übersicht nach den Versuchen nicht, bricht der Export mit einer verständlichen
// Meldung ab, statt falsche Seitenverweise zu drucken (Übersicht hier nachgestellt mit wechselnder Seitenzahl).

import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { RegelFehler } from "@/server/access/fehler";
import type { BelegExport } from "@/server/dienste/belege";
import { belegSammelPdf } from "./sammel-pdf";

let aufrufe = 0;
vi.mock("./uebersicht-pdf", () => ({
  uebersichtPdf: async () => {
    aufrufe += 1;
    const pdf = await PDFDocument.create();
    for (let i = 0; i < (aufrufe % 2 === 1 ? 2 : 1); i++) pdf.addPage([200, 200]);
    return pdf.save();
  },
}));

describe("Sammel-PDF: Seitenzahl der Übersicht", () => {
  it("wechselt sie bei jedem Versuch, gibt es einen Fehler statt falscher Verweise", async () => {
    const exp = { mappe: { bereichTitel: "Test", jahr: 2026 }, dateien: [], dateiname: "x.pdf" } as unknown as BelegExport;
    const fehler = await belegSammelPdf(exp, async () => new Uint8Array()).catch((e: unknown) => e);
    expect(fehler).toBeInstanceOf(RegelFehler);
    expect((fehler as Error).message).toMatch(/Seitenzahlen/);
  });
});
