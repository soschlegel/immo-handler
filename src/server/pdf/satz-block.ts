// Zusammenhalten im PDF-Satz (Paket „umbruch“): Ein Block aus mehreren Teilen (z. B. letzter Absatz, Grußformel und
// Namen) wird vor dem Setzen gemessen. Passt er nicht mehr ganz auf die Restseite, beginnt er auf der nächsten Seite.
// Ist er selbst höher als eine Seite, wird er wie sonst umbrochen (kein Umbruch ohne Ende).
// Gemessen wird mit denselben Funktionen, mit denen gesetzt wird (absatzHoehe, ueberschriftHoehe, unterschriftenHoehe).

import type { PdfSatz } from "./satz";
import type { BlockTeil } from "./satz-typen";

type BildTeil = Extract<BlockTeil, { art: "bild" }>;

/** Bild und Maße, verzerrungsfrei eingepasst und nie vergrößert. */
function eingepasst(satz: PdfSatz, t: BildTeil) {
  const offen = satz.oeffneBild(t.daten);
  if (!offen) throw new Error("Das Bild ließ sich nicht lesen.");
  const faktor = Math.min(t.maxBreite / offen.breite, t.maxHoehe / offen.hoehe, 1);
  return { bild: offen.bild as Buffer, breite: offen.breite * faktor, hoehe: offen.hoehe * faktor };
}

export function teilHoehe(satz: PdfSatz, t: BlockTeil): number {
  switch (t.art) {
    case "absatz":
      return satz.absatzHoehe(t.text, t.optionen);
    case "ueberschrift":
      return satz.ueberschriftHoehe(t.text, { ebene: t.ebene });
    case "abstand":
      return t.pt;
    case "bild":
      return eingepasst(satz, t).hoehe;
    case "unterschriften":
      return satz.unterschriftenHoehe(t.felder, { spalten: t.spalten, hoehe: t.hoehe });
  }
}

export function blockHoehe(satz: PdfSatz, teile: readonly BlockTeil[]): number {
  return teile.reduce((s, t) => s + teilHoehe(satz, t), 0);
}

function setzeTeil(satz: PdfSatz, t: BlockTeil, folgeZeilen: number): void {
  switch (t.art) {
    case "absatz":
      return satz.absatz(t.text, t.optionen);
    case "ueberschrift":
      return satz.ueberschrift(t.text, { ebene: t.ebene, folgeZeilen });
    case "abstand":
      return satz.abstand(t.pt);
    case "bild": {
      const { bild, breite, hoehe } = eingepasst(satz, t);
      satz.stelleSicher(hoehe);
      const y = satz.doc.y;
      satz.doc.image(bild, satz.links, y, { width: breite, height: hoehe });
      satz.doc.x = satz.links;
      satz.doc.y = y + hoehe;
      return satz.markiereInhalt();
    }
    case "unterschriften":
      return satz.unterschriften(t.felder, { spalten: t.spalten, hoehe: t.hoehe });
  }
}

export function setzeBlock(satz: PdfSatz, teile: readonly BlockTeil[]): void {
  const hoehe = blockHoehe(satz, teile);
  if (hoehe <= satz.seitenhoehe) satz.stelleSicher(hoehe);
  // Eine Überschrift im Block hält nur so viele Folgezeilen fest, wie der Block danach wirklich hat (der Block ist
  // schon als Ganzes geprüft); im zu hohen Block gilt die übliche Regel (drei Zeilen).
  teile.forEach((t, i) => {
    const rest = blockHoehe(satz, teile.slice(i + 1));
    const folge = hoehe <= satz.seitenhoehe ? Math.min(3, Math.floor(rest / satz.textzeile)) : 3;
    setzeTeil(satz, t, folge);
  });
}
