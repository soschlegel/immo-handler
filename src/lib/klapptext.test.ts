import { describe, expect, it } from "vitest";
import { istGekuerzt, knopfText, knopfZeigen } from "./klapptext";

describe("Klapptext", () => {
  it("erkennt abgeschnittenen Text mit einem Pixel Spielraum", () => {
    expect(istGekuerzt(120, 60)).toBe(true);
    expect(istGekuerzt(60, 60)).toBe(false);
    expect(istGekuerzt(61, 60)).toBe(false);
    expect(istGekuerzt(62, 60)).toBe(true);
  });

  it("zeigt den Knopf nur bei gekürztem oder aufgeklapptem Text", () => {
    expect(knopfZeigen(false, false)).toBe(false);
    expect(knopfZeigen(true, false)).toBe(true);
    expect(knopfZeigen(false, true)).toBe(true);
  });

  it("beschriftet den Knopf je nach Zustand", () => {
    expect(knopfText(false)).toBe("mehr anzeigen");
    expect(knopfText(true)).toBe("weniger");
  });
});
