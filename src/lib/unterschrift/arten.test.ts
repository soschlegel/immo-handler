import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Angaben } from "@/lib/mietvertrag/angaben";
import { vollstaendig, werte } from "@/lib/mietvertrag/test-daten";
import { bildErlaubt, darfBildTragen, einzigerEigentuemer, istAlleinigerVermieter, mietvertragBildHindernis, SCHREIBEN_ARTEN, UNTERSCHRIFT_ARTEN } from "./arten";

describe("Unterschriftsbild je Schreibenart", () => {
  it("nie bei Schriftform und im Zweifel; Mietvertrag nie ohne Prüfung seiner Angaben; Kündigung und Wohnungsgeberbestätigung sind ausgeschlossen", () => {
    for (const art of ["MIETVERTRAG", "VERTRAGSENTWURF", "AUFHEBUNGSVERTRAG", "KUENDIGUNG", "WOHNUNGSGEBERBESTAETIGUNG", "UEBERGABEPROTOKOLL"]) {
      expect(bildErlaubt(art), art).toBe(false);
      expect(darfBildTragen(art), art).toBe(false);
      if (art !== "MIETVERTRAG") expect(darfBildTragen(art, werte(vollstaendig())), art).toBe(false);
      expect(SCHREIBEN_ARTEN).not.toContain(art);
    }
    for (const [art, e] of Object.entries(UNTERSCHRIFT_ARTEN)) expect(bildErlaubt(art), art).toBe(e.form === "keine" || e.form === "textform");
    for (const unbekannt of ["", "toString", "SELBSTAUSKUNFT"]) expect(bildErlaubt(unbekannt)).toBe(false);
  });

  it("jede einstellbare Art ist erlaubt und nennt ihre Fundstelle", () => {
    expect(SCHREIBEN_ARTEN.filter((a) => !bildErlaubt(a))).toEqual([]);
    for (const e of Object.values(UNTERSCHRIFT_ARTEN)) expect(e.norm.length).toBeGreaterThan(20);
  });

  it("nach dem Bild fragen nur die einstellbaren Arten und der Mietvertrag", () => {
    const ordner = join(process.cwd(), "src/server/dienste");
    const zeilen = readdirSync(ordner)
      .filter((f) => f.endsWith(".ts") && !f.includes(".test."))
      .flatMap((f) => readFileSync(join(ordner, f), "utf8").split(/\r?\n/).filter((z) => z.includes("einsetzer?.lade(")));
    const gefragt = zeilen.flatMap((z) => [...z.slice(z.indexOf("lade(")).matchAll(/"([A-Z]+)"/g)].map((m) => m[1]));
    expect([...new Set(gefragt)].sort()).toEqual([...SCHREIBEN_ARTEN, "MIETVERTRAG"].sort());
  });

  it("Mietvertrag: nur unbefristet, ohne Staffel und Index, Kündigungsverzicht höchstens ein Jahr ab Beginn", () => {
    const hindernis = (aendern: (a: Angaben) => void) => {
      const w = werte(vollstaendig(aendern));
      expect(darfBildTragen("MIETVERTRAG", w)).toBe(mietvertragBildHindernis(w) === null);
      return mietvertragBildHindernis(w);
    };
    const verzicht = (beginn: string, bis: string) => (a: Angaben) => void (a.mietzeit = { ...a.mietzeit, beginn, verzicht: true, verzichtBis: bis });
    expect(hindernis(() => {})).toBeNull();
    expect(hindernis((a) => (a.mietzeit.art = "ZEITMIETVERTRAG"))).toContain("§§ 550, 575 BGB");
    expect(hindernis((a) => (a.miete.erhoehung = "STAFFEL"))).toContain("§ 557a BGB");
    expect(hindernis((a) => (a.miete.erhoehung = "INDEX"))).toContain("§ 557b BGB");
    // Genau ein Jahr (01.02.2027 bis 31.01.2028) geht, ein Tag mehr nicht; ohne lesbare Daten ist die Dauer unbekannt
    expect(hindernis(verzicht("2027-02-01", "2028-01-31"))).toBeNull();
    expect(hindernis(verzicht("2027-02-01", "2028-02-01"))).toContain("§ 550 BGB");
    expect(hindernis(verzicht("2027-02-01", ""))).toContain("§ 550 BGB");
    expect(hindernis(verzicht("", "2027-06-30"))).toContain("§ 550 BGB");
    // Reste eines abgewählten Zeitmietvertrags, Verzichts oder von Staffeln zählen nicht
    expect(hindernis((a) => { a.mietzeit = { ...a.mietzeit, ende: "2030-01-31", verzichtBis: "2030-01-31" }; a.miete.staffeln = [{ ab: "2028-02-01", betrag: "850" }]; })).toBeNull();
  });

  it("Mietvertrag: Der Vertrag muss genau diesen Eigentümer als einzigen Vermieter nennen", () => {
    const e = { name: "Max Mustermann", vertretenDurch: null };
    const passt = (aendern: (a: Angaben) => void, wer: { name: string; vertretenDurch: string | null } = e) => istAlleinigerVermieter(vollstaendig(aendern), wer);
    expect(passt((a) => (a.vermieter.name = " Max  Mustermann "))).toBe(true);
    expect(passt((a) => (a.vermieter.name = "Petra Beispiel"))).toBe(false);
    expect(passt((a) => (a.weitereVermieter = [{ name: "Petra Beispiel", anschrift: "" }]))).toBe(false);
    expect(passt((a) => (a.vermieter.vertreter = "Petra Beispiel"))).toBe(false);
    expect(passt((a) => (a.vermieter.vertreter = "Petra Beispiel"), { ...e, vertretenDurch: "Petra Beispiel" })).toBe(true);
  });

  it("nur genau ein Vermieter, der ein Eigentümer ist; der Betreiber hat keine Id", () => {
    expect(einzigerEigentuemer([{ id: "a" }])).toBe("a");
    expect(einzigerEigentuemer([{ id: "a" }, { id: "b" }])).toBeNull();
    expect(einzigerEigentuemer([{ id: "" }])).toBeNull();
    expect(einzigerEigentuemer([])).toBeNull();
  });
});
