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

  describe("Selbstnutzung (Paket „Häuser“)", () => {
    const d = (t: string) => new Date(`${t}T00:00:00Z`);
    function mitSelbst(buchungen: ReportBuchung[], grundsteuern: ReportEingabe["grundsteuern"] = []): ReportEingabe {
      return {
        ...eingabe(buchungen, grundsteuern),
        wohnungen: [
          // wA: bis 30.06.2025 vermietet, ab 01.07.2025 selbst genutzt (184 Tage)
          { id: "wA", bezeichnung: "Haus", wohnobjektName: "Haus", wohnobjektId: "o1", selbstnutzungen: [{ beginn: d("2025-07-01"), ende: null }] },
          // wB: das ganze Jahr selbst genutzt
          { id: "wB", bezeichnung: "WE 2", wohnobjektName: "Haus", wohnobjektId: "o2", selbstnutzungen: [{ beginn: d("2020-01-01"), ende: null }] },
        ],
        objekte: [
          { id: "o1", name: "Haus" },
          { id: "o2", name: "Wohnhaus" },
        ],
      };
    }

    it("Wechsel mitten im Jahr: Ausgaben und Grundsteuer taggenau anteilig (181/365), Einnahmen voll", () => {
      const r = berechneSteuerReport(
        mitSelbst(
          [
            b(A, "EINNAHME", "MIETE", 100000, "2025-03-01"),
            b(A, "AUSGABE", "VERSICHERUNG", 36500, "2025-01-15"),
            b(A, "AUSGABE", "INSTANDHALTUNG", 10000, "2025-09-01"),
          ],
          [{ wohnungId: "wA", betragCent: 73000 }],
        ),
      );
      expect(r.wohnungen).toHaveLength(1);
      const w = r.wohnungen[0];
      // 1.1.–30.6.2025 = 181 Tage ohne Selbstnutzung, 184 selbst genutzt
      expect(w.selbstnutzung).toEqual({ tage: 181, selbstTage: 184, jahrestage: 365 });
      expect(w.einnahmenCent).toBe(100000);
      // 36500 × 181/365 = 18100; 10000 × 181/365 = 4958,9 → 4959; Grundsteuer 73000 × 181/365 = 36200
      expect(w.ausgaben).toEqual([
        { kategorie: "INSTANDHALTUNG", cent: 4959 },
        { kategorie: "VERSICHERUNG", cent: 18100 },
      ]);
      expect(w.grundsteuer).toEqual({ betragCent: 73000, gezaehlt: true, anteiligCent: 36200 });
      expect(w.ausgabenCent).toBe(18100 + 4959 + 36200);
      expect(r.buchungen.find((x) => x.kategorie === "VERSICHERUNG")).toMatchObject({ betragCent: 18100, betragVollCent: 36500 });
      expect(r.gesamt.ausgabenCent).toBe(w.ausgabenCent);
    });

    it("das ganze Jahr selbst genutzt: Einheit fehlt, Buchungen am Objekt entfallen, Grundsteuer zählt nicht", () => {
      const r = berechneSteuerReport(
        mitSelbst(
          [b(B, "AUSGABE", "VERSICHERUNG", 50000, "2025-02-01"), b({ wohnobjektId: "o2" }, "AUSGABE", "SONSTIGE", 2000, "2025-02-01")],
          [{ wohnungId: "wB", betragCent: 40000 }],
        ),
      );
      expect(r.wohnungen).toEqual([]);
      expect(r.objekte).toEqual([]);
      expect(r.buchungen).toEqual([]);
      expect(r.gesamt.ausgabenCent).toBe(0);
    });

    it("Buchungen am Objekt mit teilweise selbst genutzten Einheiten zählen voll und tragen einen Hinweis", () => {
      const r = berechneSteuerReport(mitSelbst([b(O, "AUSGABE", "VERWALTUNG", 12000, "2025-05-01")]));
      expect(r.objekte).toEqual([expect.objectContaining({ id: "o1", ausgabenCent: 12000, mitSelbstnutzung: true })]);
    });

    it("listet für selbst genutzte Einheiten die nach § 35a gekennzeichneten Posten mit Summen", () => {
      const r = berechneSteuerReport({
        ...mitSelbst([]),
        steuerPosten: [
          { id: "p1", wohnungId: "wB", abrechnungId: "a1", bezeichnung: "Gartenpflege", betragCent: 12000, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteilCent: 9000 },
          { id: "p2", wohnungId: "wB", abrechnungId: "a1", bezeichnung: "Treppenhausreinigung", betragCent: 8000, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteilCent: null },
          { id: "p3", wohnungId: "wB", abrechnungId: "a1", bezeichnung: "Dachreparatur", betragCent: 30000, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteilCent: 18000 },
        ],
      });
      expect(r.selbstgenutzt.map((s) => s.id)).toEqual(["wA", "wB"]);
      const wB = r.selbstgenutzt[1];
      expect(wB.anteil.selbstTage).toBe(365);
      expect(wB.summen).toEqual([
        { steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", betragCent: 20000, lohnanteilCent: 9000 },
        { steuerermaessigung: "HANDWERKERLEISTUNG", betragCent: 30000, lohnanteilCent: 18000 },
      ]);
      expect(r.selbstgenutzt[0].posten).toEqual([]);
    });
  });
});
