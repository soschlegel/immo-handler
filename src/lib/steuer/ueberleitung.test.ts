// Überleitung Jahresmappe → Steuer-Report: geht für jede Mischung centgenau auf, auch je Eigentümer und je Objekt.
import { describe, expect, it } from "vitest";
import { centFuer } from "@/lib/eigentum";
import { berechneSteuerReport, type ReportBuchung, type ReportEingabe, type SteuerReport } from "@/lib/steuer-report";
import { steuerReportFuerEigentuemer } from "@/lib/steuer-report-eigentum";
import { steuerReportFuerObjekt } from "./report-objekt";
import { ueberleitung, ueberleitungSatz, type MappenSumme } from "./ueberleitung";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
const b = (x: Partial<ReportBuchung> & Pick<ReportBuchung, "art" | "kategorie" | "betragCent">): ReportBuchung => {
  n += 1;
  return { id: `b${n}`, datum: tag("2026-03-01"), beschreibung: null, steuerrelevant: true, wohnungId: "w1", wohnobjektId: null, beleg: null, ...x };
};

/** Summen wie die Jahresmappe: jede Buchung voll (bzw. mit dem Anteil `teil`). */
function mappe(buchungen: ReportBuchung[], teil: (x: ReportBuchung) => number = (x) => x.betragCent): MappenSumme {
  const s = (art: string, relevant: boolean) => buchungen.filter((x) => x.art === art && (!relevant || x.steuerrelevant)).reduce((y, x) => y + teil(x), 0);
  return { einnahmenCent: s("EINNAHME", false), ausgabenCent: s("AUSGABE", false), steuerrelevantEinnahmenCent: s("EINNAHME", true), steuerrelevantAusgabenCent: s("AUSGABE", true) };
}

const buchungen: ReportBuchung[] = [
  b({ art: "EINNAHME", kategorie: "MIETE", betragCent: 960_000 }),
  b({ art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 156_000 }),
  b({ art: "AUSGABE", kategorie: "NEBENKOSTEN_ABRECHNUNG", betragCent: 12_001 }), // Erstattung an den Mieter
  b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 372_000 }),
  b({ art: "EINNAHME", kategorie: "HAUSGELD", betragCent: 8_003 }), // Guthaben
  b({ art: "AUSGABE", kategorie: "TILGUNG", betragCent: 500_000, steuerrelevant: false }),
  b({ art: "AUSGABE", kategorie: "INSTANDHALTUNG", betragCent: 100_001, verteilungJahre: 3 }),
  b({ art: "AUSGABE", kategorie: "VERSICHERUNG", betragCent: 33_333, wohnungId: "w2" }), // teils selbst genutzt
  b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 90_000, wohnungId: "w3" }), // ganz selbst genutzt → fehlt im Report
  b({ art: "AUSGABE", kategorie: "VERSICHERUNG", betragCent: 44_449, wohnungId: null, wohnobjektId: "o1" }),
];
const eingabe: ReportEingabe = {
  jahr: 2026,
  buchungen,
  grundsteuern: [{ wohnungId: "w1", betragCent: 31_240 }],
  wohnungen: [
    { id: "w1", bezeichnung: "WE 1", wohnobjektName: "Haus", wohnobjektId: "o1" },
    { id: "w2", bezeichnung: "WE 2", wohnobjektName: "Haus", wohnobjektId: "o1", selbstnutzungen: [{ beginn: tag("2026-01-01"), ende: tag("2026-03-14") }] },
    { id: "w3", bezeichnung: "Haus", wohnobjektName: "See", wohnobjektId: "o2", selbstnutzungen: [{ beginn: tag("2020-01-01"), ende: null }] },
  ],
  objekte: [{ id: "o1", name: "Haus" }, { id: "o2", name: "See" }],
  abschreibungen: [
    { id: "g", bezeichnung: "Kauf", bemessungCent: 20_000_000, satzBp: 200, beginn: tag("2025-01-01"), ende: null, wohnungId: "w1", wohnobjektId: null },
    { id: "k", art: "BEWEGLICH", bezeichnung: "Einbauküche", bemessungCent: 200_000, satzBp: 1000, nutzungsdauerJahre: 10, beginn: tag("2023-10-01"), ende: null, wohnungId: "w2", wohnobjektId: null },
  ],
  hausgeld: [{ wohnungId: "w1", abrechnungId: "a", zufuehrungCent: 78_000, entnahmeCent: 11_500, planId: null, planCent: null }],
  fruehereInstandhaltung: [b({ art: "AUSGABE", kategorie: "INSTANDHALTUNG", betragCent: 780_000, datum: tag("2025-05-01"), verteilungJahre: 3 })],
};
const report = berechneSteuerReport(eingabe);

function pruefe(m: MappenSumme, r: SteuerReport) {
  const z = ueberleitung(m, r);
  expect(z.find((x) => x.schluessel === "unerklaert")).toBeUndefined();
  const letzte = z[z.length - 1];
  expect(letzte).toMatchObject({ schluessel: "report", einnahmenCent: r.gesamt.gliederung.einnahmenCent, ausgabenCent: r.gesamt.gliederung.werbungskostenCent });
  // Anfang plus alle Schritte = Ende
  const schritte = z.filter((x) => x.art === "schritt");
  expect(m.einnahmenCent + schritte.reduce((s, x) => s + x.einnahmenCent, 0)).toBe(letzte.einnahmenCent);
  expect(m.ausgabenCent + schritte.reduce((s, x) => s + x.ausgabenCent, 0)).toBe(letzte.ausgabenCent);
  return z;
}

describe("Überleitung", () => {
  it("Beispiel aus dem Dateikopf: 4.210,00 €, davon Selbstnutzung 310,00 € → 3.900,00 €", () => {
    const eine = [b({ art: "AUSGABE", kategorie: "VERSICHERUNG", betragCent: 390_000 }), b({ art: "AUSGABE", kategorie: "VERSICHERUNG", betragCent: 31_000, wohnungId: "w3" })];
    const z = pruefe(mappe(eine), berechneSteuerReport({ ...eingabe, buchungen: eine, grundsteuern: [], abschreibungen: [], hausgeld: [], fruehereInstandhaltung: [] }));
    expect(ueberleitungSatz(z).replace(/\u00a0/g, " ")).toBe(
      "Ausgaben laut Jahresmappe 4.210,00 €, davon steuerlich nicht angesetzt 310,00 € (Selbstnutzung 310,00 €): ergibt Werbungskosten laut Steuer-Report 3.900,00 €.",
    );
  });

  it("alle Schritte zusammen, jeder mit seinem Betrag", () => {
    const z = pruefe(mappe(buchungen), report);
    const je = Object.fromEntries(z.map((x) => [x.schluessel, [x.einnahmenCent, x.ausgabenCent]]));
    expect(je).toMatchObject({
      nichtSteuerrelevant: [0, -500_000],
      verteilung: [0, -66_668],
      umgliederung: [-20_004, -20_004],
      grundsteuer: [0, 31_240],
      verteilt: [0, 260_000],
      ruecklageZufuehrung: [0, -78_000],
      ruecklageEntnahme: [0, 11_500],
      afa: [0, 400_000],
      afaBeweglich: [0, 16_000], // 200 € × 292/365
    });
    expect(z.find((x) => x.schluessel === "selbstnutzung")!.einzeln.map((t) => t.replace(/\u00a0/g, " "))).toEqual(["Haus · WE 2: −66,67 €", "See · Haus: −900,00 €"]);
    // AfA beweglich in eigener Rubrik
    const g = Object.fromEntries(report.gesamt.gliederung.rubriken.map((r) => [r.rubrik, r.cent]));
    expect(g).toMatchObject({ AFA: 400_000, AFA_BEWEGLICH: 16_000 });
  });

  it("je Eigentümer geht sie centgenau auf (krumme Anteile)", () => {
    const anteile = [{ eigentuemerId: "x", basispunkte: 3_333 }, { eigentuemerId: "y", basispunkte: 6_667 }];
    const alle = { einheit: new Map(["w1", "w2", "w3"].map((w) => [w, anteile])), objekt: new Map([["o1", anteile], ["o2", anteile]]) };
    for (const id of ["x", "y"]) pruefe(mappe(buchungen, (q) => centFuer(q.betragCent, anteile, id)), steuerReportFuerEigentuemer(report, { id, name: id }, alle));
  });

  it("je Objekt; die Objekte ergeben zusammen den ganzen Report", () => {
    const wahl = [["o1", new Set(["w1", "w2"])], ["o2", new Set(["w3"])]] as const;
    const teile = wahl.map(([o, w]) => {
      const r = steuerReportFuerObjekt(report, o, w);
      pruefe(mappe(buchungen.filter((x) => (x.wohnungId ? w.has(x.wohnungId) : x.wohnobjektId === o))), r);
      return r;
    });
    expect(teile.reduce((s, r) => s + r.gesamt.ueberschussCent, 0)).toBe(report.gesamt.ueberschussCent);
    expect(teile[1].wohnungen).toEqual([]);
  });

  it("nicht erklärbare Unterschiede stehen als eigene Zeile", () => {
    const m = mappe(buchungen);
    const z = ueberleitung({ ...m, ausgabenCent: m.ausgabenCent + 5, steuerrelevantAusgabenCent: m.steuerrelevantAusgabenCent + 5 }, report);
    expect(z.find((x) => x.schluessel === "unerklaert")).toMatchObject({ einnahmenCent: 0, ausgabenCent: -5 });
  });
});
