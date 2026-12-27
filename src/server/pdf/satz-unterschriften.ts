// Unterschriftsfelder im PDF-Satz (Paket „pflege3“: aus satz.ts gelöst): freie Fläche, Linie, Rolle und Name; mit
// oder ohne gezeichnete Unterschrift. Eine Zeile wird nie geteilt.

import type { PdfSatz } from "./satz";
import { FARBE, GROESSE, RAND, type UnterschriftsFeld } from "./satz-typen";

/** Unterschriften setzen (`zeichnen`) oder nur ihre Höhe messen. */
export function setzeUnterschriften(satz: PdfSatz, felder: UnterschriftsFeld[], o: { spalten?: number; hoehe?: number }, zeichnen: boolean): number {
  const spalten = o.spalten ?? 2;
  const frei = o.hoehe ?? 38;
  const luecke = 24;
  const feldBreite = (satz.breite - luecke * (spalten - 1)) / spalten;
  const zeilen: UnterschriftsFeld[][] = [];
  for (let i = 0; i < felder.length; i += spalten) zeilen.push(felder.slice(i, i + spalten));

  const zeilenHoehe = (zeile: UnterschriftsFeld[]) =>
    frei +
    6 +
    Math.max(
      ...zeile.map((f) => {
        satz.schrift(true, GROESSE.klein);
        let h = satz.doc.heightOfString(f.beschriftung, { width: feldBreite });
        if (f.name) {
          satz.schrift(false, GROESSE.klein);
          h += satz.doc.heightOfString(f.name, { width: feldBreite });
        }
        return h;
      }),
    ) +
    14;

  const gesamt = zeilen.reduce((s, z) => s + zeilenHoehe(z), 0);
  if (!zeichnen) {
    satz.schrift();
    return gesamt;
  }
  if (gesamt <= satz.unten - RAND.top) satz.stelleSicher(gesamt);
  for (const zeile of zeilen) {
    const h = zeilenHoehe(zeile);
    satz.stelleSicher(h);
    const y = satz.doc.y;
    zeile.forEach((f, i) => {
      const x = satz.links + i * (feldBreite + luecke);
      if (f.vorbelegt) {
        satz.schrift(false, GROESSE.text);
        satz.doc.text(f.vorbelegt, x, y + frei - satz.zeilenhoehe(), { width: feldBreite, lineBreak: false });
      }
      if (f.bild) {
        const offen = satz.oeffneBild(f.bild);
        if (!offen) throw new Error(`Das Bild der Unterschrift „${f.beschriftung}“ ließ sich nicht lesen.`);
        const faktor = Math.min(Math.min(feldBreite, f.bildMax?.maxBreite ?? Infinity) / offen.breite, Math.min(frei - 4, f.bildMax?.maxHoehe ?? Infinity) / offen.hoehe, 1);
        const h = offen.hoehe * faktor;
        satz.doc.image(offen.bild as Buffer, x, y + frei - 2 - h, { width: offen.breite * faktor, height: h });
      }
      satz.doc.save().lineWidth(0.6).moveTo(x, y + frei).lineTo(x + feldBreite, y + frei).stroke(FARBE.text).restore();
      satz.schrift(true, GROESSE.klein);
      satz.doc.text(f.beschriftung, x, y + frei + 4, { width: feldBreite });
      if (f.name) {
        satz.schrift(false, GROESSE.klein, FARBE.gedaempft);
        satz.doc.text(f.name, x, satz.doc.y, { width: feldBreite });
      }
    });
    satz.doc.y = y + h;
    satz.doc.x = satz.links;
    satz.markiereInhalt();
  }
  satz.schrift();
  return gesamt;
}
