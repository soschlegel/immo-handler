// Gerechnete Testunterschrift (Paket „unterschrift“, nur in *.test.ts und e2e verwenden): geschwungene dunkle Linie auf Papier, das von links
// nach rechts dunkler wird wie auf einem Foto.

import type { RgbaBild } from "./freistellen";

export interface TestUnterschrift extends RgbaBild {
  /** Ausschnitt, in dem die Linie liegt */
  linie: { x0: number; x1: number; y0: number; y1: number };
}

export function testUnterschrift(o: { breite?: number; hoehe?: number; papier?: [number, number]; tinte?: [number, number, number]; leer?: boolean } = {}): TestUnterschrift {
  const [breite, hoehe] = [o.breite ?? 800, o.hoehe ?? 400];
  const [hell, dunkel] = o.papier ?? [245, 185];
  const tinte = o.tinte ?? [25, 30, 95];
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  const [x0, x1] = [Math.round(breite * 0.25), Math.round(breite * 0.75)];
  const [mitte, ausschlag, dicke] = [hoehe / 2, hoehe * 0.15, Math.max(2, hoehe / 80)];
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const i = (y * breite + x) * 4;
      const papier = hell + ((dunkel - hell) * x) / breite;
      const auf = !o.leer && x >= x0 && x <= x1 && Math.abs(y - (mitte + ausschlag * Math.sin((x - x0) / (breite / 40)))) <= dicke;
      daten.set(auf ? [...tinte, 255] : [papier, papier, papier - 4, 255], i);
    }
  }
  return { daten, breite, hoehe, linie: { x0, x1, y0: mitte - ausschlag, y1: mitte + ausschlag } };
}
