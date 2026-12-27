import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bildErlaubt, einzigerEigentuemer, SCHREIBEN_ARTEN, UNTERSCHRIFT_ARTEN } from "./arten";

describe("Unterschriftsbild je Schreibenart", () => {
  it("nie bei Schriftform und im Zweifel; Vertrag, Kündigung und Wohnungsgeberbestätigung sind ausgeschlossen", () => {
    for (const art of ["MIETVERTRAG", "VERTRAGSENTWURF", "AUFHEBUNGSVERTRAG", "KUENDIGUNG", "WOHNUNGSGEBERBESTAETIGUNG", "MIETANGEBOT", "UEBERGABEPROTOKOLL"]) {
      expect(bildErlaubt(art), art).toBe(false);
      expect(SCHREIBEN_ARTEN).not.toContain(art);
    }
    for (const [art, e] of Object.entries(UNTERSCHRIFT_ARTEN)) expect(bildErlaubt(art), art).toBe(e.form === "keine" || e.form === "textform");
    for (const unbekannt of ["", "toString", "SELBSTAUSKUNFT"]) expect(bildErlaubt(unbekannt)).toBe(false);
  });

  it("jede einstellbare Art ist erlaubt und nennt ihre Fundstelle", () => {
    expect(SCHREIBEN_ARTEN.filter((a) => !bildErlaubt(a))).toEqual([]);
    for (const e of Object.values(UNTERSCHRIFT_ARTEN)) expect(e.norm.length).toBeGreaterThan(20);
  });

  it("jede einstellbare Art wird von genau einem Dienst erzeugt, keine andere fragt nach dem Bild", () => {
    const ordner = join(process.cwd(), "src/server/dienste");
    const zeilen = readdirSync(ordner)
      .filter((f) => f.endsWith(".ts") && !f.includes(".test."))
      .flatMap((f) => readFileSync(join(ordner, f), "utf8").split(/\r?\n/).filter((z) => z.includes("einsetzer?.lade(")));
    const gefragt = zeilen.flatMap((z) => [...z.slice(z.indexOf("lade(")).matchAll(/"([A-Z]+)"/g)].map((m) => m[1]));
    expect([...new Set(gefragt)].sort()).toEqual([...SCHREIBEN_ARTEN].sort());
  });

  it("nur genau ein Vermieter, der ein Eigentümer ist; der Betreiber hat keine Id", () => {
    expect(einzigerEigentuemer([{ id: "a" }])).toBe("a");
    expect(einzigerEigentuemer([{ id: "a" }, { id: "b" }])).toBeNull();
    expect(einzigerEigentuemer([{ id: "" }])).toBeNull();
    expect(einzigerEigentuemer([])).toBeNull();
  });
});
