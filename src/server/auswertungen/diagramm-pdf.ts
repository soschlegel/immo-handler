// Grafiken der Auswertungen im PDF (Paket „auswertungen“): zeichnet die Formen aus `src/lib/auswertungen/diagramm.ts` als Vektoren.
// Gerechnet wird hier nichts; Farben entsprechen dem hellen Farbschema der App (globals.css), Muster denen der Seite.

import { STILE, zeichne, type DiagrammAngaben, type Form, type LinienRolle } from "@/lib/auswertungen/diagramm";
import { FARBE, type PdfSatz } from "@/server/pdf/satz";

const SCHRIFTGROESSE = 7.6;
/** je Stil: Farbe der Linie bzw. des Musters und der Fläche darunter */
const FARBEN = [
  { linie: "#007e80", flaeche: "#007e80" },
  { linie: "#8a5600", flaeche: "#f0e2cb" },
  { linie: "#007e80", flaeche: "#cdebeb" },
  { linie: "#197037", flaeche: "#d3ebd9" },
  { linie: "#616a75", flaeche: "#e6e9ec" },
] as const;

const LINIE: Record<LinienRolle, { farbe: string | null; breite: number }> = {
  gitter: { farbe: "#dddfe2", breite: 0.5 },
  null: { farbe: FARBE.linie, breite: 0.8 },
  wert: { farbe: null, breite: 1.5 },
  ueberlagerung: { farbe: FARBE.text, breite: 1.3 },
};

function rechteck(doc: PDFKit.PDFDocument, f: Extract<Form, { form: "rechteck" }>, x: number, y: number): void {
  const farbe = FARBEN[f.stil];
  const muster = STILE[f.stil];
  doc.rect(x, y, f.b, f.h).fill(farbe.flaeche);
  if (muster === "schraeg" || muster === "gegen" || muster === "waagerecht") {
    doc.save();
    doc.rect(x, y, f.b, f.h).clip();
    doc.lineWidth(muster === "waagerecht" ? 0.9 : 1.3).strokeColor(farbe.linie);
    if (muster === "waagerecht") for (let t = 1.2; t < f.h; t += 2.4) doc.moveTo(x, y + t).lineTo(x + f.b, y + t);
    else {
      for (let t = -f.h; t < f.b; t += 3.4) {
        if (muster === "schraeg") doc.moveTo(x + t, y + f.h).lineTo(x + t + f.h, y);
        else doc.moveTo(x + t, y).lineTo(x + t + f.h, y + f.h);
      }
    }
    doc.stroke();
    doc.restore();
  }
  if (muster !== "voll") doc.lineWidth(0.6).rect(x, y, f.b, f.h).stroke(farbe.linie);
}

/** Höhe der Grafik über die ganze Satzbreite */
export function diagrammHoehe(satz: PdfSatz, d: DiagrammAngaben): number {
  return zeichne(d, { breite: satz.breite, schrift: SCHRIFTGROESSE }).hoehe;
}

export function setzeDiagramm(satz: PdfSatz, d: DiagrammAngaben): void {
  const z = zeichne(d, { breite: satz.breite, schrift: SCHRIFTGROESSE });
  satz.stelleSicher(z.hoehe);
  const doc = satz.doc;
  const x0 = satz.links;
  const y0 = doc.y;
  for (const f of z.formen) {
    if (f.form === "rechteck") rechteck(doc, f, x0 + f.x, y0 + f.y);
    else if (f.form === "linie") {
      const art = LINIE[f.rolle];
      doc.lineWidth(art.breite).strokeColor(art.farbe ?? FARBEN[f.stil].linie);
      if (f.gestrichelt) doc.dash(4, { space: 2.5 });
      f.punkte.forEach(([x, y], i) => (i === 0 ? doc.moveTo(x0 + x, y0 + y) : doc.lineTo(x0 + x, y0 + y)));
      doc.stroke();
      if (f.gestrichelt) doc.undash();
    } else if (f.form === "punkt") {
      const farbe = LINIE[f.rolle].farbe ?? FARBEN[f.stil].linie;
      doc.lineWidth(1).circle(x0 + f.x, y0 + f.y, 2.2).fillAndStroke(farbe, "#ffffff");
    } else {
      satz.schrift(f.rolle === "wert", SCHRIFTGROESSE, f.rolle === "achse" ? FARBE.gedaempft : FARBE.text);
      const b = doc.widthOfString(f.text);
      const x = f.anker === "start" ? f.x : f.anker === "end" ? f.x - b : f.x - b / 2;
      // `y` ist die Grundlinie
      doc.text(f.text, x0 + x, y0 + f.y - SCHRIFTGROESSE * 0.97, { lineBreak: false });
    }
  }
  doc.x = x0;
  doc.y = y0 + z.hoehe;
  satz.abstand(6);
  satz.markiereInhalt();
  satz.schrift();
}
