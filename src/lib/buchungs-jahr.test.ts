import { describe, expect, it } from "vitest";
import { buchungsJahr, jahrAuswahlWert } from "./buchungs-jahr";

const HEUTE = new Date(Date.UTC(2026, 11, 23));

describe("buchungsJahr", () => {
  it("startet ohne Angabe im laufenden Jahr", () => {
    expect(buchungsJahr({}, HEUTE)).toBe("2026");
    expect(buchungsJahr({ reiter: "buchungen", eigentuemer: "e1" }, HEUTE)).toBe("2026");
  });

  it("„alle“ und ein leerer Wert (alte Adressen) zeigen alle Jahre", () => {
    expect(buchungsJahr({ jahr: "alle" }, HEUTE)).toBe("");
    expect(buchungsJahr({ jahr: "" }, HEUTE)).toBe("");
    expect(jahrAuswahlWert("")).toBe("alle");
    expect(jahrAuswahlWert("2025")).toBe("2025");
  });

  it("ein gewähltes Jahr bleibt", () => {
    expect(buchungsJahr({ jahr: "2024" }, HEUTE)).toBe("2024");
  });

  it("mit einem anderen Filter ohne Jahr gelten alle Jahre (Links von Einheit und Objekt)", () => {
    expect(buchungsJahr({ ort: "wohnung:w1" }, HEUTE)).toBe("");
    expect(buchungsJahr({ beleg: "ohne" }, HEUTE)).toBe("");
    expect(buchungsJahr({ ort: "", art: "" }, HEUTE)).toBe("2026");
  });
});
