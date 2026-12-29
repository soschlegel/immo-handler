import { describe, expect, it } from "vitest";
import { rueckweg } from "./rueckweg";

const LEER = { abrechnung: null, mietverhaeltnis: null, schaden: null, interessent: null, email: null, wohnung: null, wohnobjekt: null, anhaenge: [] };

describe("Weg zurück nach einer E-Mail", () => {
  it("führt zum genauesten Bezug", () => {
    const mv = { mietverhaeltnis: { id: "m" } };
    expect(rueckweg({ ...LEER, ...mv, abrechnung: { id: "a", jahr: 2025 } })).toEqual({ text: "Zurück zur Abrechnung 2025", href: "/abrechnungen/a" });
    expect(rueckweg({ ...LEER, ...mv, anhaenge: [{ dokument: null }, { dokument: { kategorie: "MIETVERTRAG" } }] })).toEqual({ text: "Zurück zum Mietvertrag", href: "/mietverhaeltnisse/m?reiter=vertrag#mietvertrag" });
    expect(rueckweg({ ...LEER, ...mv, anhaenge: [{ dokument: { kategorie: "KORRESPONDENZ" } }] })).toEqual({ text: "Zurück zum Mietverhältnis", href: "/mietverhaeltnisse/m" });
    expect(rueckweg({ ...LEER, schaden: { id: "s" } })?.href).toBe("/schaeden/s");
    expect(rueckweg({ ...LEER, interessent: { id: "i" } })?.href).toBe("/interessenten/i");
    expect(rueckweg({ ...LEER, email: { id: "e" } })?.href).toBe("/postfach/e");
  });

  it("ohne Bezug (Testnachricht) keiner", () => {
    expect(rueckweg(LEER)).toBeNull();
  });
});
