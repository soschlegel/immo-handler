import { describe, expect, it } from "vitest";
import { klappStand, klappText, kuerze, SICHTBARE_BUCHUNGEN } from "./kurzliste";

describe("Kurze Liste", () => {
  it("zeigt höchstens die Grenze, der Rest ist eingeklappt", () => {
    expect(kuerze(31, SICHTBARE_BUCHUNGEN)).toEqual({ sichtbar: 8, weitere: 23 });
    expect(kuerze(9, 8)).toEqual({ sichtbar: 8, weitere: 1 });
  });

  it("bis zur Grenze und ohne Grenze steht alles offen", () => {
    expect(kuerze(8, 8)).toEqual({ sichtbar: 8, weitere: 0 });
    expect(kuerze(0, 8)).toEqual({ sichtbar: 0, weitere: 0 });
    expect(kuerze(50)).toEqual({ sichtbar: 50, weitere: 0 });
  });

  it("der Knopf nennt die Zahl und kehrt sich um", () => {
    expect(klappText(23, false)).toBe("Weitere 23 anzeigen");
    expect(klappText(23, true)).toBe("Weniger anzeigen");
  });
});

describe("Ausklappen in Schritten", () => {
  it("erst die Grenze, dann je Schritt 25, zuletzt der Rest; derselbe Knopf klappt wieder zu", () => {
    expect(klappStand(81, 5, 0)).toEqual({ sichtbar: 5, rest: 76, knopf: "Weitere 25 von 76 anzeigen", zuklappen: false });
    expect(klappStand(81, 5, 3)).toEqual({ sichtbar: 80, rest: 1, knopf: "Weitere 1 anzeigen", zuklappen: true });
    expect(klappStand(81, 5, 4)).toEqual({ sichtbar: 81, rest: 0, knopf: "Weniger anzeigen", zuklappen: false });
    expect(klappStand(12, 5, 0).knopf).toBe("Weitere 7 anzeigen");
  });
});
