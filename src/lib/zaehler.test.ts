import { describe, expect, it } from "vitest";
import {
  brauchtNotiz,
  formatiereStand,
  istNiedriger,
  leseStand,
  letzterFruehererStand,
  mitVerbrauch,
  standZuEingabe,
  verbrauch,
} from "./zaehler";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("leseStand", () => {
  it("liest deutsche und technische Schreibweisen", () => {
    expect(leseStand("12345")).toBe("12345");
    expect(leseStand("12345,6")).toBe("12345.6");
    expect(leseStand("12.345,678")).toBe("12345.678");
    expect(leseStand("1.234.567")).toBe("1234567");
    expect(leseStand("12345.60")).toBe("12345.6");
    expect(leseStand(" 0,000 ")).toBe("0");
    expect(leseStand(42.5)).toBe("42.5");
  });
  it("lehnt Ungültiges ab", () => {
    expect(leseStand("")).toBeNull();
    expect(leseStand("-1")).toBeNull();
    expect(leseStand("1,2345")).toBeNull();
    expect(leseStand("12a")).toBeNull();
    expect(leseStand("1.23.4")).toBeNull();
    expect(leseStand("123456789012")).toBeNull(); // 12 Stellen vor dem Komma
    expect(leseStand(Number.NaN)).toBeNull();
  });
});

describe("Rechnen mit Ständen", () => {
  it("Verbrauch und niedrigere Stände", () => {
    expect(verbrauch("100.5", "250")).toBe("149.5");
    expect(verbrauch("0.001", "0.003")).toBe("0.002");
    expect(verbrauch("250", "100")).toBeNull();
    expect(istNiedriger("99.999", "100")).toBe(true);
    expect(istNiedriger("100", "100")).toBe(false);
  });
  it("Anzeige", () => {
    expect(formatiereStand("1234567.5")).toBe("1.234.567,5");
    expect(formatiereStand("12")).toBe("12");
    expect(standZuEingabe("1234.25")).toBe("1234,25");
  });
});

describe("Stände im Verlauf", () => {
  const staende = [
    { id: "a", datum: d("2024-01-01"), stand: "100" },
    { id: "b", datum: d("2024-06-01"), stand: "180.5" },
    { id: "c", datum: d("2025-01-01"), stand: "20" },
  ];
  it("letzter früherer Stand ohne gleichen Tag", () => {
    expect(letzterFruehererStand(staende, d("2024-06-01"))?.id).toBe("a");
    expect(letzterFruehererStand(staende, d("2024-06-02"))?.id).toBe("b");
    expect(letzterFruehererStand(staende, d("2023-01-01"))).toBeNull();
  });
  it("Notiz nötig, wenn niedriger als der letzte frühere", () => {
    expect(brauchtNotiz(staende, d("2024-07-01"), "150")).toBe(true);
    expect(brauchtNotiz(staende, d("2024-07-01"), "180.5")).toBe(false);
    expect(brauchtNotiz(staende, d("2023-07-01"), "1")).toBe(false);
  });
  it("neueste zuerst mit Verbrauch und Kennzeichnung", () => {
    const r = mitVerbrauch(staende);
    expect(r.map((s) => [s.id, s.verbrauch, s.niedriger])).toEqual([
      ["c", null, true],
      ["b", "80.5", false],
      ["a", null, false],
    ]);
  });
});
