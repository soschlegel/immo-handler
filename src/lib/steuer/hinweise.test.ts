// Paket „hinweise“: Bündelung der Liste „Bitte prüfen“, „Bewusst ohne Abschreibung“ in den Regeln und im CSV.
import { describe, expect, it } from "vitest";
import { berechneSteuerReport, type ReportWohnung } from "@/lib/steuer-report";
import { steuerReportCsv } from "@/lib/steuer-report-csv";
import { buendleHinweise, EINZELN, gruppenTitel, pruefenUeberschrift } from "./hinweise";
import { pruefPunkte, type PruefPunkt, type PruefWohnung } from "./pruefen";

const punkt = (art: PruefPunkt["art"], wohnungId: string, text = "gleich", fundstelle: string | null = "§ 1"): PruefPunkt => ({
  art,
  wohnungId,
  wohnobjektId: null,
  titel: `Haus · ${wohnungId}`,
  text,
  fundstelle,
});

describe("buendleHinweise", () => {
  it("bündelt je Art ab zwei Hinweisen an der Stelle des ersten; Fälle zählen jede Einheit", () => {
    const punkte = [
      punkt("ruecklageUnbekannt", "w1"),
      punkt("afaFehlt", "w1"),
      punkt("ruecklageUnbekannt", "w2"),
      punkt("afaFehlt", "w2"),
      punkt("afaFehlt", "w3"),
      punkt("verbilligt", "w3", "60 %"),
    ];
    const { zeilen, faelle } = buendleHinweise(punkte);
    expect(faelle).toBe(6);
    expect(zeilen.map((z) => (z.typ === "einzeln" ? [z.punkt.art, z.punkt.wohnungId] : [z.art, z.punkte.map((p) => p.wohnungId)]))).toEqual([
      ["ruecklageUnbekannt", "w1"],
      ["afaFehlt", ["w1", "w2", "w3"]],
      ["ruecklageUnbekannt", "w2"],
      ["verbilligt", "w3"],
    ]);
    expect(zeilen[1]).toMatchObject({ typ: "gruppe", titel: "3 vermietete Einheiten ohne Abschreibung", text: "gleich", fundstelle: "§ 1" });
    expect(pruefenUeberschrift(faelle)).toBe("Bitte prüfen (6 Fälle)");
    expect(pruefenUeberschrift(1)).toBe("Bitte prüfen (1 Fall)");
  });

  it("Arten mit eigener Aktion bleiben einzeln; verschiedene Texte und Fundstellen bleiben je Eintrag", () => {
    for (const art of EINZELN) expect(buendleHinweise([punkt(art, "a"), punkt(art, "b")]).zeilen.every((z) => z.typ === "einzeln")).toBe(true);
    const [z] = buendleHinweise([punkt("verbilligt", "a", "50 %"), punkt("verbilligt", "b", "60 %", null)]).zeilen;
    expect(z).toMatchObject({ typ: "gruppe", titel: "2 Einheiten mit Kaltmiete unter 66 % der Vergleichsmiete", text: null, fundstelle: null });
    expect(buendleHinweise([])).toEqual({ zeilen: [], faelle: 0 });
    expect(gruppenTitel("tilgung", 2)).toBe("2 Tilgungen als steuerrelevant markiert");
  });
});

describe("Bewusst ohne Abschreibung (Regel 2 in pruefen.ts)", () => {
  const basis = { jahr: 2026, objekte: [{ id: "o1", name: "Haus (am Objekt)" }], ruecklage: new Map(), verteilt: [], tilgung: [], instandhaltung: [] };
  const w = (id: string, mehr: Partial<PruefWohnung> = {}): PruefWohnung => ({
    id,
    titel: `Haus · ${id}`,
    wohnobjektId: "o1",
    vermietetImJahr: true,
    selbstnutzungen: [],
    mietvergleich: null,
    ...mehr,
  });

  it("entfällt mit Haken; Version der Einheit für die Aktion; Reihe am Objekt gilt für alle Einheiten", () => {
    const r = pruefPunkte({ ...basis, wohnungen: [w("w1", { version: 4 }), w("w2", { ohneAbschreibung: true })], abschreibungen: [] });
    expect(r.map((p) => [p.art, p.wohnungId, p.einheitVersion])).toEqual([["afaFehlt", "w1", 4]]);
    const amObjekt = { id: "a1", bezeichnung: "Kauf", bemessungCent: 100, satzBp: 200, beginn: new Date(Date.UTC(2020, 0, 1)), ende: null, wohnungId: null, wohnobjektId: "o1" };
    expect(pruefPunkte({ ...basis, wohnungen: [w("w1")], abschreibungen: [amObjekt] })).toEqual([]);
  });
});

describe("CSV: Bitte prüfen je Einheit eine Zeile mit Art und Zusammenfassung", () => {
  it("gebündelte Hinweise bleiben maschinenlesbar", () => {
    const wohnungen: ReportWohnung[] = ["WE 1", "WE 2", "Garage"].map((b, i) => ({
      id: `w${i}`,
      bezeichnung: b,
      wohnobjektName: "Haus",
      wohnobjektId: "o1",
      vermietetImJahr: true,
      ohneAbschreibung: b === "Garage",
      version: 1,
    }));
    const r = berechneSteuerReport({ jahr: 2026, buchungen: [], grundsteuern: [], wohnungen, objekte: [{ id: "o1", name: "Haus" }] });
    expect(r.pruefen.map((p) => p.wohnungId)).toEqual(["w0", "w1"]);
    const zeilen = steuerReportCsv(r).split("\r\n");
    const kopf = zeilen.findIndex((z) => z.startsWith("Bereich;Hinweis;Fundstelle;Art;Zusammenfassung"));
    expect(kopf).toBeGreaterThan(0);
    expect(zeilen.slice(kopf + 1, kopf + 3).map((z) => z.split(";").slice(3))).toEqual([
      ["afaFehlt", "2 vermietete Einheiten ohne Abschreibung", "w0", ""],
      ["afaFehlt", "2 vermietete Einheiten ohne Abschreibung", "w1", ""],
    ]);
  });
});
