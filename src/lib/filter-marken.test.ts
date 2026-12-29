import { describe, expect, it } from "vitest";
import { filterMarken, filterText } from "./filter-marken";

describe("Marken aktiver Filter", () => {
  it("nimmt genau den einen Filter heraus und behält alles andere", () => {
    const p = { reiter: "buchungen", jahr: "alle", art: "AUSGABE", ort: "", kandidaten: "1" };
    expect(filterMarken("/finanzen", p, [{ name: "art", text: "Art: Ausgabe" }, false, { name: "kandidaten", text: "auch Kaufkandidaten" }])).toEqual([
      { text: "Art: Ausgabe", href: "/finanzen?reiter=buchungen&jahr=alle&kandidaten=1" },
      { text: "auch Kaufkandidaten", href: "/finanzen?reiter=buchungen&jahr=alle&art=AUSGABE" },
    ]);
  });

  it("führt ohne übrige Filter zur Liste selbst", () => {
    expect(filterMarken("/aufgaben", { status: "alle" }, [{ name: "status", text: "x" }])).toEqual([{ text: "x", href: "/aufgaben" }]);
  });

  it("entfernt bei mehreren Werten nur den genannten", () => {
    expect(filterMarken("/kontakte", { art: ["mieter", "kontakte"] }, [{ name: "art", wert: "mieter", text: "Mieter" }])[0].href).toBe("/kontakte?art=kontakte");
  });

  it("setzt die Vorgabe ein, wenn Weglassen sie nicht ergibt", () => {
    expect(filterMarken("/finanzen", { ort: "a", jahr: "alle" }, [{ name: "jahr", text: "alle Jahre", statt: "2026" }])[0].href).toBe("/finanzen?ort=a&jahr=2026");
  });

  it("beschriftet mit dem Text der Auswahl", () => {
    expect(filterText("Status", [{ wert: "OFFEN", text: "offen" }], "OFFEN")).toBe("Status: offen");
    expect(filterText("Status", [], "NEU")).toBe("Status: NEU");
  });
});
