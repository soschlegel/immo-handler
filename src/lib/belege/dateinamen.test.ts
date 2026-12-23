import { describe, expect, it } from "vitest";
import { endung, exportDateiname, PfadVergabe, sichererTeil } from "./dateinamen";
import { leseMappenWahl, mappenParameter } from "./wahl";

describe("Dateinamen im Export", () => {
  it("entfernt Pfad- und Steuerzeichen, behält Umlaute", () => {
    expect(sichererTeil("../../etc/passwd")).toBe("etc-passwd");
    expect(sichererTeil("Rechnung: Müller & Söhne\n\t*Bad*")).toBe("Rechnung-_Müller_&_Söhne_-Bad");
    expect(sichererTeil("  ")).toBe("Dokument");
    expect(sichererTeil("CON")).toBe("CON_");
    expect([...sichererTeil("ä".repeat(200))]).toHaveLength(80);
  });

  it("Endung aus dem Dateinamen, sonst aus dem Typ", () => {
    expect(endung("scan.PDF", "application/pdf")).toBe("pdf");
    expect(endung("ohne-endung", "image/jpeg")).toBe("jpg");
    expect(endung("x.tar.gzipped", "text/plain")).toBe("txt");
  });

  it("vergibt eindeutige Pfade (ohne Rücksicht auf Groß-/Kleinschreibung)", () => {
    const v = new PfadVergabe();
    const t = new Date("2025-03-01T00:00:00Z");
    expect(v.pfad("Rechnungen", t, "Heizung", "a.pdf", "application/pdf")).toBe("Rechnungen/2025-03-01_Heizung.pdf");
    expect(v.pfad("Rechnungen", t, "heizung", "b.pdf", "application/pdf")).toBe("Rechnungen/2025-03-01_heizung_2.pdf");
    expect(v.pfad("Rechnungen", t, "Heizung", "c.pdf", "application/pdf")).toBe("Rechnungen/2025-03-01_Heizung_3.pdf");
    expect(v.pfad("Sonstiges", t, "Heizung", "c.pdf", "application/pdf")).toBe("Sonstiges/2025-03-01_Heizung.pdf");
  });

  it("Name der Exportdatei", () => {
    expect(exportDateiname(2025, "steuerlich", { art: "gesamt" }, "Alle Objekte", "zip")).toBe("Jahresmappe_2025_steuerlich_gesamt.zip");
    expect(exportDateiname(2025, "angefallen", { art: "wohnung", id: "x" }, "Lindenhof · WE 1", "pdf")).toBe("Jahresmappe_2025_angefallen_Lindenhof_·_WE_1.pdf");
  });
});

describe("Auswahl lesen", () => {
  it("liest gültige Werte und meldet ungültige", () => {
    expect(leseMappenWahl({ jahr: "2025", sicht: "angefallen", wohnung: "abc", steuer: "35a", art: "rechnung", eigentuemer: "e1" })).toEqual({
      wahl: { jahr: 2025, sicht: "angefallen", bereich: { art: "wohnung", id: "abc" }, steuer: "35a", art: "rechnung", eigentuemer: "e1" },
      fehler: {},
    });
    const { wahl, fehler } = leseMappenWahl({ jahr: "25", sicht: "bar", wohnung: "a", wohnobjekt: "b", steuer: "x", art: "y" });
    expect(wahl).toEqual({ jahr: null, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null, eigentuemer: null });
    expect(Object.keys(fehler).sort()).toEqual(["art", "bereich", "jahr", "sicht", "steuer"]);
    // Vorgabe der Sicht: steuerlich
    expect(leseMappenWahl({}).wahl.sicht).toBe("steuerlich");
  });

  it("baut Parameter ohne Vorgaben, aber immer mit der Sicht", () => {
    expect(mappenParameter({ jahr: 2025, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null }).toString()).toBe("jahr=2025&sicht=steuerlich");
    expect(mappenParameter({ jahr: 2025, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null, eigentuemer: "e1" }).toString()).toBe(
      "jahr=2025&sicht=steuerlich&eigentuemer=e1",
    );
    expect(mappenParameter({ jahr: 2025, sicht: "angefallen", bereich: { art: "wohnobjekt", id: "o" }, steuer: "35a", art: "buchung" }).toString()).toBe(
      "jahr=2025&sicht=angefallen&wohnobjekt=o&steuer=35a&art=buchung",
    );
  });
});
