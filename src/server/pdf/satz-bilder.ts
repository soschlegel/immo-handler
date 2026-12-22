// Bilder im PDF-Satz (Paket „pflege3“: aus satz.ts gelöst): einzelnes Bild mit Beschriftung und Bilderreihen mit
// Platzhaltern für nicht lesbare Bilder. Bilder kommen vorher über bildFuerPdf (src/server/pdf/bilder.ts).

import type { PdfSatz } from "./satz";
import { FARBE, GROESSE, PLATZHALTER_HOEHE, RAND, type BilderReiheOptionen, type BildKachel } from "./satz-typen";

/** Bild (PNG oder JPEG), proportional auf `breite` bzw. `maxHoehe` verkleinert, optional mit Bildunterschrift. */
export function setzeBild(satz: PdfSatz, daten: Uint8Array, o: { breite?: number; maxHoehe?: number; beschriftung?: string; mittig?: boolean }): void {
  const bild = (satz.doc as unknown as { openImage(src: Buffer): { width: number; height: number } }).openImage(
    Buffer.from(daten),
  );
  const maxBreite = Math.min(o.breite ?? satz.breite, satz.breite);
  const maxHoehe = Math.min(o.maxHoehe ?? 360, satz.unten - RAND.top - 30);
  const faktor = Math.min(maxBreite / bild.width, maxHoehe / bild.height, 1);
  const w = bild.width * faktor;
  const h = bild.height * faktor;
  satz.schrift(false, GROESSE.klein);
  const unterschrift = o.beschriftung ? satz.doc.heightOfString(o.beschriftung, { width: satz.breite }) + 4 : 0;
  satz.stelleSicher(h + unterschrift);
  const x = o.mittig ? satz.links + (satz.breite - w) / 2 : satz.links;
  const y = satz.doc.y;
  satz.doc.image(bild as unknown as Buffer, x, y, { width: w, height: h });
  satz.doc.y = y + h + 3;
  if (o.beschriftung) {
    satz.schrift(false, GROESSE.klein, FARBE.gedaempft);
    satz.doc.text(o.beschriftung, satz.links, satz.doc.y, { width: satz.breite, align: o.mittig ? "center" : "left" });
  }
  satz.doc.x = satz.links;
  satz.abstand(8);
  satz.markiereInhalt();
  satz.schrift();
}

/** Bilderreihe setzen (`zeichnen`) oder nur ihre Höhe messen. */
export function setzeBilder(satz: PdfSatz, bilder: BildKachel[], o: BilderReiheOptionen, zeichnen: boolean): number {
  if (bilder.length === 0) return 0;
  const spalten = Math.max(1, o.spalten ?? 3);
  const luecke = 10;
  const zelle = (satz.breite - luecke * (spalten - 1)) / spalten;
  const maxHoehe = Math.min(o.maxHoehe ?? 150, satz.seitenhoehe - 40);
  const textOptionen = { width: zelle, align: "left", lineGap: 0.5 } as const;

  const masse = bilder.map((k) => {
    const offen = k.daten ? satz.oeffneBild(k.daten) : null;
    if (!offen) return { offen: null, w: zelle, h: PLATZHALTER_HOEHE };
    const f = Math.min(zelle / offen.breite, maxHoehe / offen.hoehe, 1);
    return { offen, w: offen.breite * f, h: offen.hoehe * f };
  });
  const zeilen: number[][] = [];
  for (let i = 0; i < bilder.length; i += spalten) zeilen.push(Array.from({ length: Math.min(spalten, bilder.length - i) }, (_, j) => i + j));

  const beschriftungHoehe = (i: number) => {
    const b = bilder[i].beschriftung;
    if (!b) return 0;
    satz.schrift(false, GROESSE.klein);
    return satz.doc.heightOfString(b, textOptionen) + 3;
  };
  const zeilenMasse = zeilen.map((z) => {
    const bild = Math.max(...z.map((i) => masse[i].h));
    const text = Math.max(...z.map(beschriftungHoehe));
    return { bild, gesamt: bild + text + 8 };
  });
  const gesamt = zeilenMasse.reduce((s, z) => s + z.gesamt, 0);
  if (!zeichnen) {
    satz.schrift();
    return gesamt;
  }

  zeilen.forEach((z, zi) => {
    const { bild: bildHoehe, gesamt: h } = zeilenMasse[zi];
    satz.stelleSicher(h);
    const y = satz.doc.y;
    z.forEach((i, spalte) => {
      const x = satz.links + spalte * (zelle + luecke);
      const m = masse[i];
      const k = bilder[i];
      if (m.offen) {
        satz.doc.image(m.offen.bild as Buffer, x, y, { width: m.w, height: m.h });
      } else {
        satz.doc.save().lineWidth(0.5).rect(x, y, zelle, PLATZHALTER_HOEHE).fillAndStroke(FARBE.flaeche, FARBE.linie).restore();
        satz.schrift(false, GROESSE.klein, FARBE.gedaempft);
        satz.doc.text(k.platzhalter ?? "Bild nicht darstellbar", x + 6, y + 6, {
          width: zelle - 12,
          height: PLATZHALTER_HOEHE - 12,
          align: "center",
          lineGap: 0.5,
        });
      }
      if (k.beschriftung) {
        satz.schrift(false, GROESSE.klein, FARBE.gedaempft);
        satz.doc.text(k.beschriftung, x, y + bildHoehe + 3, textOptionen);
      }
    });
    satz.doc.y = y + h;
    satz.doc.x = satz.links;
    satz.markiereInhalt();
  });
  satz.schrift();
  return gesamt;
}
