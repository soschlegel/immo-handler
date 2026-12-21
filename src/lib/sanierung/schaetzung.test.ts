import { describe, expect, it } from "vitest";
import { BAUTEILE, bauteil, mengeVorbelegt } from "./bauteile";
import { rechneSchaetzung, spanneFuer, uebernahmeAus, zustandAusAlter, type ZustandAngabe } from "./schaetzung";
import { geltendeUnterlagen, unterlagenFortschritt } from "./unterlagen";
import { lesePositionen, neueFragen, neuePositionen, uebertragbar } from "./besichtigung";

const RAHMEN = { baujahr: 1990, wohnflaecheHundertstel: 8_000, weg: true, stichjahr: 2026 };
const angabe = (bauteil: string, teil: Partial<ZustandAngabe> = {}): ZustandAngabe => ({
  bauteil,
  zustand: "FAELLIG",
  erneuertJahr: null,
  mengeHundertstel: null,
  eigenerBetragCent: null,
  gemeinschaft: null,
  ...teil,
});

describe("Bauteile", () => {
  it("haben eindeutige Kennungen, sinnvolle Spannen und Lebensdauern", () => {
    expect(new Set(BAUTEILE.map((b) => b.kennung)).size).toBe(BAUTEILE.length);
    for (const b of BAUTEILE) {
      expect(b.vonCent).toBeGreaterThan(0);
      expect(b.vonCent).toBeLessThanOrEqual(b.bisCent);
      expect(b.lebensdauerVon).toBeLessThanOrEqual(b.lebensdauerBis);
    }
  });

  it("belegen die Menge aus der Wohnfläche bzw. mit 1 vor", () => {
    expect(mengeVorbelegt(bauteil("boeden")!, 7_550)).toBe(7_550);
    expect(mengeVorbelegt(bauteil("bad")!, 7_550)).toBe(100);
    // ein Fenster je 12 m²: 80 m² → 6,67 → 7 Fenster
    expect(mengeVorbelegt(bauteil("fenster")!, 8_000)).toBe(700);
    expect(mengeVorbelegt(bauteil("fenster")!, 500)).toBe(100);
    expect(mengeVorbelegt(bauteil("boeden")!, null)).toBe(100);
  });
});

describe("Zustandsvorschlag aus dem Alter", () => {
  const heizung = { lebensdauerVon: 20, lebensdauerBis: 30 };
  it("nach Baujahr bzw. Erneuerungsjahr", () => {
    expect(zustandAusAlter(heizung, null, 1990, 2026)).toBe("FAELLIG"); // 36 Jahre
    expect(zustandAusAlter(heizung, 2004, 1990, 2026)).toBe("MITTELFRISTIG"); // 22 Jahre
    expect(zustandAusAlter(heizung, 2020, 1990, 2026)).toBe("GUT");
    expect(zustandAusAlter(heizung, null, 1996, 2026)).toBe("FAELLIG"); // genau 30
    expect(zustandAusAlter(heizung, null, 2006, 2026)).toBe("MITTELFRISTIG"); // genau 20
    expect(zustandAusAlter(heizung, null, null, 2026)).toBeNull();
    expect(zustandAusAlter(heizung, 2030, 1990, 2026)).toBe("GUT");
  });
});

describe("Schätzung als Spanne", () => {
  it("Menge × Richtwert, Mitte als Ansatz, eigener Betrag ersetzt die Spanne", () => {
    // Böden 40–120 €/m² × 80 m² = 3 200 – 9 600 €, Mitte 6 400 €
    expect(spanneFuer({ vonCent: 4_000, bisCent: 12_000 }, 8_000, null)).toEqual({ vonCent: 320_000, bisCent: 960_000, ansatzCent: 640_000 });
    expect(spanneFuer({ vonCent: 4_000, bisCent: 12_000 }, 8_000, 500_000)).toEqual({ vonCent: 500_000, bisCent: 500_000, ansatzCent: 500_000 });
    // halbe Cent: 1 × (1 + 2) / 2 = 1,5 → 2
    expect(spanneFuer({ vonCent: 1, bisCent: 2 }, 100, null).ansatzCent).toBe(2);
  });

  it("trennt sofort/mittelfristig und Sonder-/Gemeinschaftseigentum", () => {
    const s = rechneSchaetzung(
      [
        angabe("boeden"), // Sonder, sofort: 320 000 – 960 000
        angabe("bad", { zustand: "MITTELFRISTIG", eigenerBetragCent: 1_500_000 }), // Sonder, mittel
        angabe("fenster", { mengeHundertstel: 400 }), // Gemeinschaft, sofort: 4 × 700–1 800 €
        angabe("dach", { zustand: "GUT" }),
        angabe("kueche", { zustand: "ERNEUERT" }),
      ],
      RAHMEN,
    );
    expect(s.sofort.sonder).toEqual({ vonCent: 320_000, bisCent: 960_000, ansatzCent: 640_000 });
    expect(s.sofort.gemeinschaft).toEqual({ vonCent: 280_000, bisCent: 720_000, ansatzCent: 500_000 });
    expect(s.mittelfristig.sonder).toEqual({ vonCent: 1_500_000, bisCent: 1_500_000, ansatzCent: 1_500_000 });
    expect(s.mittelfristig.gemeinschaft.ansatzCent).toBe(0);
    expect(s.unbekannt).toBe(BAUTEILE.length - 5);
    const dach = s.positionen.find((p) => p.bauteil === "dach")!;
    expect(dach.spanne).toBeNull();
    expect(dach.vorschlag).toBe("GUT"); // 36 Jahre, Lebensdauer 40–60
  });

  it("ohne WEG ist alles Sondereigentum; Kennzeichen am Objekt geht vor", () => {
    const ohneWeg = rechneSchaetzung([angabe("fenster", { mengeHundertstel: 100 })], { ...RAHMEN, weg: false });
    expect(ohneWeg.sofort.sonder.ansatzCent).toBe(125_000);
    expect(ohneWeg.sofort.gemeinschaft.ansatzCent).toBe(0);
    const eigen = rechneSchaetzung([angabe("fenster", { mengeHundertstel: 100, gemeinschaft: false })], RAHMEN);
    expect(eigen.sofort.sonder.ansatzCent).toBe(125_000);
  });

  it("nimmt die Anpassung des Betreibers", () => {
    const s = rechneSchaetzung([angabe("boeden")], RAHMEN, { boeden: { vonCent: 1_000, bisCent: 2_000 } });
    expect(s.sofort.sonder).toEqual({ vonCent: 80_000, bisCent: 160_000, ansatzCent: 120_000 });
    expect(s.positionen.find((p) => p.bauteil === "boeden")!.richtwert.angepasst).toBe(true);
  });

  it("Übernahme: sofort fällige im Sondereigentum als Aufstellung, mittelfristige getrennt", () => {
    const s = rechneSchaetzung([angabe("boeden"), angabe("maler", { eigenerBetragCent: 200_000 }), angabe("fenster", { mengeHundertstel: 400 }), angabe("bad", { zustand: "MITTELFRISTIG", eigenerBetragCent: 1_500_000 })], RAHMEN);
    const u = uebernahmeAus(s);
    expect(u.aufstellung.map((z) => [z.bauteil, z.betragCent])).toEqual([
      ["boeden", 640_000],
      ["maler", 200_000],
    ]);
    expect(u.investitionCent).toBe(840_000);
    expect(u.mittelfristigCent).toBe(1_500_000);
    expect(u.gemeinschaftSofortCent).toBe(500_000);
  });
});

describe("Unterlagenliste", () => {
  it("hängt von WEG und Vermietung ab", () => {
    const weg = geltendeUnterlagen({ weg: true, vermietet: false }).map((u) => u.schluessel);
    expect(weg).toContain("protokolle");
    expect(weg).not.toContain("baugenehmigung");
    expect(weg).not.toContain("mietvertrag");
    const haus = geltendeUnterlagen({ weg: false, vermietet: true }).map((u) => u.schluessel);
    expect(haus).toContain("baulasten");
    expect(haus).toContain("mietvertrag");
    expect(haus).not.toContain("teilungserklaerung");
  });

  it("zählt den Fortschritt (liegt vor, nicht nötig) auch mit Punkten außerhalb der Liste", () => {
    const r = { weg: false, vermietet: false };
    const n = geltendeUnterlagen(r).length;
    expect(unterlagenFortschritt(r, [])).toEqual({ erledigt: 0, gesamt: n });
    expect(unterlagenFortschritt(r, [{ schluessel: "grundbuch", status: "LIEGT_VOR" }, { schluessel: "energieausweis", status: "ANGEFORDERT" }, { schluessel: "protokolle", status: "NICHT_NOETIG" }])).toEqual({ erledigt: 2, gesamt: n + 1 });
  });
});

describe("Besichtigung", () => {
  it("neue Entwürfe: alle Bauteile mit bisherigem Zustand, Fragen nach Art", () => {
    const p = neuePositionen(new Map([["bad", "GUT"]]));
    expect(p).toHaveLength(BAUTEILE.length);
    expect(p.find((x) => x.bauteil === "bad")!.zustand).toBe("GUT");
    expect(neueFragen(true).some((f) => f.schluessel === "ruecklage")).toBe(true);
    expect(neueFragen(false).some((f) => f.schluessel === "ruecklage")).toBe(false);
  });

  it("liest Positionen fehlertolerant, je Bauteil eine", () => {
    expect(lesePositionen([{ bauteil: "bad", zustand: "FAELLIG" }, { bauteil: "bad", zustand: "GUT" }, { bauteil: "unbekannt" }, null])).toEqual([{ bauteil: "bad", zustand: "FAELLIG", notiz: null, fotoIds: [] }]);
    expect(lesePositionen("x")).toEqual([]);
  });

  it("überträgt nur bekannte und geänderte Zustände", () => {
    const pos = lesePositionen([{ bauteil: "bad", zustand: "FAELLIG" }, { bauteil: "dach", zustand: "UNBEKANNT" }, { bauteil: "kueche", zustand: "GUT" }]);
    expect(uebertragbar(pos, new Map([["kueche", "GUT"]])).map((p) => p.bauteil)).toEqual(["bad"]);
  });
});
