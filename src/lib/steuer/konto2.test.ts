// Paket „konto2“: Steuer-Report nach teilweisem Einlesen – Grundsteuer-Buchungen zählen, Abweichung wird gemeldet;
// Rücklage laut Kontoauszug unvollständig, wenn nicht jede Hausgeld-Zahlung einen Anteil trägt.
import { describe, expect, it } from "vitest";
import { berechneSteuerReport, type ReportBuchung, type ReportEingabe } from "@/lib/steuer-report";
import { buendleHinweise } from "./hinweise";
import { ruecklageFuer } from "./ruecklage";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
function b(x: Partial<ReportBuchung> & Pick<ReportBuchung, "art" | "kategorie" | "betragCent">): ReportBuchung {
  n += 1;
  return { id: `k${n}`, datum: tag("2026-03-01"), beschreibung: null, steuerrelevant: true, wohnungId: "w1", wohnobjektId: null, beleg: null, ...x };
}
const reihe = { id: "r1", bezeichnung: "Kauf", bemessungCent: 20_000_000, satzBp: 200, beginn: tag("2025-01-01"), ende: null, wohnungId: "w1", wohnobjektId: null };
const eingabe = (x: Partial<ReportEingabe>): ReportEingabe => ({
  jahr: 2026,
  buchungen: [],
  grundsteuern: [],
  wohnungen: [{ id: "w1", bezeichnung: "WE 1", wohnobjektName: "Lindenhof", wohnobjektId: "o1", vermietetImJahr: true }],
  objekte: [{ id: "o1", name: "Lindenhof" }],
  abschreibungen: [reihe],
  ...x,
});

describe("Grundsteuer: Buchungen zählen, Abweichung melden", () => {
  it("erfasst 312,40 €, eine Rate 78,10 € gebucht → Hinweis; vier Raten → kein Hinweis", () => {
    const rate = (m: number) => b({ art: "AUSGABE", kategorie: "GRUNDSTEUER", betragCent: 7_810, datum: new Date(Date.UTC(2026, m, 15)) });
    const grundsteuern = [{ wohnungId: "w1", betragCent: 31_240 }];
    const eins = berechneSteuerReport(eingabe({ buchungen: [rate(10)], grundsteuern }));
    expect(eins.wohnungen[0].grundsteuer).toMatchObject({ gezaehlt: false });
    const p = eins.pruefen.find((x) => x.art === "grundsteuerAbweichung");
    expect(p?.text).toMatch(/^78,10\s€ gebucht, 312,40\s€ erfasst – fehlen Raten\?/);
    expect(buendleHinweise(eins.pruefen).faelle).toBe(eins.pruefen.length);
    const vier = berechneSteuerReport(eingabe({ buchungen: [rate(1), rate(4), rate(7), rate(10)], grundsteuern }));
    expect(vier.pruefen.filter((x) => x.art === "grundsteuerAbweichung")).toEqual([]);
    const ohne = berechneSteuerReport(eingabe({ grundsteuern }));
    expect(ohne.wohnungen[0].grundsteuer).toMatchObject({ gezaehlt: true });
    expect(ohne.pruefen.filter((x) => x.art === "grundsteuerAbweichung")).toEqual([]);
  });
});

describe("Rücklage laut Kontoauszug: vollständig nur mit Anteil je Hausgeld-Zahlung", () => {
  const hausgeld = Array.from({ length: 13 }, (_, m) => b({ art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 31_000, datum: new Date(Date.UTC(2026, Math.min(m, 11), 1 + (m === 12 ? 14 : 0))) }));
  const angabe = (zahlungen: number, cent: number) => ({ wohnungId: "w1", abrechnungId: null, zufuehrungCent: null, entnahmeCent: null, planId: null, planCent: null, kontoauszugCent: cent, kontoauszugZahlungen: zahlungen });

  it("1 von 13 Zahlungen → Abzug 70,00 €, unvollständig, Hinweis und Kennzeichen in der Zeile", () => {
    const r = berechneSteuerReport(eingabe({ buchungen: hausgeld, hausgeld: [angabe(1, 7_000)] }));
    const zeile = r.wohnungen[0].zusatz.find((z) => z.art === "ruecklageZufuehrung");
    expect(zeile?.cent).toBe(-7_000);
    expect(zeile?.text).toMatch(/unvollständig: 1 von 13 Zahlungen/);
    expect(r.pruefen.find((x) => x.art === "ruecklageVorlaeufig")?.text).toMatch(/^Rücklagenanteil nur für 1 von 13 Hausgeld-Zahlungen bekannt \(70,00\s€\)/);
  });

  it("alle Zahlungen mit Anteil → vollständig; Wirtschaftsplan und Abrechnung gehen vor", () => {
    expect(ruecklageFuer(403_000, angabe(13, 91_000), 13).unvollstaendig).toBeNull();
    expect(ruecklageFuer(403_000, angabe(1, 7_000), 13)).toMatchObject({ quelle: "kontoauszug", unvollstaendig: { mit: 1, von: 13 } });
    expect(ruecklageFuer(403_000, { ...angabe(1, 7_000), planCent: 80_000 }, 13).quelle).toBe("plan");
    expect(ruecklageFuer(403_000, { ...angabe(1, 7_000), zufuehrungCent: 84_000 }, 13).quelle).toBe("abrechnung");
  });
});
