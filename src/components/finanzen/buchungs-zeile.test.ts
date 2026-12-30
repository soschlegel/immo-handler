import { describe, expect, it } from "vitest";
import { tabellenBuchung, type BuchungsZeile } from "./buchungs-zeile";

const buchung: BuchungsZeile = {
  id: "b1",
  version: 3,
  art: "EINNAHME",
  kategorie: "MIETE",
  betragCent: 85_000,
  datum: new Date("2026-12-03T00:00:00Z"),
  beschreibung: null,
  steuerrelevant: true,
  steuerermaessigung: null,
  lohnanteilCent: 0,
  verteilungJahre: null,
  wohnobjektId: null,
  wohnungId: "w1",
  mietverhaeltnisId: "m1",
  dokumentId: "d1",
  wohnobjekt: null,
  wohnung: { bezeichnung: "WE 1", wohnobjekt: { name: "Lindenhof" } },
  mietverhaeltnis: { mieter: [{ name: "Ada Muster" }, { name: "Bo Muster" }] },
  dokument: null,
};

describe("Angaben einer Buchung für die Tabelle im Browser", () => {
  it("nur benannte Felder, Leeres fehlt, ein Lohnanteil von 0 bleibt", () => {
    const mehr = { ...buchung, interneNotiz: "x", wohnung: { ...buchung.wohnung!, stockwerk: 2 } };
    expect(tabellenBuchung(mehr)).toEqual({
      ...Object.fromEntries(Object.entries(buchung).filter(([k]) => !["mietverhaeltnis", "steuerermaessigung", "verteilungJahre"].includes(k))),
      mitMietverhaeltnis: true,
      mieter: "Ada Muster, Bo Muster",
    });
    expect(Object.keys(tabellenBuchung(mehr))).not.toContain("steuerermaessigung");
  });

  it("die Spalte „Mieter“ gibt es auch bei einem Mietverhältnis ohne Mieter; Sperre und Hinweis kommen mit", () => {
    expect(tabellenBuchung({ ...buchung, mietverhaeltnis: { mieter: [] } })).toMatchObject({ mitMietverhaeltnis: true, mieter: "" });
    expect(tabellenBuchung({ ...buchung, mietverhaeltnis: null })).not.toHaveProperty("mitMietverhaeltnis");
    expect(tabellenBuchung(buchung, { meldung: "gebunden", href: null }, "Posten verliert Herkunft")).toMatchObject({ sperre: { meldung: "gebunden", href: null }, hinweis: "Posten verliert Herkunft" });
  });
});
