// Tabelle im PDF-Satz (Paket „pflege3“: aus satz.ts gelöst): Zeilenumbruch in den Zellen, Zeilen werden nicht geteilt,
// der Kopf wiederholt sich je Seite.

import type { PdfSatz } from "./satz";
import { FARBE, GROESSE, type TabellenDefinition } from "./satz-typen";

export function zeichneTabelle(satz: PdfSatz, t: TabellenDefinition): void {
  const groesse = t.groesse ?? GROESSE.text - 0.5;
  const polster = t.rahmen === false ? 2.5 : 4;
  const summe = t.spalten.reduce((s, sp) => s + sp.anteil, 0);
  const links = satz.links + (t.einzug ?? 0);
  const breiten = t.spalten.map((sp) => (sp.anteil / summe) * (satz.breite - (t.einzug ?? 0)));
  const mitKopf = t.kopf ?? t.spalten.some((sp) => sp.titel);
  const rahmen = t.rahmen !== false;

  const hoeheVon = (zellen: string[], fett: (i: number) => boolean) =>
    Math.max(
      ...zellen.map((z, i) => {
        satz.schrift(fett(i), groesse);
        return satz.doc.heightOfString(z || " ", { width: breiten[i] - 2 * polster, lineGap: 1 });
      }),
    ) +
    2 * polster;

  const zeichneZeile = (zellen: string[], hoehe: number, kopf: boolean) => {
    const y = satz.doc.y;
    let x = links;
    zellen.forEach((z, i) => {
      if (rahmen) {
        const r = satz.doc.save().lineWidth(0.5).rect(x, y, breiten[i], hoehe);
        if (kopf) r.fillAndStroke(FARBE.flaeche, FARBE.linie);
        else r.stroke(FARBE.linie);
        satz.doc.restore();
      }
      satz.schrift(kopf || !!t.spalten[i].fett, groesse);
      satz.doc.text(z || "", x + polster, y + polster, {
        width: breiten[i] - 2 * polster,
        align: t.spalten[i].ausrichtung ?? "left",
        lineGap: 1,
      });
      x += breiten[i];
    });
    satz.doc.y = y + hoehe;
    satz.doc.x = satz.links;
  };

  const kopfZellen = t.spalten.map((sp) => sp.titel ?? "");
  const kopfHoehe = mitKopf ? hoeheVon(kopfZellen, () => true) : 0;
  const zeichneKopf = () => {
    if (mitKopf) zeichneZeile(kopfZellen, kopfHoehe, true);
  };

  const ersteHoehe = t.zeilen.length > 0 ? hoeheVon(t.zeilen[0], (i) => !!t.spalten[i].fett) : 0;
  satz.stelleSicher(kopfHoehe + ersteHoehe);
  zeichneKopf();
  for (const zeile of t.zeilen) {
    const h = hoeheVon(zeile, (i) => !!t.spalten[i].fett);
    if (satz.doc.y + h > satz.unten) {
      satz.neueSeite();
      zeichneKopf();
    }
    zeichneZeile(zeile, h, false);
    satz.markiereInhalt();
  }
  satz.abstand(7);
  satz.markiereInhalt();
  satz.schrift();
}
