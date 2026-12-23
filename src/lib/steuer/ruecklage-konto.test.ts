// Paket „konto“: Rücklagenanteil aus den Hausgeld-Zahlungen laut Kontoauszug als vorläufige Zuführung.

import { describe, expect, it } from "vitest";
import { ruecklageFuer, type HausgeldAngabe } from "./ruecklage";

const angabe = (p: Partial<HausgeldAngabe>): HausgeldAngabe => ({ wohnungId: "w1", abrechnungId: null, zufuehrungCent: null, entnahmeCent: null, planId: null, planCent: null, ...p });

describe("Rücklage laut Kontoauszug", () => {
  it("gilt vorläufig, wenn weder Abrechnung noch Wirtschaftsplan etwas nennen", () => {
    expect(ruecklageFuer(1_068_000, angabe({ kontoauszugCent: 244_128 }))).toEqual({ quelle: "kontoauszug", abzugCent: 244_128, entnahmeCent: null, hoeherAlsHausgeld: false, unvollstaendig: null });
  });
  it("Wirtschaftsplan von Hand und Abrechnung haben Vorrang", () => {
    expect(ruecklageFuer(1_068_000, angabe({ kontoauszugCent: 244_128, planCent: 240_000 })).quelle).toBe("plan");
    expect(ruecklageFuer(1_068_000, angabe({ kontoauszugCent: 244_128, planCent: 240_000, zufuehrungCent: 250_000 })).quelle).toBe("abrechnung");
  });
  it("ohne Hausgeld keine Zuführung", () => {
    expect(ruecklageFuer(0, angabe({ kontoauszugCent: 100 })).quelle).toBe("ohne");
  });
});
