import { describe, expect, it } from "vitest";
import { ausgewogeneSpalten, fuelleSpalten } from "./ausgewogene-spalten";

describe("Ausgewogene Spalten", () => {
  it("füllt der Reihe nach bis zur kleinsten Höhe, bei der alles passt", () => {
    expect(fuelleSpalten([1, 1, 1, 1], 2)).toEqual([2, 2]);
    expect(fuelleSpalten([5, 1, 1, 1], 3)).toEqual([5, 3]);
    expect(fuelleSpalten([], 3)).toEqual([]);
  });

  it("gleich hohe Karten: so viele Spalten wie erlaubt", () => {
    expect(ausgewogeneSpalten([4, 4, 4, 4])).toBe(4);
    expect(ausgewogeneSpalten([4, 4, 4, 4, 4, 4, 4, 4], 4)).toBe(4);
  });

  it("nimmt eine Spalte weniger, wenn die letzte sonst fast leer bliebe", () => {
    // vier ausgewogene Spalten, in fünf stünde nur noch die kurze letzte Karte allein
    const hoehen = [15, 80, 100, 35, 60, 45, 50, 20];
    expect(fuelleSpalten(hoehen, 5).at(-1)).toBeLessThan(60);
    const n = ausgewogeneSpalten(hoehen);
    const s = fuelleSpalten(hoehen, n);
    expect(n).toBeLessThan(5);
    expect(s).toHaveLength(n);
    expect(s[n - 1]).toBeGreaterThanOrEqual(0.6 * Math.max(...s));
  });

  it("eine lange und eine kurze Karte bleiben untereinander; ohne Karten eine Spalte", () => {
    expect(ausgewogeneSpalten([10, 1])).toBe(1);
    expect(ausgewogeneSpalten([7])).toBe(1);
    expect(ausgewogeneSpalten([])).toBe(1);
  });
});
