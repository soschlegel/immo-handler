// Steuer-Report mit den Regeln des Pakets „steuer“ (Rücklage, AfA, Verteilung, „Bitte prüfen“, je Eigentümer).
import { describe, expect, it } from "vitest";
import { berechneSteuerReport, type ReportBuchung, type ReportEingabe } from "@/lib/steuer-report";
import { steuerReportFuerEigentuemer } from "@/lib/steuer-report-eigentum";
import { gliedere, nachDatum } from "./gliederung";
import { pruefPunkte, unter66Prozent } from "./pruefen";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
function b(x: Partial<ReportBuchung> & Pick<ReportBuchung, "art" | "kategorie" | "betragCent">): ReportBuchung {
  n += 1;
  return { id: `b${String(n).padStart(3, "0")}`, datum: tag("2026-03-01"), beschreibung: null, steuerrelevant: true, wohnungId: "w1", wohnobjektId: null, beleg: null, ...x };
}

function eingabe(x: Partial<ReportEingabe>): ReportEingabe {
  return {
    jahr: 2026,
    buchungen: [],
    grundsteuern: [],
    wohnungen: [
      { id: "w1", bezeichnung: "WE 1", wohnobjektName: "Haus", wohnobjektId: "o1", vermietetImJahr: true },
      { id: "w2", bezeichnung: "WE 2", wohnobjektName: "Haus", wohnobjektId: "o1", vermietetImJahr: true },
    ],
    objekte: [{ id: "o1", name: "Haus" }],
    ...x,
  };
}

const reihe = { id: "r1", bezeichnung: "Kauf", bemessungCent: 20_000_000, satzBp: 200, beginn: tag("2025-01-01"), ende: null, wohnungId: "w1", wohnobjektId: null };

describe("Gliederung: Reihenfolge der Anzeige", () => {
  it("nach Datum, am selben Tag nach Betrag, gerechnete Zeilen am Ende; die Summe bleibt", () => {
    const e = (id: string, datum: string, betragCent: number) => ({ id, datum: tag(datum), betragCent, art: "AUSGABE" as const, kategorie: "GRUNDSTEUER" as const, beschreibung: null, beleg: null });
    const rubrik = gliedere([e("c", "2026-03-01", 500), e("a", "2026-01-15", 900), e("b", "2026-03-01", 200)], 700, []).rubriken.find((r) => r.rubrik === "LAUFENDE_KOSTEN")!;
    expect(nachDatum(rubrik.posten).map((p) => p.schluessel)).toEqual(["buchung:a", "buchung:b", "buchung:c", "grundsteuer"]);
    expect(rubrik.cent).toBe(2300);
  });
});

describe("Steuer-Report: Rücklage, AfA, Verteilung", () => {
  it("Hausgeld ohne Rücklage, AfA und Rücklagen-Entnahme zählen in den Ausgaben und der Gliederung", () => {
    const hausgeld = Array.from({ length: 12 }, (_, m) => b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 31_000, datum: new Date(Date.UTC(2026, m, 1)) }));
    const r = berechneSteuerReport(
      eingabe({
        buchungen: [b({ art: "EINNAHME", kategorie: "MIETE", betragCent: 960_000 }), ...hausgeld],
        abschreibungen: [reihe],
        hausgeld: [{ wohnungId: "w1", abrechnungId: "a1", zufuehrungCent: 78_000, entnahmeCent: 115_000, planId: null, planCent: null }],
      }),
    );
    const w = r.wohnungen[0];
    expect(w.zusatz.map((z) => [z.art, z.cent])).toEqual([
      ["afa", 400_000],
      ["ruecklageZufuehrung", -78_000],
      ["ruecklageEntnahme", 115_000],
    ]);
    expect(w.ausgabenCent).toBe(372_000 + 400_000 - 78_000 + 115_000);
    const g = Object.fromEntries(w.gliederung.rubriken.map((x) => [x.rubrik, x.cent]));
    expect(g).toMatchObject({ LAUFENDE_KOSTEN: 294_000, AFA: 400_000, ERHALTUNG: 115_000 });
    expect(w.gliederung.ueberschussCent).toBe(w.ueberschussCent);
    expect(r.gesamt.gliederung.ueberschussCent).toBe(r.gesamt.ueberschussCent);
    expect(r.pruefen.filter((p) => p.wohnungId === "w1")).toEqual([]);
    // WE 2 ist vermietet, hat aber keine Abschreibung
    expect(r.pruefen.map((p) => [p.art, p.wohnungId])).toEqual([["afaFehlt", "w2"]]);
  });

  it("ohne Abrechnung und Wirtschaftsplan: Hausgeld voll, Hinweis „Rücklagenanteil unbekannt“; mit Plan vorläufig", () => {
    const hg = b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 372_000 });
    const ohne = berechneSteuerReport(eingabe({ buchungen: [hg], abschreibungen: [reihe, { ...reihe, id: "r2", wohnungId: "w2" }] }));
    expect(ohne.wohnungen[0].ausgabenCent).toBe(372_000 + 400_000);
    expect(ohne.pruefen).toEqual([expect.objectContaining({ art: "ruecklageUnbekannt", wohnungId: "w1", jahr: 2026, fundstelle: "BFH, Urteil vom 14.01.2025, IX R 19/24" })]);
    const plan = berechneSteuerReport(
      eingabe({ buchungen: [hg], abschreibungen: [reihe, { ...reihe, id: "r2", wohnungId: "w2" }], hausgeld: [{ wohnungId: "w1", abrechnungId: null, zufuehrungCent: null, entnahmeCent: null, planId: "p", planCent: 70_000 }] }),
    );
    expect(plan.wohnungen[0].zusatz).toEqual([expect.objectContaining({ art: "afa" }), expect.objectContaining({ art: "ruecklageZufuehrung", cent: -70_000, vorlaeufig: true })]);
    expect(plan.pruefen.map((p) => p.art)).toEqual(["ruecklageVorlaeufig"]);
  });

  it("Selbstnutzung: AfA und Rücklage anteilig wie die übrigen Kosten", () => {
    const r = berechneSteuerReport(
      eingabe({
        wohnungen: [{ id: "w1", bezeichnung: "WE 1", wohnobjektName: "Haus", wohnobjektId: "o1", selbstnutzungen: [{ beginn: tag("2026-01-01"), ende: tag("2026-03-14") }] }],
        buchungen: [b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 365_000 })],
        abschreibungen: [reihe],
        hausgeld: [{ wohnungId: "w1", abrechnungId: "a1", zufuehrungCent: 73_000, entnahmeCent: null, planId: null, planCent: null }],
      }),
    );
    // 73 Tage selbst genutzt → 292/365
    expect(r.wohnungen[0].zusatz.map((z) => [z.art, z.vollCent, z.cent])).toEqual([
      ["afa", 400_000, 320_000],
      ["ruecklageZufuehrung", -73_000, -58_400],
    ]);
    expect(r.wohnungen[0].zusatz[0].soGerechnet).toContain("anteilig 292/365 Tage ohne Selbstnutzung");
  });

  it("verteilte Instandhaltung: Teil 1 im Jahr der Zahlung, Teil 2 als Zeile im Folgejahr, Hinweis bei Selbstnutzung", () => {
    const inst = b({ art: "AUSGABE", kategorie: "INSTANDHALTUNG", betragCent: 900_000, datum: tag("2025-06-01"), verteilungJahre: 3, version: 4, beleg: { id: "d", titel: "Rechnung Dach" } });
    const r25 = berechneSteuerReport(eingabe({ jahr: 2025, buchungen: [inst], abschreibungen: [reihe, { ...reihe, id: "r2", wohnungId: "w2" }] }));
    expect(r25.buchungen[0]).toMatchObject({ betragCent: 300_000, betragVollCent: 900_000, verteilung: { nummer: 1, jahre: 3 } });
    expect(r25.buchungen[0].soGerechnet).toContain("Teil 1 von 3");

    const selbst = [{ beginn: tag("2026-07-01"), ende: null }];
    const r26 = berechneSteuerReport(
      eingabe({
        wohnungen: [{ id: "w1", bezeichnung: "WE 1", wohnobjektName: "Haus", wohnobjektId: "o1", selbstnutzungen: selbst }],
        fruehereInstandhaltung: [inst],
        abschreibungen: [reihe],
      }),
    );
    const teil = r26.wohnungen[0].zusatz.find((z) => z.art === "verteilt")!;
    expect(teil).toMatchObject({ vollCent: 300_000, cent: anteil(300_000, 181, 365), beleg: { id: "d" }, verweis: { art: "buchung", id: inst.id } });
    expect(r26.pruefen.find((p) => p.art === "verteilungsrest")).toMatchObject({ rest: { buchungId: inst.id, version: 4, offenCent: 300_000 }, fundstelle: "§ 82b EStDV" });

    const mitRest = berechneSteuerReport(eingabe({ fruehereInstandhaltung: [{ ...inst, restAnsetzenJahr: 2026 }], abschreibungen: [reihe, { ...reihe, id: "r2", wohnungId: "w2" }] }));
    expect(mitRest.wohnungen[0].zusatz.find((z) => z.art === "verteilt")).toMatchObject({ cent: 600_000 });
    expect(mitRest.pruefen).toEqual([]);
  });

  it("je Eigentümer: zusätzliche Zeilen nach Anteilen, Summe der Teile = Ganzes", () => {
    const r = berechneSteuerReport(
      eingabe({
        buchungen: [b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 100_001 })],
        abschreibungen: [{ ...reihe, bemessungCent: 20_000_033 }],
        hausgeld: [{ wohnungId: "w1", abrechnungId: "a1", zufuehrungCent: 33_333, entnahmeCent: 10_001, planId: null, planCent: null }],
      }),
    );
    const anteile = {
      einheit: new Map([["w1", [{ eigentuemerId: "x", basispunkte: 3_333 }, { eigentuemerId: "y", basispunkte: 6_667 }]]]),
      objekt: new Map(),
    };
    const teile = ["x", "y"].map((id) => steuerReportFuerEigentuemer(r, { id, name: id }, anteile));
    expect(teile[0].gesamt.ausgabenCent + teile[1].gesamt.ausgabenCent).toBe(r.gesamt.ausgabenCent);
    expect(teile[0].gesamt.gliederung.werbungskostenCent + teile[1].gesamt.gliederung.werbungskostenCent).toBe(r.gesamt.gliederung.werbungskostenCent);
    expect(teile[0].wohnungen[0].zusatz.every((z) => z.anteilBasispunkte === 3_333)).toBe(true);
  });
});

function anteil(betrag: number, tage: number, jahrestage: number) {
  return Math.floor((2 * betrag * tage + jahrestage) / (2 * jahrestage));
}

describe("Bitte prüfen", () => {
  const basis = { jahr: 2026, objekte: [{ id: "o1", name: "Haus (am Objekt)" }], ruecklage: new Map(), verteilt: [], tilgung: [] };
  const wohnung = { id: "w1", titel: "Haus · WE 1", wohnobjektId: "o1", vermietetImJahr: true, selbstnutzungen: [], mietvergleich: null };

  it("15-Prozent-Grenze in den ersten drei Jahren (netto, Annahme 19 %)", () => {
    const r = { ...reihe, beginn: tag("2025-02-01") };
    const ueber = pruefPunkte({ ...basis, wohnungen: [wohnung], abschreibungen: [r], instandhaltung: [{ wohnungId: "w1", wohnobjektId: null, betragCent: 3_600_000, datum: tag("2026-05-01") }] });
    expect(ueber.map((p) => p.art)).toEqual(["anschaffungsnah"]);
    // 3.570.000 brutto → 3.000.000 netto = genau 15 % → nicht darüber
    const genau = pruefPunkte({ ...basis, wohnungen: [wohnung], abschreibungen: [r], instandhaltung: [{ wohnungId: "w1", wohnobjektId: null, betragCent: 3_570_000, datum: tag("2026-05-01") }] });
    expect(genau).toEqual([]);
    // nach drei Jahren zählt es nicht mehr
    const spaet = pruefPunkte({ ...basis, jahr: 2028, wohnungen: [wohnung], abschreibungen: [r], instandhaltung: [{ wohnungId: "w1", wohnobjektId: null, betragCent: 9_000_000, datum: tag("2028-03-01") }] });
    expect(spaet).toEqual([]);
  });

  it("Miete unter 66 % der Vergleichsmiete", () => {
    expect(unter66Prozent({ kaltmieteMonatCent: 60_000, vergleichMonatCent: 100_000, basis: "mittelwert" })).toBe(true);
    expect(unter66Prozent({ kaltmieteMonatCent: 66_000, vergleichMonatCent: 100_000, basis: "mittelwert" })).toBe(false);
    const p = pruefPunkte({ ...basis, wohnungen: [{ ...wohnung, mietvergleich: { kaltmieteMonatCent: 60_000, vergleichMonatCent: 100_000, basis: "mittelwert" } }], abschreibungen: [reihe], instandhaltung: [] });
    expect(p).toEqual([expect.objectContaining({ art: "verbilligt", fundstelle: "§ 21 Abs. 2 EStG" })]);
    expect(p[0].text).toContain("60\u00a0%");
  });
});
