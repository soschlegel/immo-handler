// Jahresmappe je Eigentümer (Paket „eigentuemer“): Summen zweier Eigentümer = Gesamtmappe (beide Sichten),
// Orte ohne Anteil fehlen, Beträge der Einträge bleiben voll.

import { describe, expect, it } from "vitest";
import type { Anteil } from "../eigentum";
import { baueEigentuemerMappe, type MappenAnteile } from "./eigentum";
import { SICHTEN } from "./jahr";
import { baueJahresmappe } from "./mappe";
import { abrechnung, beleg, buchung, daten, dokument, ORT_OBJEKT, ORT_WE1, tag } from "./test-daten";
import type { MappenOrt, MappenSummen } from "./typen";

const ORT_WE2: MappenOrt = { titel: "Lindenhof · WE 2", wohnobjektId: "o1", wohnungId: "w2" };
const ORT_FREMD: MappenOrt = { titel: "Fremdhaus (am Objekt)", wohnobjektId: "o2", wohnungId: null };
const a = (eigentuemerId: string, basispunkte: number): Anteil => ({ eigentuemerId, basispunkte });

const rechnung = dokument("r1", { datum: tag("2025-04-02"), buchungen: [{ id: "b2", datum: tag("2025-04-10") }] });
const roh = daten({
  buchungen: [
    buchung("b1", { art: "EINNAHME", kategorie: "MIETE", betragCent: 100_001 }),
    buchung("b2", { betragCent: 33_333, beleg: beleg(rechnung) }),
    buchung("b3", { betragCent: 777, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteilCent: 333, steuerrelevant: false, ort: ORT_WE2 }),
    buchung("b4", { betragCent: 10_001, ort: ORT_OBJEKT, amObjekt: true }),
    buchung("b5", { betragCent: 5_000, ort: ORT_FREMD, amObjekt: true }),
  ],
  abrechnungen: [abrechnung("a1", { posten35a: { anzahl: 1, betragCent: 12_345, lohnanteilCent: 4_321 }, zahlungen: [{ id: "bz", datum: tag("2025-06-01") }] })],
  dokumente: [rechnung, dokument("d-fremd", { ort: ORT_FREMD, datum: tag("2025-02-01") })],
});
const halb = [a("x", 5000), a("y", 5000)];
const anteile: MappenAnteile = { einheit: new Map([["w1", halb], ["w2", halb]]), objekt: new Map([["o1", halb], ["o2", [a("z", 10000)]]]) };

const BETRAEGE = [
  "einnahmenCent",
  "ausgabenCent",
  "steuerrelevantEinnahmenCent",
  "steuerrelevantAusgabenCent",
  "p35aBetragCent",
  "p35aLohnanteilCent",
  "p35aAbrechnungBetragCent",
  "p35aAbrechnungLohnanteilCent",
] as const satisfies readonly (keyof MappenSummen)[];

describe("Jahresmappe je Eigentümer", () => {
  for (const sicht of SICHTEN) {
    it(`${sicht}: Summen aller Eigentümer = Gesamtmappe, centgenau`, () => {
      const wahl = { sicht, steuer: "alle" as const, art: null };
      const gesamt = baueJahresmappe(roh, wahl);
      const teile = ["x", "y", "z"].map((id) => baueEigentuemerMappe(roh, wahl, { id, name: id.toUpperCase() }, anteile));
      for (const k of BETRAEGE) expect(teile.reduce((s, t) => s + t.summen[k], 0), k).toBe(gesamt.summen[k]);
      expect(teile[0].eigentuemer).toEqual({ id: "x", name: "X" });
    });
  }

  it("Orte ohne Anteil fehlen, Beträge bleiben voll, Anteil je Eintrag", () => {
    const m = baueEigentuemerMappe(roh, { sicht: "steuerlich", steuer: "alle", art: null }, { id: "x", name: "X" }, anteile);
    const eintraege = m.gruppen.flatMap((g) => g.eintraege);
    expect(eintraege.some((e) => e.ort.wohnobjektId === "o2")).toBe(false);
    expect(m.dateien.map((d) => d.id)).not.toContain("d-fremd");
    const b1 = eintraege.find((e) => e.id === "b1");
    expect(b1).toMatchObject({ betragCent: 100_001, anteilBasispunkte: 5000 });
    expect(m.summen.einnahmenCent).toBe(50_001);
    expect(m.ohneEigentuemer).toEqual([]);
    const ohne = baueEigentuemerMappe(roh, { sicht: "steuerlich", steuer: "alle", art: null }, { id: "x", name: "X" }, { ...anteile, objekt: new Map([["o1", halb]]) });
    expect(ohne.ohneEigentuemer).toEqual(["Fremdhaus (am Objekt)"]);
    expect(ORT_WE1.wohnungId).toBe("w1");
  });
});
