import { describe, expect, it } from "vitest";
import type { BuchungsArt, BuchungsKategorie } from "./finanzen";
import { berechneSteuerReport, grundsteuerZaehlt, type ReportBuchung, type ReportEingabe } from "./steuer-report";

let n = 0;
function b(
  ort: { wohnungId?: string; wohnobjektId?: string },
  art: BuchungsArt,
  kategorie: BuchungsKategorie,
  betragCent: number,
  datum = "2025-03-01",
  steuerrelevant = true,
): ReportBuchung {
  n += 1;
  return {
    id: `b${String(n).padStart(3, "0")}`,
    art,
    kategorie,
    betragCent,
    datum: new Date(`${datum}T00:00:00Z`),
    beschreibung: null,
    steuerrelevant,
    wohnungId: ort.wohnungId ?? null,
    wohnobjektId: ort.wohnobjektId ?? null,
    beleg: null,
  };
}

const A = { wohnungId: "wA" };
const B = { wohnungId: "wB" };
const O = { wohnobjektId: "o1" };

function eingabe(buchungen: ReportBuchung[], grundsteuern: ReportEingabe["grundsteuern"] = []): ReportEingabe {
  return {
    jahr: 2025,
    buchungen,
    grundsteuern,
    wohnungen: [
      { id: "wA", bezeichnung: "WE 1", wohnobjektName: "Haus" },
      { id: "wB", bezeichnung: "WE 2", wohnobjektName: "Haus" },
      { id: "wC", bezeichnung: "WE 3", wohnobjektName: "Haus" },
    ],
    objekte: [{ id: "o1", name: "Haus" }],
  };
}

describe("Steuer-Report", () => {
  it("summiert steuerrelevante Buchungen des Jahres je Wohnung und Kategorie; Überschuss = Einnahmen − Ausgaben", () => {
    const r = berechneSteuerReport(
      eingabe([
        b(A, "EINNAHME", "MIETE", 80000, "2025-01-03"),
        b(A, "EINNAHME", "MIETE", 80000, "2025-02-03"),
        b(A, "AUSGABE", "INSTANDHALTUNG", 12345),
        b(A, "EINNAHME", "NEBENKOSTEN_VORAUSZAHLUNG", 15000, "2025-01-03", false), // nicht steuerrelevant
        b(A, "AUSGABE", "TILGUNG", 50000, "2025-01-30", false),
        b(A, "EINNAHME", "MIETE", 99999, "2024-12-31"), // anderes Jahr
        b(B, "AUSGABE", "DARLEHENSZINSEN", 30000),
      ]),
    );
    expect(r.wohnungen.map((w) => w.id)).toEqual(["wA", "wB"]); // WE 3 ohne Daten fehlt
    const a = r.wohnungen[0];
    expect(a).toMatchObject({
      titel: "Haus · WE 1",
      einnahmen: [{ kategorie: "MIETE", cent: 160000 }],
      ausgaben: [{ kategorie: "INSTANDHALTUNG", cent: 12345 }],
      einnahmenCent: 160000,
      ausgabenCent: 12345,
      ueberschussCent: 147655,
      grundsteuer: null,
    });
    expect(r.wohnungen[1]).toMatchObject({ einnahmenCent: 0, ausgabenCent: 30000, ueberschussCent: -30000 });
    expect(r.gesamt).toMatchObject({ einnahmenCent: 160000, ausgabenCent: 42345, ueberschussCent: 117655 });
    expect(r.buchungen.map((x) => x.betragCent)).toEqual([80000, 80000, 12345, 30000]);
    expect(r.buchungen[0].bereichTitel).toBe("Haus · WE 1");
  });

  it("Buchungen am Wohnobjekt stehen getrennt und werden nicht auf Wohnungen verteilt, zählen aber zur Gesamtsumme", () => {
    const r = berechneSteuerReport(
      eingabe([b(A, "EINNAHME", "MIETE", 100000), b(O, "AUSGABE", "VERSICHERUNG", 24000), b(O, "AUSGABE", "FAHRTKOSTEN", 3000)]),
    );
    expect(r.wohnungen).toHaveLength(1);
    expect(r.wohnungen[0]).toMatchObject({ ausgabenCent: 0, ueberschussCent: 100000 });
    expect(r.objekte).toEqual([
      expect.objectContaining({
        art: "wohnobjekt",
        id: "o1",
        titel: "Haus (am Objekt)",
        ausgaben: [
          { kategorie: "VERSICHERUNG", cent: 24000 },
          { kategorie: "FAHRTKOSTEN", cent: 3000 },
        ],
        ausgabenCent: 27000,
      }),
    ]);
    expect(r.gesamt).toMatchObject({ einnahmenCent: 100000, ausgabenCent: 27000, ueberschussCent: 73000 });
    expect(r.buchungen.find((x) => x.wohnobjektId)?.bereichTitel).toBe("Haus (am Objekt)");
  });

  it("erfasste Grundsteuer zählt, wenn es keine Grundsteuer-Buchung der Wohnung gibt", () => {
    const r = berechneSteuerReport(eingabe([b(A, "EINNAHME", "MIETE", 100000)], [{ wohnungId: "wA", betragCent: 32000 }, { wohnungId: "wC", betragCent: 10000 }]));
    expect(r.wohnungen.map((w) => w.id)).toEqual(["wA", "wC"]); // WE 3 nur mit Grundsteuer erscheint
    expect(r.wohnungen[0]).toMatchObject({
      grundsteuer: { betragCent: 32000, gezaehlt: true },
      grundsteuerCent: 32000,
      ausgaben: [],
      ausgabenCent: 32000,
      ueberschussCent: 68000,
    });
    expect(r.gesamt).toMatchObject({ grundsteuerCent: 42000, ausgabenCent: 42000, ueberschussCent: 58000 });
  });

  it("Grundsteuer nie doppelt: Buchung der Kategorie GRUNDSTEUER verdrängt die erfasste Grundsteuer", () => {
    const r = berechneSteuerReport(
      eingabe(
        [b(A, "AUSGABE", "GRUNDSTEUER", 16000, "2025-02-15"), b(A, "AUSGABE", "GRUNDSTEUER", 16000, "2025-08-15")],
        [{ wohnungId: "wA", betragCent: 32000 }],
      ),
    );
    expect(r.wohnungen[0]).toMatchObject({
      grundsteuer: { betragCent: 32000, gezaehlt: false },
      grundsteuerCent: 0,
      ausgaben: [{ kategorie: "GRUNDSTEUER", cent: 32000 }],
      ausgabenCent: 32000,
    });
    expect(r.gesamt.ausgabenCent).toBe(32000);
  });

  it("auch eine nicht steuerrelevante Grundsteuer-Buchung verdrängt die erfasste Grundsteuer; Buchungen anderer Jahre und am Objekt nicht", () => {
    const nichtRelevant = [b(A, "AUSGABE", "GRUNDSTEUER", 32000, "2025-05-01", false)];
    expect(grundsteuerZaehlt("wA", 2025, nichtRelevant)).toBe(false);
    const r = berechneSteuerReport(eingabe(nichtRelevant, [{ wohnungId: "wA", betragCent: 32000 }]));
    expect(r.wohnungen[0]).toMatchObject({ grundsteuer: { gezaehlt: false }, ausgabenCent: 0 });

    expect(grundsteuerZaehlt("wA", 2025, [b(A, "AUSGABE", "GRUNDSTEUER", 1, "2024-05-01")])).toBe(true);
    expect(grundsteuerZaehlt("wA", 2025, [b(O, "AUSGABE", "GRUNDSTEUER", 1)])).toBe(true);
    expect(grundsteuerZaehlt("wA", 2025, [b(B, "AUSGABE", "GRUNDSTEUER", 1)])).toBe(true);
  });

  it("leeres Jahr: keine Bereiche, Summen 0", () => {
    const r = berechneSteuerReport(eingabe([b(A, "EINNAHME", "MIETE", 1, "2024-01-01")]));
    expect(r).toMatchObject({ wohnungen: [], objekte: [], buchungen: [], gesamt: { einnahmenCent: 0, ausgabenCent: 0, ueberschussCent: 0 } });
  });
});
