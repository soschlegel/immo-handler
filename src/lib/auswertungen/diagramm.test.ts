// Skalierung der Grafiken: Achse, negative Werte, fehlende Werte, schmale Breite.

import { describe, expect, it } from "vitest";
import { achse, achsText, zeichne, type DiagrammAngaben, type Form } from "./diagramm";

const rechtecke = (f: Form[]) => f.filter((x): x is Extract<Form, { form: "rechteck" }> => x.form === "rechteck" && x.titel !== undefined);
const JAHRE = ["2024", "2025", "2026"];

describe("Achse", () => {
  it("runde Schritte mit 0, auch nur negativ, klein und groß", () => {
    expect(achse(0, 1_234_500)).toEqual([0, 500_000, 1_000_000, 1_500_000]);
    expect(achse(-300_000, 900_000)).toEqual([-500_000, 0, 500_000, 1_000_000]);
    expect(achse(-900, 0).at(-1)).toBe(0);
    expect(achse(0, 0)).toEqual([0, 10_000]);
    for (const max of [1, 99, 101, 12_345, 2_000_000_000]) {
      const a = achse(0, max);
      expect(a.at(-1)!, String(max)).toBeGreaterThanOrEqual(max);
      expect(a.length).toBeLessThanOrEqual(7);
      expect(a.every(Number.isInteger)).toBe(true);
    }
    expect(achsText(-1_250_000)).toBe("−12.500\u00a0€");
  });
});

describe("Zeichnung", () => {
  const d: DiagrammAngaben = {
    art: "gestapelt",
    kategorien: JAHRE,
    reihen: [{ name: "Einnahmen", stil: 0, werte: [100_000, 0, 50_000] }, { name: "Ausgaben", stil: 1, werte: [-50_000, -100_000, null] }],
    linie: { name: "Überschuss", werte: [50_000, null, 50_000] },
  };
  it("Balken im Verhältnis der Werte, Verlust nach unten, alles innerhalb der Fläche", () => {
    const z = zeichne(d, { breite: 330, schrift: 11 });
    const r = rechtecke(z.formen);
    expect(r).toHaveLength(4);
    const [plus, minus, tief, halb] = r;
    expect(plus.h).toBeCloseTo(tief.h, 5);
    expect(plus.h).toBeCloseTo(2 * minus.h, 5);
    expect(halb.h).toBeCloseTo(minus.h, 5);
    // Negatives beginnt an der Nulllinie
    expect(minus.y).toBeCloseTo(plus.y + plus.h, 5);
    for (const f of z.formen) {
      if (f.form === "rechteck") expect(f.x >= 0 && f.x + f.b <= 330 && f.y >= 0 && f.y + f.h <= z.hoehe).toBe(true);
      if (f.form === "text") expect(f.x >= 0 && f.x <= 330 && f.y <= z.hoehe).toBe(true);
    }
  });
  it("ein fehlender Wert unterbricht die Linie und wird nicht als 0 gezeichnet", () => {
    const z = zeichne(d, { breite: 640, schrift: 12 });
    expect(z.formen.filter((f) => f.form === "punkt")).toHaveLength(2);
    expect(z.formen.filter((f) => f.form === "linie" && f.rolle === "ueberlagerung" && f.punkte[0][1] > 20)).toHaveLength(0);
  });
  it("waagerechte Balken: negativ links der Nulllinie, Beträge passen in die Breite, lange Namen gekürzt", () => {
    const z = zeichne({ art: "quer", kategorien: ["Gewinn", "Verlust ".repeat(20)], reihen: [{ name: "Überschuss", stil: 0, werte: [12_345_678, -2_000_000] }] }, { breite: 330, schrift: 11 });
    const [a, b] = rechtecke(z.formen);
    expect(b.x + b.b).toBeCloseTo(a.x, 5);
    const texte = z.formen.filter((f): f is Extract<Form, { form: "text" }> => f.form === "text");
    expect(texte.some((t) => t.text.endsWith("…"))).toBe(true);
    for (const t of texte) expect(t.anker === "end" ? t.x - t.text.length * 6.38 : t.x + (t.text.endsWith("…") ? 0 : t.text.length * 6.38)).toSatisfy((x: number) => x >= -1 && x <= 331);
  });
  it("viele Kategorien: Beschriftungen werden ausgedünnt statt überdeckt", () => {
    const jahre = Array.from({ length: 30 }, (_, i) => String(1997 + i));
    const z = zeichne({ art: "linie", kategorien: jahre, reihen: [{ name: "Restschuld", stil: 0, werte: jahre.map((_, i) => 1_000_000 - i * 10_000) }] }, { breite: 330, schrift: 11 });
    const x = z.formen.flatMap((f) => (f.form === "text" && f.anker === "middle" ? [f.x] : []));
    expect(x.length).toBeLessThan(15);
    for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeGreaterThan(25);
  });
});
