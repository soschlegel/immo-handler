// Tests der Aufteilung (Paket „aufteilen“): jede Regel positiv und negativ, das Zahlenbeispiel aus dem Dateikopf über
// vier Raten, ungleiche Beträge, drei Einheiten, fehlender Jahresbetrag, abweichende Raten.

import { describe, expect, it } from "vitest";
import {
  gebuchtImJahr,
  istOffeneRate,
  promilleAus,
  pruefeZeilen,
  restCent,
  teileGleich,
  teileNachGewichten,
  teileNachGrundsteuer,
  teileNachWohnflaeche,
  verteile,
  type GrundsteuerEinheit,
} from "./aufteilung";

/** Bucht die Raten nacheinander wie der Kontoabgleich (schon gebucht wächst je Rate). */
function ueberRaten(jahres: Record<string, number | null>, raten: number[]) {
  const gebucht: Record<string, number> = Object.fromEntries(Object.keys(jahres).map((k) => [k, 0]));
  const je: { zeilen: Record<string, number>; offen: boolean; hinweise: string[] }[] = [];
  for (const rate of raten) {
    const r = teileNachGrundsteuer(
      rate,
      Object.entries(jahres).map(([id, j]): GrundsteuerEinheit => ({ id, jahresCent: j, gebuchtCent: gebucht[id] })),
    );
    if (!r.ok) throw new Error("kein Vorschlag");
    expect(r.zeilen.reduce((s, z) => s + z.cent, 0)).toBe(rate);
    for (const z of r.zeilen) gebucht[z.id] += z.cent;
    je.push({ zeilen: Object.fromEntries(r.zeilen.map((z) => [z.id, z.cent])), offen: r.offeneRate, hinweise: r.hinweise });
  }
  return { gebucht, je };
}

describe("Regel 1: Grundsteuer nach erfasster Jahres-Grundsteuer", () => {
  it("Zahlenbeispiel: A 72,95 €, B 72,97 €, Raten 3 × 36,47 € und 36,51 € → je Einheit genau der Jahresbetrag", () => {
    const { gebucht, je } = ueberRaten({ A: 7295, B: 7297 }, [3647, 3647, 3647, 3651]);
    expect(gebucht).toEqual({ A: 7295, B: 7297 });
    expect(je.map((r) => r.zeilen)).toEqual([
      { A: 1823, B: 1824 },
      { A: 1824, B: 1823 },
      { A: 1823, B: 1824 },
      { A: 1825, B: 1826 },
    ]);
    expect(je.every((r) => r.offen && r.hinweise.length === 0)).toBe(true);
  });

  it("ungleiche Beträge (312,40 € und 384,10 €) in vier gleichen Raten zu 174,13 € bzw. Rest", () => {
    const { gebucht, je } = ueberRaten({ A: 31240, B: 38410 }, [17413, 17413, 17413, 17411]);
    expect(gebucht).toEqual({ A: 31240, B: 38410 });
    expect(je.every((r) => r.offen)).toBe(true);
  });

  it("drei Einheiten: Summe der Raten = Summe der Jahresbeträge → je Einheit genau der Jahresbetrag", () => {
    const { gebucht } = ueberRaten({ A: 10001, B: 20002, C: 33333 }, [15834, 15834, 15834, 15834]);
    expect(gebucht).toEqual({ A: 10001, B: 20002, C: 33333 });
  });

  it("ein Jahresbetrag in einer Zahlung", () => {
    const r = teileNachGrundsteuer(14592, [
      { id: "A", jahresCent: 7295, gebuchtCent: 0 },
      { id: "B", jahresCent: 7297, gebuchtCent: 0 },
    ]);
    expect(r).toMatchObject({ ok: true, offeneRate: true, zeilen: [{ cent: 7295 }, { cent: 7297 }] });
  });

  it("Jahresbetrag fehlt bei einer Einheit → kein Vorschlag (von Hand aufteilen)", () => {
    expect(teileNachGrundsteuer(3647, [{ id: "A", jahresCent: 7295, gebuchtCent: 0 }, { id: "B", jahresCent: null, gebuchtCent: 0 }])).toEqual({ ok: false, hinweis: "jahresbetrag_fehlt", fehlend: ["B"] });
  });

  it("Summe der Raten weicht ab (4 × 80,00 € bei 300,00 € erfasst) → Vorschlag nach Verhältnis mit Hinweis", () => {
    const { gebucht, je } = ueberRaten({ A: 10000, B: 20000 }, [8000, 8000, 8000, 8000]);
    expect(gebucht.A + gebucht.B).toBe(32000);
    // Verhältnis 1 : 2 bleibt kumuliert gewahrt
    expect(gebucht).toEqual({ A: 10667, B: 21333 });
    expect(je.every((r) => r.hinweise.includes("raten_weichen_ab"))).toBe(true);
    expect(je.every((r) => !r.offen)).toBe(true);
  });

  it("bei einer Einheit ist mehr gebucht als ihr Anteil → nur nach Verhältnis der Jahresbeträge, Hinweis", () => {
    const r = teileNachGrundsteuer(3000, [
      { id: "A", jahresCent: 6000, gebuchtCent: 6000 },
      { id: "B", jahresCent: 6000, gebuchtCent: 0 },
    ]);
    expect(r).toMatchObject({ ok: true, zeilen: [{ cent: 1500 }, { cent: 1500 }] });
    if (r.ok) expect(r.hinweise).toContain("gebucht_weicht_ab");
  });
});

describe("Regel 2: offene Rate", () => {
  const e = [
    { jahresCent: 7295, gebuchtCent: 0 },
    { jahresCent: 7297, gebuchtCent: 0 },
  ];
  it("Viertel mit Toleranz ein Cent je Einheit, Rest des Jahres", () => {
    expect(istOffeneRate(3647, e)).toBe(true);
    expect(istOffeneRate(3650, e)).toBe(true);
    expect(istOffeneRate(3651, [{ jahresCent: 7295, gebuchtCent: 5471 }, { jahresCent: 7297, gebuchtCent: 5470 }])).toBe(true);
  });
  it("nicht offen: anderer Betrag, mehr als der Rest, nichts", () => {
    expect(istOffeneRate(5000, e)).toBe(false);
    expect(istOffeneRate(3651, e)).toBe(false);
    expect(istOffeneRate(3647, [{ jahresCent: 7295, gebuchtCent: 7295 }, { jahresCent: 7297, gebuchtCent: 7297 }])).toBe(false);
    expect(istOffeneRate(0, e)).toBe(false);
  });
});

describe("Regel 3: feste Anteile, gleichmäßig, Wohnfläche", () => {
  it("gleichmäßig: 100,01 € auf drei", () => {
    expect(teileGleich(10001, 3)).toEqual([3334, 3334, 3333]);
  });
  it("feste Anteile in Promille", () => {
    expect(teileNachGewichten(14592, [500, 500])).toEqual([7296, 7296]);
    expect(teileNachGewichten(1000, [333, 333, 334])).toEqual([333, 333, 334]);
    expect(teileNachGewichten(1000, [0, 0])).toEqual([0, 0]);
  });
  it("nach Wohnfläche; fehlt eine Fläche → null", () => {
    expect(teileNachWohnflaeche(13025, [7800, 5225])).toEqual([7800, 5225]);
    expect(teileNachWohnflaeche(13025, [7800, null])).toBeNull();
    expect(teileNachWohnflaeche(13025, [])).toBeNull();
  });
  it("Promille aus Beträgen ergeben 1000", () => {
    expect(promilleAus([1823, 1824])).toEqual([500, 500]);
    expect(promilleAus([1, 2]).reduce((s, x) => s + x, 0)).toBe(1000);
  });
  it("verteile: leer und Summe 0", () => {
    expect(verteile(5, [])).toEqual([]);
    expect(verteile(5, [0])).toEqual([0]);
  });
});

describe("Regel 4: Zeilen prüfen", () => {
  it("passt", () => {
    expect(pruefeZeilen(-3647, [{ ort: "w:a", cent: 1823 }, { ort: "w:b", cent: 1824 }])).toBeNull();
    expect(restCent(-3647, [1823, null])).toBe(1824);
  });
  it("Fehler: eine Zeile, Ort doppelt oder fehlt, Betrag 0, Summe", () => {
    expect(pruefeZeilen(100, [{ ort: "w:a", cent: 100 }])).toBe("zu_wenige");
    expect(pruefeZeilen(100, [{ ort: "w:a", cent: 50 }, { ort: null, cent: 50 }])).toBe("ort_fehlt");
    expect(pruefeZeilen(100, [{ ort: "w:a", cent: 50 }, { ort: "w:a", cent: 50 }])).toBe("ort_doppelt");
    expect(pruefeZeilen(100, [{ ort: "w:a", cent: 100 }, { ort: "w:b", cent: 0 }])).toBe("betrag_fehlt");
    expect(pruefeZeilen(100, [{ ort: "w:a", cent: 50 }, { ort: "w:b", cent: 49 }])).toBe("summe");
  });
});

describe("Regel 1: schon gebucht im Jahr", () => {
  const liste = [
    { wohnungId: "B", monat: "2026-02", cent: 1824, verknuepft: true },
    { wohnungId: "B", monat: "2026-05", cent: 1824, verknuepft: false },
    { wohnungId: "B", monat: "2025-11", cent: 999, verknuepft: true },
    { wohnungId: "A", monat: "2026-02", cent: 1823, verknuepft: true },
  ];
  it("zählt das Jahr der Einheit; nicht verknüpfte Buchungen im Monat des Umsatzes zählen nicht", () => {
    expect(gebuchtImJahr(liste, "B", 2026, "2026-05")).toBe(1824);
    expect(gebuchtImJahr(liste, "B", 2026, "2026-08")).toBe(3648);
    expect(gebuchtImJahr(liste, "A", 2026, "2026-02")).toBe(1823);
    expect(gebuchtImJahr(liste, "C", 2026, "2026-02")).toBe(0);
  });
});
