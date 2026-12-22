import { describe, expect, it } from "vitest";
import type { Anteil } from "./eigentum";
import type { BuchungsArt, BuchungsKategorie } from "./finanzen";
import { berechneSteuerReport, type ReportBuchung, type SteuerReport, type Summen } from "./steuer-report";
import { steuerReportFuerEigentuemer, type ReportAnteile } from "./steuer-report-eigentum";

let n = 0;
function b(ort: { wohnungId?: string; wohnobjektId?: string }, art: BuchungsArt, kategorie: BuchungsKategorie, betragCent: number): ReportBuchung {
  n += 1;
  return {
    id: `b${String(n).padStart(3, "0")}`,
    art,
    kategorie,
    betragCent,
    datum: new Date("2025-03-01T00:00:00Z"),
    beschreibung: null,
    steuerrelevant: true,
    wohnungId: ort.wohnungId ?? null,
    wohnobjektId: ort.wohnobjektId ?? null,
    beleg: null,
  };
}

const a = (eigentuemerId: string, basispunkte: number): Anteil => ({ eigentuemerId, basispunkte });

/** Haus o1 mit WE 1 (selbst genutzt bis 30.6.) und WE 2; Grundsteuer und Buchungen mit krummen Beträgen. */
function gesamtReport(): SteuerReport {
  return berechneSteuerReport({
    jahr: 2025,
    buchungen: [
      b({ wohnungId: "wA" }, "EINNAHME", "MIETE", 100_001),
      b({ wohnungId: "wA" }, "AUSGABE", "INSTANDHALTUNG", 33_333),
      b({ wohnungId: "wB" }, "EINNAHME", "MIETE", 77_777),
      b({ wohnungId: "wB" }, "AUSGABE", "VERSICHERUNG", 1),
      b({ wohnobjektId: "o1" }, "AUSGABE", "VERWALTUNG", 10_001),
    ],
    grundsteuern: [
      { wohnungId: "wA", betragCent: 12_345 },
      { wohnungId: "wB", betragCent: 9_999 },
    ],
    wohnungen: [
      { id: "wA", bezeichnung: "WE 1", wohnobjektName: "Haus", wohnobjektId: "o1", selbstnutzungen: [{ beginn: new Date("2025-01-01T00:00:00Z"), ende: new Date("2025-06-30T00:00:00Z") }] },
      { id: "wB", bezeichnung: "WE 2", wohnobjektName: "Haus", wohnobjektId: "o1" },
    ],
    objekte: [{ id: "o1", name: "Haus" }],
  });
}

function summiere(liste: Summen[]): Omit<Summen, "einnahmen" | "ausgaben" | "zusatz" | "gliederung"> {
  return {
    grundsteuerCent: liste.reduce((s, x) => s + x.grundsteuerCent, 0),
    einnahmenCent: liste.reduce((s, x) => s + x.einnahmenCent, 0),
    ausgabenCent: liste.reduce((s, x) => s + x.ausgabenCent, 0),
    ueberschussCent: liste.reduce((s, x) => s + x.ueberschussCent, 0),
  };
}

function pruefeSumme(anteile: ReportAnteile, ids: string[]) {
  const gesamt = gesamtReport();
  const teile = ids.map((id) => steuerReportFuerEigentuemer(gesamt, { id, name: id }, anteile));
  const g = gesamt.gesamt;
  expect(summiere(teile.map((t) => t.gesamt))).toEqual({
    grundsteuerCent: g.grundsteuerCent,
    einnahmenCent: g.einnahmenCent,
    ausgabenCent: g.ausgabenCent,
    ueberschussCent: g.ueberschussCent,
  });
  // auch je Kategorie und je Buchung centgenau
  for (const k of gesamt.gesamt.ausgaben) {
    expect(teile.reduce((s, t) => s + (t.gesamt.ausgaben.find((x) => x.kategorie === k.kategorie)?.cent ?? 0), 0)).toBe(k.cent);
  }
  for (const z of gesamt.buchungen) {
    expect(teile.reduce((s, t) => s + (t.buchungen.find((x) => x.id === z.id)?.betragCent ?? 0), 0)).toBe(z.betragCent);
  }
  return teile;
}

describe("Steuer-Report je Eigentümer", () => {
  it("zwei Eigentümer 50/50: Summe der Reports = Gesamtreport, Anteil je Zeile", () => {
    const halb = [a("x", 5000), a("y", 5000)];
    const teile = pruefeSumme({ einheit: new Map([["wA", halb], ["wB", halb]]), objekt: new Map([["o1", halb]]) }, ["x", "y"]);
    expect(teile[0].buchungen.every((z) => z.anteilBasispunkte === 5000)).toBe(true);
    expect(teile[0].eigentuemer).toEqual({ id: "x", name: "x" });
    expect(teile[0].ohneEigentuemer).toEqual([]);
  });

  it("drei Eigentümer 33,33/33,33/33,34 centgenau, auch mit Selbstnutzung und Grundsteuer", () => {
    const drittel = [a("x", 3333), a("y", 3333), a("z", 3334)];
    pruefeSumme({ einheit: new Map([["wA", drittel], ["wB", drittel]]), objekt: new Map([["o1", drittel]]) }, ["x", "y", "z"]);
  });

  it("unterschiedliche Eigentümer je Einheit: jeder sieht nur seine Orte", () => {
    const anteile: ReportAnteile = {
      einheit: new Map([["wA", [a("vater", 10000)]], ["wB", [a("ich", 5000), a("frau", 5000)]]]),
      objekt: new Map([["o1", [a("vater", 10000)]]]),
    };
    const [vater, ich] = pruefeSumme(anteile, ["vater", "ich", "frau"]);
    expect(vater.wohnungen.map((w) => w.id)).toEqual(["wA"]);
    expect(vater.objekte.map((o) => o.id)).toEqual(["o1"]);
    expect(vater.selbstgenutzt.map((s) => s.id)).toEqual(["wA"]);
    expect(ich.wohnungen.map((w) => w.id)).toEqual(["wB"]);
    expect(ich.objekte).toEqual([]);
    expect(ich.selbstgenutzt).toEqual([]);
  });

  it("Orte ohne Eigentümer zählen bei niemandem und werden genannt", () => {
    const r = steuerReportFuerEigentuemer(gesamtReport(), { id: "x", name: "X" }, { einheit: new Map([["wA", [a("x", 10000)]]]), objekt: new Map() });
    expect(r.ohneEigentuemer).toEqual(["Haus · WE 2", "Haus (am Objekt)"]);
    expect(r.wohnungen.map((w) => w.id)).toEqual(["wA"]);
  });
});
