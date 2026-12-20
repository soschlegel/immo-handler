import { describe, expect, it } from "vitest";
import { brauchbarerText, brauchtTexterkennung, seitenText, texterkennungMoeglich, texterkennungStartbar, textJobNoetig } from "./texterkennung";

describe("Regeln der Texterkennung", () => {
  it("geeignet: PDF und Bilder, keine Fotos und Exposés, kein Klartext", () => {
    expect(texterkennungMoeglich("application/pdf", "RECHNUNG")).toBe(true);
    expect(texterkennungMoeglich("image/jpeg", "KORRESPONDENZ")).toBe(true);
    expect(texterkennungMoeglich("image/jpeg", "FOTO")).toBe(false);
    expect(texterkennungMoeglich("application/pdf", "EXPOSE")).toBe(false);
    expect(texterkennungMoeglich("text/plain", "SONSTIGES")).toBe(false);
    expect(textJobNoetig("image/webp")).toBe(true);
    expect(textJobNoetig("application/zip")).toBe(false);
  });

  it("nahezu leer: weniger als 30 Zeichen je Seite; Bilder immer", () => {
    const basis = { mimeTyp: "application/pdf", kategorie: "RECHNUNG" };
    expect(brauchtTexterkennung({ ...basis, text: null })).toBe(true);
    expect(brauchtTexterkennung({ ...basis, text: "Seite 1  Seite 2", seiten: 2 })).toBe(true);
    expect(brauchtTexterkennung({ ...basis, text: "x".repeat(70), seiten: 2 })).toBe(false);
    expect(brauchtTexterkennung({ mimeTyp: "image/png", kategorie: "SONSTIGES", text: "" })).toBe(true);
    expect(brauchtTexterkennung({ mimeTyp: "image/png", kategorie: "FOTO", text: "" })).toBe(false);
  });

  it("brauchbarer Text: mindestens drei Wörter", () => {
    expect(brauchbarerText("~ | ._ ii")).toBe(false);
    expect(brauchbarerText("Sehr geehrte Mieterin")).toBe(true);
  });

  it("Seiten und Startbarkeit", () => {
    expect(seitenText(20, 57)).toBe("nur die ersten 20 von 57 Seiten");
    expect(seitenText(1, 1)).toBe("1 Seite");
    expect(seitenText(null, null)).toBeNull();
    expect(texterkennungStartbar("LAEUFT")).toBe(false);
    expect(texterkennungStartbar("FEHLER")).toBe(true);
  });
});
