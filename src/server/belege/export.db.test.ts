// Export der Jahresmappe gegen DATABASE_URL_TEST: ZIP mit erwarteten Einträgen, Sammel-PDF mit erwarteter
// Seitenzahl, nicht einbettbare Dateien mit Vermerk.

import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import type { MappenWahl } from "@/lib/belege/typen";
import { bereiteBelegExportVor } from "@/server/dienste/belege";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "@/server/dienste/test-hilfe";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { MELDUNG_BILD_ZU_GROSS } from "@/server/pdf/bilder";
import { lesePdf, riesenPng } from "@/server/pdf/test-hilfe";
import { leseZip, stromZuBytes } from "@/server/zip/test-hilfe";
import { belegSammelPdf } from "./sammel-pdf";
import { belegBestand } from "./test-bestand";
import { belegZip, VERMERK_FEHLT } from "./zip";

describe.skipIf(!hatTestDatenbank)("Export der Jahresmappe (Datenbank)", () => {
  mitLeererDatenbank();

  async function vorbereitet(z: Partial<MappenWahl> = {}) {
    const b = await belegBestand(editor);
    const exp = await bereiteBelegExportVor(viewer, { jahr: 2025, sicht: "steuerlich", bereich: { art: "wohnung", id: b.wohnungA.id }, steuer: "alle", art: null, ...z }, "zip");
    return { b, exp };
  }

  it("ZIP: Übersicht als PDF und CSV, Ordner je Art, sprechende Dateinamen", async () => {
    const { exp } = await vorbereitet();
    const dateien = leseZip(await stromZuBytes(await belegZip(exp)));
    expect([...dateien.keys()]).toEqual([
      "Uebersicht.pdf",
      "Uebersicht.csv",
      "Rechnungen/2024-12-20_Rechnung_Heizung.pdf",
      "Rechnungen/2025-05-05_Rechnung_verschlüsselt.pdf",
      "Abrechnungen/2026-04-15_Hausgeldabrechnung_2025.pdf",
      "Bescheide_und_Korrespondenz/2025-02-01_Grundsteuerbescheid.png",
    ]);
    const csv = dateien.get("Uebersicht.csv")!.toString("utf8");
    expect(csv.startsWith("\ufeffJahresmappe 2025 – Haus am See · WE 1")).toBe(true);
    expect(csv).toContain(";Heizung;Haus am See · WE 1;;238,50;ja;;;Rechnungen/2024-12-20_Rechnung_Heizung.pdf;");
    expect(csv).toContain("ohne Beleg");
    const uebersicht = await lesePdf(dateien.get("Uebersicht.pdf")!);
    expect(uebersicht.text).toContain("Jahresmappe 2025 – Haus am See · WE 1");
    expect(uebersicht.text).toContain("Grundsteuerbescheid");
  });

  it("ZIP in der Sicht angefallen: Rechnung vom Dezember samt Buchung im Jahr des Belegs; Sicht auf Deckblatt und CSV", async () => {
    const { exp } = await vorbereitet({ jahr: 2024, sicht: "angefallen" });
    expect(exp.dateiname).toBe("Jahresmappe_2024_angefallen_Haus_am_See_·_WE_1.zip");
    const dateien = leseZip(await stromZuBytes(await belegZip(exp)));
    expect([...dateien.keys()]).toEqual(["Uebersicht.pdf", "Uebersicht.csv", "Rechnungen/2024-12-20_Rechnung_Heizung.pdf"]);
    const csv = dateien.get("Uebersicht.csv")!.toString("utf8");
    expect(csv).toContain("Filter: Sicht Angefallen · Alle Einträge · alle Arten");
    expect(csv).toContain(";Heizung;Haus am See · WE 1;;238,50;ja;;;Rechnungen/2024-12-20_Rechnung_Heizung.pdf;bezahlt am 10.01.2025");
    const pdf = await lesePdf(dateien.get("Uebersicht.pdf")!);
    expect(pdf.text).toContain("Sicht Angefallen");
  });

  it("ZIP: fehlende Datei in der Ablage steht mit Vermerk in der Übersicht", async () => {
    const { exp } = await vorbereitet({ art: "korrespondenz" });
    const fehlt = { ...exp, dateien: exp.dateien.map((d) => ({ ...d, vorhanden: false })) };
    const dateien = leseZip(await stromZuBytes(await belegZip(fehlt)));
    expect([...dateien.keys()]).toEqual(["Uebersicht.pdf", "Uebersicht.csv"]);
    expect(dateien.get("Uebersicht.csv")!.toString("utf8")).toContain(`;Grundsteuerbescheid;Haus am See · WE 1;;;nein;;;${VERMERK_FEHLT};`);
  });

  it("Sammel-PDF: Übersicht, PDFs als Seiten, Bild als Seite; verschlüsseltes PDF vermerkt", async () => {
    const { b, exp } = await vorbereitet();
    const { pdf, verweise, seiten } = await belegSammelPdf(exp, undefined, { erstelltAm: new Date("2026-01-02T10:00:00Z") });
    const geladen = await PDFDocument.load(pdf);
    const uebersicht = seiten - 6; // Rechnung 2 Seiten, Hausgeldabrechnung 3, Bescheid (Bild) 1
    expect(uebersicht).toBeGreaterThanOrEqual(1);
    expect(geladen.getPageCount()).toBe(seiten);
    expect(verweise.get(b.dok.rechnung.id)).toBe(`S. ${uebersicht + 1}–${uebersicht + 2}`);
    expect(verweise.get(b.dok.abrechnungDok.id)).toBe(`S. ${uebersicht + 3}–${uebersicht + 5}`);
    expect(verweise.get(b.dok.bescheid.id)).toBe(`S. ${uebersicht + 6}`);
    expect(verweise.get(b.dok.geheim.id)).toBe("nicht im PDF enthalten, siehe ZIP (verschlüsselt)");
    const text = await lesePdf(pdf);
    expect(text.text.replace(/\s+/g, " ")).toContain("nicht im PDF enthalten, siehe ZIP (verschlüsselt)");
    expect(text.seiten[uebersicht]).toContain("Rechnung Heizung Seite 1");
    expect(text.seiten[uebersicht + 4]).toContain("Hausgeld Seite 3");
  });

  it("Sammel-PDF: Textdatei ist nicht einbettbar und steht mit Vermerk in der Übersicht", async () => {
    const b = await belegBestand(editor);
    const jahr = new Date().getFullYear();
    const exp = await bereiteBelegExportVor(viewer, { jahr, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null }, "pdf");
    const { verweise, pdf } = await belegSammelPdf(exp);
    expect(verweise.get(b.dok.notiz.id)).toBe("nicht im PDF enthalten, siehe ZIP (Dateityp nicht einbettbar)");
    expect((await lesePdf(pdf)).text).toContain("Zahlungsnachweis");
  });

  it("Sammel-PDF: Bild mit riesigen Maßen im Kopf wird nicht eingebettet, sondern sichtbar vermerkt (Paket „sicher“)", async () => {
    const b = await belegBestand(editor);
    const bombe = await legeDokumentAn(editor, { mietverhaeltnisId: b.mvA.id, kategorie: "SONSTIGES", titel: "Riesenbild" }, { name: "riesig.png", inhalt: riesenPng() });
    const jahr = new Date().getFullYear();
    const exp = await bereiteBelegExportVor(viewer, { jahr, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null }, "pdf");
    const { verweise, pdf } = await belegSammelPdf(exp);
    expect(verweise.get(bombe.id)).toBe(`nicht im PDF enthalten, siehe ZIP (${MELDUNG_BILD_ZU_GROSS})`);
    expect((await lesePdf(pdf)).text.replace(/\s+/g, " ")).toContain(MELDUNG_BILD_ZU_GROSS);
  });
});
