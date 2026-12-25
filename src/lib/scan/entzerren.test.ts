// Homographie, Entzerren, Drehen und Aufhellen (Paket „scan“).

import { describe, expect, it } from "vitest";
import { entzerreZeilen, leeresBild, quadratZuViereck, umkehren, wende, zielGroesse, type Bildpunkte } from "./entzerren";
import { drehePunkt, dreheReihenfolge, GANZES_BILD, inPixel, istBrauchbar, winkel, type Drehung, type Punkt, type Viereck } from "./geometrie";
import { helleZeilenAuf, papierRaster } from "./papier";
import { erzeugeFoto } from "./test-hilfe";

const V: Viereck = [{ x: 0.2, y: 0.1 }, { x: 0.85, y: 0.18 }, { x: 0.95, y: 0.9 }, { x: 0.08, y: 0.8 }];
const nahe = (a: Punkt, b: Punkt, stellen = 9) => {
  expect(a.x).toBeCloseTo(b.x, stellen);
  expect(a.y).toBeCloseTo(b.y, stellen);
};

function entzerre(b: Bildpunkte, v: Viereck, kante = 400): Bildpunkte {
  const px = inPixel(v, b.breite, b.hoehe);
  const ziel = leeresBild(zielGroesse(px, kante));
  entzerreZeilen(b, quadratZuViereck(px)!, ziel);
  return ziel;
}
const punkt = (b: Bildpunkte, u: number, v: number) => {
  const o = (Math.floor(v * b.hoehe) * b.breite + Math.floor(u * b.breite)) * 4;
  return [...b.daten.subarray(o, o + 3)];
};

describe("Homographie", () => {
  it("bildet die Ecken des Quadrats auf die vier Ecken ab, die Umkehrung zurück", () => {
    const m = quadratZuViereck(V)!;
    const u = umkehren(m)!;
    GANZES_BILD.forEach((e, i) => {
      nahe(wende(m, e), V[i]);
      nahe(wende(u, V[i]), e);
    });
    nahe(wende(u, wende(m, { x: 0.3, y: 0.7 })), { x: 0.3, y: 0.7 });
    // Geraden bleiben Geraden: Schnittpunkt der Diagonalen ↔ Mitte des Rechtecks
    const p = wende(m, { x: 0.5, y: 0.5 });
    const quer = (V[2].x - V[0].x) * (p.y - V[0].y) - (V[2].y - V[0].y) * (p.x - V[0].x);
    expect(quer).toBeCloseTo(0, 9);
  });

  it("lehnt entartete Vierecke ab", () => {
    const linie: Viereck = [{ x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 1, y: 1 }, { x: 0.2, y: 0.2 }];
    const ueberkreuz: Viereck = [V[0], V[2], V[1], V[3]];
    const einwaerts: Viereck = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.3, y: 0.3 }, { x: 0, y: 1 }];
    const punktfoermig: Viereck = [V[0], V[0], V[0], V[0]];
    const gegenDenUhrzeigersinn: Viereck = [V[3], V[2], V[1], V[0]];
    for (const v of [linie, ueberkreuz, einwaerts, punktfoermig, gegenDenUhrzeigersinn, [V[0], V[1], V[2], { x: NaN, y: 0 }] as Viereck]) {
      expect(quadratZuViereck(v)).toBeNull();
      expect(istBrauchbar(v)).toBe(false);
    }
    expect(istBrauchbar(V)).toBe(true);
    expect(istBrauchbar(GANZES_BILD)).toBe(true);
    // sehr klein, sehr spitz, außerhalb
    expect(istBrauchbar([{ x: 0.5, y: 0.5 }, { x: 0.55, y: 0.5 }, { x: 0.55, y: 0.55 }, { x: 0.5, y: 0.55 }])).toBe(false);
    expect(istBrauchbar([{ x: 0, y: 0.5 }, { x: 1, y: 0.45 }, { x: 1, y: 0.55 }, { x: 0.3, y: 0.53 }])).toBe(false);
    expect(istBrauchbar([{ x: -0.1, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])).toBe(false);
    expect(umkehren([1, 2, 3, 2, 4, 6, 0, 0, 1])).toBeNull();
    winkel(GANZES_BILD).forEach((w) => expect(w).toBeCloseTo(90));
  });
});

describe("Entzerren", () => {
  it("ganzes Bild in gleicher Größe bleibt unverändert", () => {
    const b = erzeugeFoto({ breite: 60, hoehe: 40, untergrund: "bunt", blaetter: [] });
    const z = entzerre(b, GANZES_BILD);
    expect([z.breite, z.hoehe]).toEqual([60, 40]);
    expect(Buffer.from(z.daten).equals(Buffer.from(b.daten))).toBe(true);
  });

  it("holt das Blatt formatfüllend heraus: Papier bis in die Ecken, Logo und Stempel am Platz", () => {
    const b = erzeugeFoto({ breite: 600, hoehe: 800, untergrund: "dunkel", licht: 1, rauschen: 0, blaetter: [{ ecken: V }] });
    const z = entzerre(b, V);
    for (const [u, v] of [[0.01, 0.01], [0.99, 0.01], [0.99, 0.99], [0.01, 0.99]]) expect(punkt(z, u, v)[2]).toBeGreaterThan(220);
    const logo = punkt(z, 0.78, 0.11 / (z.hoehe / z.breite));
    expect(logo[2]).toBeGreaterThan(logo[0] + 60);
  });

  it("Zielgröße: Kantenlängen, höchstens maxKante, nie vergrößert", () => {
    const a4: Viereck = [{ x: 0, y: 0 }, { x: 2100, y: 0 }, { x: 2100, y: 2970 }, { x: 0, y: 2970 }];
    expect(zielGroesse(a4, 2200)).toEqual({ breite: 1556, hoehe: 2200 });
    expect(zielGroesse(a4, 5000)).toEqual({ breite: 2100, hoehe: 2970 });
  });

  it("in Häppchen gerechnet gleich wie am Stück", () => {
    const b = erzeugeFoto({ breite: 200, hoehe: 260, untergrund: "holz", blaetter: [{ ecken: V }] });
    const px = inPixel(V, 200, 260);
    const m = quadratZuViereck(px)!;
    const ganz = leeresBild(zielGroesse(px, 300));
    entzerreZeilen(b, m, ganz);
    const teile = leeresBild(zielGroesse(px, 300));
    for (let y = 0; y < teile.hoehe; y += 7) entzerreZeilen(b, m, teile, y, Math.min(teile.hoehe, y + 7));
    expect(Buffer.from(teile.daten).equals(Buffer.from(ganz.daten))).toBe(true);
  });
});

describe("Drehen", () => {
  it("Reihenfolge weiterschieben dreht das Ergebnis um 90° im Uhrzeigersinn", () => {
    const b = erzeugeFoto({ breite: 80, hoehe: 50, untergrund: "bunt", blaetter: [] });
    const z = entzerre(b, dreheReihenfolge(GANZES_BILD));
    expect([z.breite, z.hoehe]).toEqual([50, 80]);
    // Was links unten war, liegt links oben.
    expect(punkt(z, 0.01, 0.01)).toEqual(punkt(b, 0.01, 0.99));
    expect(punkt(z, 0.99, 0.01)).toEqual(punkt(b, 0.01, 0.01));
  });

  it("drehePunkt passt dazu: Ecke 0 liegt im gedreht gezeigten Bild wieder oben links", () => {
    let v = GANZES_BILD;
    for (const d of [0, 1, 2, 3] as Drehung[]) {
      nahe(drehePunkt(v[0], d), { x: 0, y: 0 });
      nahe(drehePunkt(v[2], d), { x: 1, y: 1 });
      nahe(drehePunkt(drehePunkt(V[1], d), ((4 - d) % 4) as Drehung), V[1]);
      v = dreheReihenfolge(v);
    }
  });
});

describe("Papier aufhellen", () => {
  it("gleicht Verlauf und Schatten aus, Schrift bleibt dunkel, der Stempel rot", () => {
    const ganz: Viereck = GANZES_BILD;
    const b = erzeugeFoto({ breite: 420, hoehe: 594, untergrund: "dunkel", rauschen: 0, licht: 0.6, schatten: { a: 1, b: 1, c: 1.3, staerke: 0.7 }, blaetter: [{ ecken: ganz, papier: [235, 225, 200] }] });
    expect(punkt(b, 0.97, 0.97)[2]).toBeLessThan(110);
    const h = 594 / 420;
    const stempel = [0.72, (h - 0.25 - 0.082) / h] as const;
    const vorher = punkt(b, ...stempel);
    helleZeilenAuf(b, papierRaster(b));
    for (const [u, v] of [[0.03, 0.03], [0.5, 0.05], [0.03, 0.97], [0.97, 0.5]]) punkt(b, u, v).forEach((w) => expect(w).toBeGreaterThan(200));
    const nachher = punkt(b, ...stempel);
    expect(vorher[0]).toBeGreaterThan(vorher[1] * 2);
    expect(nachher[0]).toBeGreaterThan(nachher[1] * 2);
    let dunkel = 0;
    for (let i = 0; i < b.daten.length; i += 4) if (b.daten[i] < 110) dunkel++;
    expect(dunkel).toBeGreaterThan(b.breite * b.hoehe * 0.03);
  });

  it("ein weißes Blatt bleibt praktisch gleich, ein schwarzer Balken schwarz", () => {
    const b = erzeugeFoto({ breite: 300, hoehe: 420, untergrund: "dunkel", rauschen: 0, licht: 1, blaetter: [{ ecken: GANZES_BILD, papier: [246, 246, 246], balken: [0, 0.2] }] });
    helleZeilenAuf(b, papierRaster(b));
    expect(punkt(b, 0.5, 0.95)).toEqual([246, 246, 246]);
    punkt(b, 0.5, 0.05).forEach((w) => expect(w).toBeLessThan(90));
  });
});
