import { describe, expect, it } from "vitest";
import {
  basisQmCent,
  einordnung,
  erreichbarkeit,
  kappung,
  mietpreisbremse,
  mieteJeQmCent,
  monatsbetrag,
  spanneAus,
  spannenFehler,
  wirksameSpanne,
  type BremseAngaben,
} from "./vergleichsmiete";

const SPANNE = { vonCent: 800, bisCent: 1100, mittelCent: 950 };
const OHNE_MITTEL = { vonCent: 800, bisCent: 1100, mittelCent: null };
const FLAECHE = 6500; // 65,00 m²
const BREMSE: BremseAngaben = { gebiet: true, erstbezugNach2014: false, umfassendModernisiert: false, vormieteMonatCent: null };

describe("Vergleichsmiete", () => {
  it("Basis: Mittelwert, sonst Oberwert", () => {
    expect(basisQmCent(SPANNE)).toEqual({ qmCent: 950, art: "mittelwert" });
    expect(basisQmCent(OHNE_MITTEL)).toEqual({ qmCent: 1100, art: "oberwert" });
  });

  it("Miete je m² und Monatsbetrag: 700 € auf 65 m² = 10,77 €/m²; 9,50 €/m² × 65 m² = 617,50 €", () => {
    expect(mieteJeQmCent(70_000, FLAECHE)).toBe(1077);
    expect(mieteJeQmCent(70_000, null)).toBeNull();
    expect(monatsbetrag(950, FLAECHE)).toBe(61_750);
  });

  it("Einordnung unter/in/über", () => {
    expect(einordnung(799, SPANNE)).toBe("unter");
    expect(einordnung(800, SPANNE)).toBe("in");
    expect(einordnung(1100, SPANNE)).toBe("in");
    expect(einordnung(1101, SPANNE)).toBe("ueber");
  });

  it("Spanne aus Spalten, wirksame Spanne (Einheit vor Objekt), Prüfung", () => {
    expect(spanneAus({ vergleichsmieteVonCent: 800, vergleichsmieteBisCent: null, vergleichsmieteMittelCent: null })).toBeNull();
    expect(wirksameSpanne(null, SPANNE)).toEqual({ spanne: SPANNE, herkunft: "objekt" });
    expect(wirksameSpanne(OHNE_MITTEL, SPANNE)?.herkunft).toBe("einheit");
    expect(spannenFehler({ vonCent: null, bisCent: null, mittelCent: null })).toBeNull();
    expect(spannenFehler({ vonCent: 900, bisCent: 800, mittelCent: null })).toMatch(/nicht über/);
    expect(spannenFehler({ vonCent: 800, bisCent: null, mittelCent: null })).toMatch(/von.*bis/);
    expect(spannenFehler({ vonCent: 800, bisCent: 900, mittelCent: 950 })).toMatch(/innerhalb/);
    expect(spannenFehler(SPANNE)).toBeNull();
  });
});

describe("Mietpreisbremse (§§ 556d–556f BGB)", () => {
  it("Vergleichsmiete 617,50 € + 10 % = 679,25 €", () => {
    expect(mietpreisbremse(61_750, BREMSE)).toEqual({ gilt: true, grenzeCent: 67_925, zulaessigCent: 67_925, vormieteMassgeblich: false });
  });

  it("ohne Mittelwert mit dem Oberwert: 11,00 €/m² × 65 m² = 715,00 €, zulässig 786,50 €", () => {
    const vergleich = monatsbetrag(basisQmCent(OHNE_MITTEL).qmCent, FLAECHE);
    expect(vergleich).toBe(71_500);
    expect(mietpreisbremse(vergleich, BREMSE)).toMatchObject({ zulaessigCent: 78_650 });
  });

  it("höhere Vormiete (800 €) ist zulässig, niedrigere ändert nichts", () => {
    expect(mietpreisbremse(61_750, { ...BREMSE, vormieteMonatCent: 80_000 })).toMatchObject({ zulaessigCent: 80_000, vormieteMassgeblich: true });
    expect(mietpreisbremse(61_750, { ...BREMSE, vormieteMonatCent: 60_000 })).toMatchObject({ zulaessigCent: 67_925, vormieteMassgeblich: false });
  });

  it("Ausnahmen: kein Gebiet, Erstbezug nach 1.10.2014, umfassende Modernisierung", () => {
    expect(mietpreisbremse(61_750, { ...BREMSE, gebiet: false })).toEqual({ gilt: false, grund: "kein-gebiet" });
    expect(mietpreisbremse(61_750, { ...BREMSE, erstbezugNach2014: true })).toEqual({ gilt: false, grund: "erstbezug" });
    expect(mietpreisbremse(61_750, { ...BREMSE, umfassendModernisiert: true })).toEqual({ gilt: false, grund: "modernisierung" });
  });
});

describe("Kappungsgrenze (§ 558 Abs. 3 BGB)", () => {
  it("20 %: 450 € → 540 € → 617,50 € (Vergleichsmiete)", () => {
    const k = kappung(45_000, 61_750, false);
    expect(k).toMatchObject({ grenzeBp: 2000, runden: [54_000, 61_750], hoechstCent: 61_750 });
  });

  it("15 %: 450 € → 517,50 € → 595,13 € → 617,50 €", () => {
    expect(kappung(45_000, 61_750, true).runden).toEqual([51_750, 59_513, 61_750]);
  });

  it("aktuelle Miete schon über der Vergleichsmiete: keine Erhöhung; Miete 0: keine Runde", () => {
    expect(kappung(70_000, 61_750, false)).toMatchObject({ runden: [], hoechstCent: 70_000 });
    expect(kappung(0, 61_750, false).runden).toEqual([]);
  });

  it("Erreichbarkeit der nötigen Miete", () => {
    const k = kappung(45_000, 61_750, false);
    expect(erreichbarkeit(40_000, k)).toEqual({ art: "sofort" });
    expect(erreichbarkeit(54_000, k)).toEqual({ art: "runde", runde: 1 });
    expect(erreichbarkeit(60_000, k)).toEqual({ art: "runde", runde: 2 });
    expect(erreichbarkeit(65_000, k)).toEqual({ art: "nicht", grund: "vergleichsmiete" });
  });

  it("sehr niedrige Miete: nach fünf Runden noch nicht bei der Vergleichsmiete", () => {
    const k = kappung(10_000, 61_750, true);
    expect(k.runden).toHaveLength(5);
    expect(erreichbarkeit(60_000, k)).toEqual({ art: "nicht", grund: "runden" });
  });
});
