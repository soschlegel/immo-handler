import { describe, expect, it } from "vitest";
import { datumZuEingabe, formatiereDatum, heute, leseDatum, plusTage } from "./datum";

describe("leseDatum", () => {
  it("liest ISO und deutsches Format als 00:00 UTC", () => {
    expect(leseDatum("2024-02-29")?.toISOString()).toBe("2024-02-29T00:00:00.000Z");
    expect(leseDatum("1.3.2024")?.toISOString()).toBe("2024-03-01T00:00:00.000Z");
    expect(leseDatum("31.12.2025")?.toISOString()).toBe("2025-12-31T00:00:00.000Z");
  });
  it.each(["", "2023-02-29", "2024-13-01", "32.01.2024", "2024/01/01", "01.01.24", "abc", "1700-01-01"])(
    "%s ist ungültig",
    (s) => {
      expect(leseDatum(s)).toBeNull();
    },
  );
});

describe("Formatieren", () => {
  it("TT.MM.JJJJ und Eingabeformat", () => {
    const d = leseDatum("2024-03-05")!;
    expect(formatiereDatum(d)).toBe("05.03.2024");
    expect(datumZuEingabe(d)).toBe("2024-03-05");
    expect(formatiereDatum(null)).toBe("");
    expect(datumZuEingabe(null)).toBe("");
  });
  it("plusTage über Monatsgrenzen", () => {
    expect(datumZuEingabe(plusTage(leseDatum("2024-02-28")!, 2))).toBe("2024-03-01");
    expect(datumZuEingabe(plusTage(leseDatum("2024-03-01")!, -1))).toBe("2024-02-29");
  });
});

describe("heute", () => {
  it("nimmt den Kalendertag in Deutschland", () => {
    // 23:30 UTC am 31.12. ist in Berlin schon der 1.1.
    expect(datumZuEingabe(heute(new Date("2025-12-31T23:30:00Z")))).toBe("2026-01-01");
    expect(datumZuEingabe(heute(new Date("2026-06-30T21:59:00Z")))).toBe("2026-06-30");
  });
});
