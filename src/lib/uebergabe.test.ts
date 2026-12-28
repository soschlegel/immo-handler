import { describe, expect, it } from "vitest";
import {
  anzahlMaengel,
  AUFNAHME_SCHRITTE,
  fehltZumAbschluss,
  MAX_SCHLUESSEL,
  raumVorschlag,
  raumZuordnung,
  schluesselMitVorgabe,
  schluesselVorschlag,
  schrittAusAdresse,
} from "./uebergabe";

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

describe("Aufnahme am Handy (Paket „navigation“)", () => {
  it("zeigt die üblichen Schlüsselarten auch nach dem Neuladen, mit gespeicherter Anzahl", () => {
    // gespeichert werden nur Arten mit Anzahl > 0
    const s = schluesselMitVorgabe([
      { art: "Wohnungstür", anzahl: 2, notiz: "Sicherheitsschloss" },
      { art: "Fahrradraum", anzahl: 1, notiz: null },
    ]);
    expect(s.map((x) => [x.art, x.anzahl])).toEqual([
      ["Haustür", 0],
      ["Wohnungstür", 2],
      ["Briefkasten", 0],
      ["Keller", 0],
      ["Garage / Stellplatz", 0],
      ["Fahrradraum", 1],
    ]);
    expect(s[1].notiz).toBe("Sicherheitsschloss");
    expect(schluesselMitVorgabe([])).toEqual(schluesselVorschlag());
  });

  it("beginnt mit den Schlüsseln der Einheit; „Haustürschlüssel“ ersetzt „Haustür“, keine gespeicherte Zeile geht verloren", () => {
    const s = schluesselVorschlag([{ art: "Haustürschlüssel", anzahl: 2 }]);
    expect(s).toEqual([{ art: "Haustürschlüssel", anzahl: 2, notiz: null }]);
    expect(schluesselVorschlag([{ art: "Tor", anzahl: 2 }], true)).toEqual([{ art: "Tor", anzahl: 0, notiz: null }]);
    expect(schluesselMitVorgabe([...s, { art: "Haustür", anzahl: 1, notiz: null }]).map((x) => [x.art, x.anzahl])).toEqual([
      ["Haustürschlüssel", 2],
      ["Wohnungstür", 0],
      ["Briefkasten", 0],
      ["Keller", 0],
      ["Garage / Stellplatz", 0],
      ["Haustür", 1],
    ]);
  });

  it("bleibt bei vielen eigenen Arten in der Höchstzahl und behält alle gespeicherten", () => {
    const eigene = Array.from({ length: MAX_SCHLUESSEL - 1 }, (_, i) => ({ art: `Tür ${i}`, anzahl: 1, notiz: null }));
    const s = schluesselMitVorgabe(eigene);
    expect(s).toHaveLength(MAX_SCHLUESSEL);
    expect(eigene.every((e) => s.includes(e))).toBe(true);
  });

  it("liest den Schritt aus der Adresse", () => {
    expect(AUFNAHME_SCHRITTE).toHaveLength(6);
    expect(schrittAusAdresse("unterschriften")).toBe(5);
    expect(schrittAusAdresse("schluessel")).toBe(2);
    expect(schrittAusAdresse(null)).toBe(0);
    expect(schrittAusAdresse("unsinn")).toBe(0);
  });
});
