import { describe, expect, it } from "vitest";
import { anzahlMaengel, fehltZumAbschluss, raumVorschlag, raumZuordnung, schluesselVorschlag } from "./uebergabe";

describe("Vorschläge", () => {
  it("Räume aus der Zimmerzahl", () => {
    expect(raumVorschlag(3).map((r) => r.name)).toEqual(["Zimmer 1", "Zimmer 2", "Zimmer 3", "Küche", "Bad", "Flur"]);
    expect(raumVorschlag(2.5).map((r) => r.name)).toEqual(["Zimmer 1", "Zimmer 2", "Küche", "Bad", "Flur"]);
    expect(raumVorschlag(3, "STELLPLATZ").map((r) => r.name)).toEqual(["Stellplatz / Garage"]);
    expect(raumVorschlag(null)).toHaveLength(4);
    expect(raumVorschlag(500)).toHaveLength(23);
    expect(raumVorschlag(1).every((r) => r.zustand === "IN_ORDNUNG")).toBe(true);
  });
  it("Schlüsselarten mit Anzahl 0", () => {
    const s = schluesselVorschlag();
    expect(s.map((x) => x.art)).toContain("Wohnungstür");
    expect(s.every((x) => x.anzahl === 0)).toBe(true);
  });
  it("Mängel zählen", () => {
    expect(anzahlMaengel([{ name: "Bad", zustand: "MANGEL", beschreibung: "Riss" }, ...raumVorschlag(1)])).toBe(1);
  });
});

describe("Voraussetzungen zum Abschließen", () => {
  const voll = {
    datum: new Date(),
    zaehlerangaben: [{ zaehlerId: "z", stand: "1", notiz: null }],
    keineZaehler: false,
    unterschriftVermieterSha: "a".repeat(64),
    unterschriftVermieterName: "Vera Vermieter",
    unterschriftMieterSha: "b".repeat(64),
    unterschriftMieterName: "Max Mieter",
  };
  it("vollständig", () => {
    expect(fehltZumAbschluss(voll)).toEqual([]);
    expect(fehltZumAbschluss({ ...voll, zaehlerangaben: [], keineZaehler: true })).toEqual([]);
  });
  it("nennt alles Fehlende", () => {
    expect(
      fehltZumAbschluss({
        datum: null,
        zaehlerangaben: [],
        keineZaehler: false,
        unterschriftVermieterSha: null,
        unterschriftVermieterName: " ",
        unterschriftMieterSha: null,
        unterschriftMieterName: null,
      }),
    ).toEqual([
      "Datum der Übergabe",
      "mindestens ein Zählerstand oder „keine Zähler“",
      "Unterschrift Vermieter",
      "Name Vermieter",
      "Unterschrift Mieter",
      "Name Mieter",
    ]);
  });
});

describe("Räume umordnen", () => {
  it("ordnet alte Indizes neuen zu und meldet entfallene", () => {
    const { neu, entfallen } = raumZuordnung(4, [0, 2, null, 3]);
    expect([...neu.entries()]).toEqual([
      [0, 0],
      [2, 1],
      [3, 3],
    ]);
    expect(entfallen).toEqual([1]);
  });
  it("ignoriert ungültige und doppelte Herkunft", () => {
    const { neu, entfallen } = raumZuordnung(2, [1, 1, 7, -1]);
    expect([...neu.entries()]).toEqual([[1, 0]]);
    expect(entfallen).toEqual([0]);
  });
});
