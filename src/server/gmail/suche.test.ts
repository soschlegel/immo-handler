import { describe, expect, it } from "vitest";
import { baueSuchen, importBeginn, normalisiereAdresse, passtAufListe, suchbegriff } from "./suche";

describe("normalisiereAdresse", () => {
  it("schreibt klein und entfernt Leerraum am Rand", () => {
    expect(normalisiereAdresse("  Verwaltung@Example.COM ")).toBe("verwaltung@example.com");
  });

  it("erlaubt Domain-Muster und übliche Sonderzeichen im lokalen Teil", () => {
    expect(normalisiereAdresse("@Example.com")).toBe("@example.com");
    expect(normalisiereAdresse("o'brien+miete@ex-ample.de")).toBe("o'brien+miete@ex-ample.de");
  });

  it.each([
    'a"b@example.com',
    "a b@example.com",
    "a(b)@example.com",
    "a@b@example.com",
    "a\\b@example.com",
    "{a}@example.com",
    "a@example",
    "a@-example.com",
    "",
    "ohne-at",
    'x@example.com" OR from:"*',
  ])("verwirft %s", (a) => {
    expect(normalisiereAdresse(a)).toBeNull();
  });
});

describe("suchbegriff", () => {
  it("sucht von, an und Kopie in Anführungszeichen", () => {
    expect(suchbegriff("a@b.de")).toBe('from:"a@b.de" OR to:"a@b.de" OR cc:"a@b.de"');
  });

  it("sucht bei Domain-Mustern nach dem Domainnamen", () => {
    expect(suchbegriff("@b.de")).toBe('from:"b.de" OR to:"b.de" OR cc:"b.de"');
  });
});

describe("baueSuchen", () => {
  const seit = new Date("2026-01-01T00:00:00Z");

  it("ohne Adressen: keine Suche", () => {
    expect(baueSuchen([], seit)).toEqual([]);
    expect(baueSuchen(['kaputt"@x.de'], seit)).toEqual([]);
  });

  it("hängt den Zeitraum in Sekunden an; ohne Zeitraum keinen", () => {
    expect(baueSuchen(["a@b.de"], seit)).toEqual([`((from:"a@b.de" OR to:"a@b.de" OR cc:"a@b.de")) after:${seit.getTime() / 1000}`]);
    expect(baueSuchen(["a@b.de"], null)).toEqual(['((from:"a@b.de" OR to:"a@b.de" OR cc:"a@b.de"))']);
  });

  it("entfernt Dubletten (auch in anderer Schreibweise)", () => {
    expect(baueSuchen(["a@b.de", "A@B.de"], null)).toHaveLength(1);
    expect(baueSuchen(["a@b.de", "A@B.de"], null)[0].match(/from:/g)).toHaveLength(1);
  });

  it("teilt lange Listen auf; jede Adresse kommt genau einmal vor; keine Suche ist zu lang", () => {
    const adressen = Array.from({ length: 60 }, (_, i) => `person${i}@hausverwaltung-beispiel.de`);
    const suchen = baueSuchen(adressen, seit, 600);
    expect(suchen.length).toBeGreaterThan(1);
    for (const s of suchen) {
      expect(s.length).toBeLessThanOrEqual(600);
      expect(s).toMatch(/ after:\d+$/);
    }
    const alle = suchen.join(" ");
    for (const a of adressen) expect(alle.split(`from:"${a}"`).length - 1).toBe(1);
  });

  it("enthält keine Zeichen, die die Suche aufbrechen könnten", () => {
    const [s] = baueSuchen(['ok@b.de', 'x" OR in:anywhere "@b.de', "y)@b.de"], null);
    expect(s).not.toContain("anywhere");
    expect(s).not.toContain("y)");
  });
});

describe("importBeginn", () => {
  const jetzt = new Date("2026-12-18T10:00:00Z");
  it("rechnet Monate zurück; null heißt alles", () => {
    expect(importBeginn(12, jetzt)?.toISOString()).toBe("2025-12-18T10:00:00.000Z");
    expect(importBeginn(3, jetzt)?.toISOString()).toBe("2026-09-18T10:00:00.000Z");
    expect(importBeginn(null, jetzt)).toBeNull();
  });
});

describe("passtAufListe", () => {
  const liste = new Set(["a@b.de", "@firma.de"]);
  it("passt auf Adresse und Domain", () => {
    expect(passtAufListe("A@b.de", liste)).toBe(true);
    expect(passtAufListe("wer@firma.de", liste)).toBe(true);
    expect(passtAufListe("wer@sub.firma.de", liste)).toBe(false);
    expect(passtAufListe("c@b.de", liste)).toBe(false);
  });
});
