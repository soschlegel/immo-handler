// Blatterkennung an erzeugten Testfotos (test-hilfe.ts): gefunden mit kleiner Abweichung oder „nicht sicher“ – nie falsche
// Ecken. `SCAN_MESSWERTE=1 npx vitest run src/lib/scan/erkennung.test.ts` gibt die Messwerte je Bild aus.

import { describe, expect, it } from "vitest";
import { erkenneBlatt } from "./erkennung";
import { abweichungProzent, type Viereck } from "./geometrie";
import { helligkeit } from "./helligkeit";
import { erzeugeFoto, zufall, type TestFoto, type Untergrund } from "./test-hilfe";

const viereck = (...z: number[]): Viereck => [
  { x: z[0], y: z[1] },
  { x: z[2], y: z[3] },
  { x: z[4], y: z[5] },
  { x: z[6], y: z[7] },
];
const GERADE = viereck(0.12, 0.1, 0.88, 0.1, 0.88, 0.9, 0.12, 0.9);
const SCHRAEG = viereck(0.2, 0.06, 0.94, 0.17, 0.8, 0.94, 0.06, 0.83);
const PERSPEKTIVE = viereck(0.24, 0.12, 0.77, 0.14, 0.95, 0.92, 0.05, 0.88);
const HAUT = [205, 150, 125] as const;

function erkenne(t: Partial<TestFoto>) {
  const foto = erzeugeFoto({ breite: 375, hoehe: 500, untergrund: "dunkel", blaetter: [], ...t });
  return erkenneBlatt(helligkeit(foto.daten, foto.breite, foto.hoehe));
}
function melde(name: string, e: ReturnType<typeof erkenne>, soll?: Viereck, b = 375, h = 500) {
  if (!process.env.SCAN_MESSWERTE) return;
  const text = e.ecken ? `gefunden, Sicherheit ${e.sicherheit.toFixed(2)}${soll ? `, Abweichung ${abweichungProzent(e.ecken, soll, b, h).toFixed(2)} %` : ""}` : "nicht sicher";
  console.log(`${name}: ${text}`);
}

/** Name, Foto, wahre Ecken, erlaubte Abweichung in Prozent der Bilddiagonale */
const GEFUNDEN: [string, Partial<TestFoto>, Viereck, number][] = [
  ["gerade auf dunklem Tisch", { blaetter: [{ ecken: GERADE }] }, GERADE, 0.5],
  ["schräg", { blaetter: [{ ecken: SCHRAEG }] }, SCHRAEG, 0.5],
  ["perspektivisch verzerrt", { blaetter: [{ ecken: PERSPEKTIVE }] }, PERSPEKTIVE, 0.5],
  ["Holzmaserung mit starkem Rauschen", { untergrund: "holz", rauschen: 18, blaetter: [{ ecken: SCHRAEG }] }, SCHRAEG, 0.5],
  ["bunte Tischdecke", { untergrund: "bunt", blaetter: [{ ecken: PERSPEKTIVE }] }, PERSPEKTIVE, 0.5],
  ["heller Holzton (beige)", { untergrund: "beige", blaetter: [{ ecken: SCHRAEG }] }, SCHRAEG, 0.5],
  ["füllt das Bild fast ganz", { blaetter: [{ ecken: viereck(0.015, 0.02, 0.985, 0.012, 0.98, 0.985, 0.02, 0.98) }] }, viereck(0.015, 0.02, 0.985, 0.012, 0.98, 0.985, 0.02, 0.98), 0.5],
  ["Querformat", { breite: 500, hoehe: 375, blaetter: [{ ecken: viereck(0.1, 0.12, 0.9, 0.08, 0.93, 0.9, 0.07, 0.86) }] }, viereck(0.1, 0.12, 0.9, 0.08, 0.93, 0.9, 0.07, 0.86), 0.5],
  ["Kassenbon", { blaetter: [{ ecken: viereck(0.38, 0.04, 0.62, 0.05, 0.64, 0.96, 0.39, 0.95) }] }, viereck(0.38, 0.04, 0.62, 0.05, 0.64, 0.96, 0.39, 0.95), 0.5],
  ["Schatten über einer Ecke", { untergrund: "holz", schatten: { a: 1, b: 1, c: 1.5, staerke: 0.6 }, blaetter: [{ ecken: SCHRAEG }] }, SCHRAEG, 1],
  ["Finger auf einer Ecke", { blaetter: [{ ecken: GERADE }], gegenstaende: [{ x: 0.88, y: 0.9, r: 0.08, farbe: HAUT }] }, GERADE, 0.5],
  ["Tasse daneben", { blaetter: [{ ecken: viereck(0.05, 0.08, 0.72, 0.06, 0.7, 0.92, 0.07, 0.95) }], gegenstaende: [{ x: 0.87, y: 0.3, r: 0.1, farbe: [235, 235, 235] }] }, viereck(0.05, 0.08, 0.72, 0.06, 0.7, 0.92, 0.07, 0.95), 0.5],
];

const UNSICHER: [string, Partial<TestFoto>][] = [
  ["am unteren Bildrand abgeschnitten", { blaetter: [{ ecken: viereck(0.1, 0.1, 0.9, 0.12, 0.92, 1.1, 0.08, 1.1) }] }],
  ["eine Ecke außerhalb des Bilds", { blaetter: [{ ecken: viereck(0.2, 0.08, 1.08, 0.1, 0.9, 0.9, 0.12, 0.88) }] }],
  ["heller Untergrund ohne Kontrast", { untergrund: "hell", blaetter: [{ ecken: SCHRAEG }] }],
  ["zwei gleich große Blätter nebeneinander", { blaetter: [{ ecken: viereck(0.04, 0.15, 0.46, 0.16, 0.46, 0.85, 0.05, 0.84) }, { ecken: viereck(0.54, 0.14, 0.96, 0.15, 0.95, 0.86, 0.54, 0.85) }] }],
  ["zwei überlappende Blätter", { blaetter: [{ ecken: viereck(0.05, 0.05, 0.7, 0.08, 0.68, 0.75, 0.06, 0.72) }, { ecken: viereck(0.3, 0.25, 0.95, 0.28, 0.92, 0.95, 0.28, 0.93) }] }],
  ["dunkler Balken quer über das Blatt", { blaetter: [{ ecken: GERADE, balken: [0.12, 0.2] }] }],
  ["zu klein im Bild", { blaetter: [{ ecken: viereck(0.35, 0.35, 0.65, 0.36, 0.66, 0.68, 0.34, 0.66) }] }],
  ["kein Blatt", { untergrund: "holz" }],
  ["runder Teller", { gegenstaende: [{ x: 0.5, y: 0.5, r: 0.4, farbe: [235, 235, 235] }] }],
];

describe("Blatterkennung", () => {
  it.each(GEFUNDEN)("findet: %s", (name, t, soll, erlaubt) => {
    const e = erkenne(t);
    melde(name, e, soll, t.breite, t.hoehe);
    expect(e.ecken).not.toBeNull();
    expect(abweichungProzent(e.ecken!, soll, t.breite ?? 375, t.hoehe ?? 500)).toBeLessThan(erlaubt);
    expect(e.sicherheit).toBeGreaterThan(0.7);
  });

  it.each(UNSICHER)("nicht sicher: %s", (name, t) => {
    const e = erkenne(t);
    melde(name, e);
    expect(e).toEqual({ ecken: null, sicherheit: 0 });
  });

  it("zufällige Lagen, Untergründe, Licht und Schatten: meistens gefunden, nie falsch", { timeout: 60_000 }, () => {
    const r = zufall(11);
    const m = () => 0.03 + r() * 0.15;
    const arten: Untergrund[] = ["dunkel", "holz", "fliesen", "bunt", "beige"];
    let gefunden = 0;
    for (let i = 0; i < 40; i++) {
      const soll = viereck(m(), m(), 1 - m(), m(), 1 - m(), 1 - m(), m(), 1 - m());
      const e = erkenne({
        untergrund: arten[i % arten.length],
        blaetter: [{ ecken: soll }],
        licht: 0.6 + r() * 0.4,
        rauschen: 4 + r() * 14,
        saat: i + 1,
        ...(i % 2 ? { schatten: { a: 1, b: 1, c: 1.3 + r() * 0.4, staerke: 0.5 + r() * 0.3 } } : {}),
      });
      if (!e.ecken) continue;
      gefunden++;
      expect(abweichungProzent(e.ecken, soll, 375, 500), `Bild ${i}`).toBeLessThan(1);
    }
    if (process.env.SCAN_MESSWERTE) console.log(`zufällig: ${gefunden} von 40 gefunden`);
    expect(gefunden).toBeGreaterThanOrEqual(30);
  });

  it("einfarbige und winzige Bilder", () => {
    expect(erkenneBlatt({ werte: new Uint8Array(200 * 200).fill(120), breite: 200, hoehe: 200 }).ecken).toBeNull();
    expect(erkenneBlatt({ werte: new Uint8Array(100).fill(120), breite: 10, hoehe: 10 }).ecken).toBeNull();
  });
});
