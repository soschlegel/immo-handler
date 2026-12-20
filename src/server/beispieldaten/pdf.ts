// Einfache Beispiel-PDFs (Briefkopf, Titel, Zeilen) für die Beispieldaten. Nur erfundene Inhalte.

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
