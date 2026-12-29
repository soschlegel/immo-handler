import { describe, expect, it } from "vitest";
import { imSchreiben, istOhneKosten, ohneKostenStand, ohneKostenText } from "./ohne-kosten";

const a = (umlagefaehigCent: number | null, vorauszahlungenCent: number | null, ergebnisCent: number | null, art = "NEBENKOSTEN") => ({ id: "a", art, umlagefaehigCent, vorauszahlungenCent, ergebnisCent });

describe("Abrechnung ohne Kosten", () => {
  it("nur Nebenkosten mit 0 € und gerechnetem Ergebnis", () => {
    expect(istOhneKosten(a(0, 192_000, -192_000))).toBe(true);
    expect(istOhneKosten(a(null, 192_000, -192_000))).toBe(true);
    // nur das Ergebnis einer alten Abrechnung eingetragen: Kosten unbekannt; im Schreiben stünden sie als 0,00 €
    expect(istOhneKosten(a(null, null, 12_345))).toBe(false);
    expect(istOhneKosten(imSchreiben(a(null, null, 12_345)))).toBe(true);
    expect(istOhneKosten(a(0, 0, 0))).toBe(true);
    expect(istOhneKosten(a(1, 192_000, -191_999))).toBe(false);
    expect(istOhneKosten(a(null, null, null))).toBe(false);
    expect(istOhneKosten(a(0, 100, -100, "HAUSGELD"))).toBe(false);
  });

  it("nennt die Folge mit Betrag", () => {
    expect(ohneKostenText(a(0, 192_000, -192_000)).replace(/\s/g, " ")).toBe("In dieser Abrechnung sind 0,00 € Kosten angesetzt. Der Mieter bekäme alle Vorauszahlungen zurück: Guthaben 1.920,00 €.");
    expect(ohneKostenText(a(0, 100, -5000)).replace(/\s/g, " ")).toContain("ein Guthaben von 50,00 €");
    expect(ohneKostenText(a(0, 0, 0)).replace(/\s/g, " ")).toContain("Das Ergebnis wäre 0,00 €.");
    expect(ohneKostenText(a(null, 0, 1000)).replace(/\s/g, " ")).toContain("Nachzahlung von 10,00 €");
  });

  it("der gezeigte Stand hängt an Abrechnung und Ergebnis, nicht an der Reihenfolge", () => {
    expect(ohneKostenStand([{ id: "b", ergebnisCent: 1 }, { id: "a", ergebnisCent: -2 }])).toBe("a:-2,b:1");
  });
});
