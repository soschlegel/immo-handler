// Einfache Beispiel-PDFs (Briefkopf, Titel, Zeilen) für die Beispieldaten. Nur erfundene Inhalte.

import { readFile } from "node:fs/promises";
import PDFDocument from "pdfkit";

export function beispielPdf(absender: string, titel: string, zeilen: string[]): Promise<Buffer> {
  return new Promise((fertig, fehler) => {
    const doc = new PDFDocument({ size: "A4", margin: 64, info: { Title: titel } });
    const teile: Buffer[] = [];
    doc.on("data", (t: Buffer) => teile.push(t));
    doc.on("end", () => fertig(Buffer.concat(teile)));
    doc.on("error", fehler);
    doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text(`${absender} · Beispieldokument`);
    doc.moveDown(2);
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#111827").text(titel);
    doc.moveDown();
    doc.font("Helvetica").fontSize(11);
    for (const z of zeilen) doc.text(z, { lineGap: 3 });
    doc.end();
  });
}

/**
 * Gescannter Brief ohne Textebene (Paket „ocr“): ein PDF, das nur ein Seitenbild enthält. Das Bild
 * (scan-beispiel.jpg) ist ein erfundener Brief, für die Beispieldaten erzeugt (gerendert, leicht gedreht, verrauscht).
 * Lokal ohne Texterkennung zeigt das Dokument „Texterkennung nicht verfügbar“, im Image den erkannten Text.
 */
export async function gescanntesBeispielPdf(): Promise<Buffer> {
  const bild = await readFile(new URL("./scan-beispiel.jpg", import.meta.url));
  return new Promise((fertig, fehler) => {
    const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: "Scan" } });
    const teile: Buffer[] = [];
    doc.on("data", (t: Buffer) => teile.push(t));
    doc.on("end", () => fertig(Buffer.concat(teile)));
    doc.on("error", fehler);
    doc.image(bild, 0, 0, { width: doc.page.width, height: doc.page.height });
    doc.end();
  });
}
