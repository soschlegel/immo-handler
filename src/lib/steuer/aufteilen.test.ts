// Paket „aufteilen“: Prüfpunkt „Grundsteuer weicht ab“ (Regel 7 in pruefen.ts) mit aufgeteilten Raten – gerechnet
// wird je Einheit mit der Summe ihrer Buchungen; der Report selbst bleibt unverändert.
import { describe, expect, it } from "vitest";
import { teileNachGrundsteuer } from "@/lib/kontoabgleich/aufteilung";
import { berechneSteuerReport, type ReportBuchung, type ReportEingabe } from "@/lib/steuer-report";

let n = 0;
const buchung = (wohnungId: string, betragCent: number, monat: number): ReportBuchung => {
  n += 1;
  return { id: `a${n}`, art: "AUSGABE", kategorie: "GRUNDSTEUER", betragCent, datum: new Date(Date.UTC(2026, monat, 15)), beschreibung: null, steuerrelevant: true, wohnungId, wohnobjektId: null, beleg: null };
};
const eingabe = (buchungen: ReportBuchung[]): ReportEingabe => ({
  jahr: 2026,
  buchungen,
  grundsteuern: [
    { wohnungId: "wA", betragCent: 7295 },
    { wohnungId: "wB", betragCent: 7297 },
  ],
  wohnungen: [
    { id: "wA", bezeichnung: "WE A", wohnobjektName: "Haus", wohnobjektId: "o1", vermietetImJahr: true },
    { id: "wB", bezeichnung: "WE B", wohnobjektName: "Haus", wohnobjektId: "o1", vermietetImJahr: true },
  ],
  objekte: [{ id: "o1", name: "Haus" }],
});

/** Raten wie der Kontoabgleich aufteilen (schon gebucht wächst je Rate). */
function aufgeteilt(raten: number[]): ReportBuchung[] {
  const gebucht: Record<string, number> = { wA: 0, wB: 0 };
  return raten.flatMap((rate, i) => {
    const r = teileNachGrundsteuer(rate, [
      { id: "wA", jahresCent: 7295, gebuchtCent: gebucht.wA },
      { id: "wB", jahresCent: 7297, gebuchtCent: gebucht.wB },
    ]);
    if (!r.ok) throw new Error("kein Vorschlag");
    return r.zeilen.map((z) => {
      gebucht[z.id] += z.cent;
      return buchung(z.id, z.cent, 1 + 3 * i);
    });
  });
}

describe("Grundsteuer weicht ab – mit aufgeteilten Raten", () => {
  it("vier aufgeteilte Raten (36,47 € ×3, 36,51 €) → je Einheit genau der Jahresbetrag, kein Hinweis", () => {
    const r = berechneSteuerReport(eingabe(aufgeteilt([3647, 3647, 3647, 3651])));
    expect(r.pruefen.filter((p) => p.art === "grundsteuerAbweichung")).toEqual([]);
    expect(r.wohnungen.map((w) => [w.id, w.ausgaben.find((a) => a.kategorie === "GRUNDSTEUER")?.cent])).toEqual([
      ["wA", 7295],
      ["wB", 7297],
    ]);
  });

  it("drei Raten eingelesen → je Einheit ein Hinweis mit ihrer eigenen Summe", () => {
    const r = berechneSteuerReport(eingabe(aufgeteilt([3647, 3647, 3647])));
    const p = r.pruefen.filter((x) => x.art === "grundsteuerAbweichung");
    expect(p.map((x) => x.wohnungId)).toEqual(["wA", "wB"]);
    expect(p[0].text).toMatch(/^54,70\s€ gebucht, 72,95\s€ erfasst/);
    expect(p[1].text).toMatch(/^54,71\s€ gebucht, 72,97\s€ erfasst/);
  });
});
