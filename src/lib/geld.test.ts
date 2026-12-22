import { describe, expect, it } from "vitest";
import { centText, centZuEingabe, formatiereEuro, leseEuro } from "./geld";

describe("leseEuro", () => {
  it.each([
    ["850", 85000],
    ["850,5", 85050],
    ["850,50", 85050],
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["1.234", 123400],
    ["1.234.567,89", 123456789],
    ["850.50", 85050],
    ["850.5", 85050],
    [" 1.234,56 € ", 123456],
    ["0", 0],
    ["0,01", 1],
    ["1 234,00", 123400],
  ])("%s → %i Cent", (eingabe, cent) => {
    expect(leseEuro(eingabe)).toBe(cent);
  });

  it.each(["", "€", "abc", "-5", "1,234", "12,3,4", "1.23.4", "1.2345", "12.345,6.7", "1e3", "20000000,01", "99999999999"])(
    "%s ist ungültig",
    (eingabe) => {
      expect(leseEuro(eingabe)).toBeNull();
    },
  );
});

describe("formatiereEuro", () => {
  it("formatiert deutsch mit Euro-Zeichen", () => {
    expect(formatiereEuro(123456)).toBe("1.234,56 €");
    expect(formatiereEuro(0)).toBe("0,00 €");
    expect(formatiereEuro(5)).toBe("0,05 €");
  });
  it("leer bei null", () => {
    // Paket „pflege3“: geschütztes Leerzeichen vor „€“, echtes Minus (U+2212) wie centText.
    expect(formatiereEuro(-123456)).toBe("\u22121.234,56\u00a0€");
    expect(formatiereEuro(123456)).toBe(centText(123456));
    expect(formatiereEuro(null)).toBe("");
    expect(formatiereEuro(undefined)).toBe("");
  });
});

describe("centZuEingabe", () => {
  it("lässt sich wieder einlesen", () => {
    for (const cent of [0, 1, 85000, 123456, 123456789]) {
      expect(leseEuro(centZuEingabe(cent))).toBe(cent);
    }
    expect(centZuEingabe(null)).toBe("");
  });
});
