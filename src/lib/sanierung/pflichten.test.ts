import { describe, expect, it } from "vitest";
import { moeglichePflichten, PFLICHTEN } from "./pflichten";

const leer = new Map<string, { zustand: string; erneuertJahr: number | null }>();

describe("Pflichten beim Eigentümerwechsel", () => {
  it("nennen Paragraph und Frist", () => {
    for (const p of PFLICHTEN) {
      expect(p.paragraph).toMatch(/§ \d+ GEG/);
      expect(p.frist).toContain("zwei Jahre");
    }
  });

  it("gelten nur für Häuser", () => {
    expect(moeglichePflichten({ haus: false, baujahr: 1970, stichjahr: 2026, zustaende: leer })).toEqual([]);
  });

  it("altes Haus ohne Angaben: alle drei möglich", () => {
    const p = moeglichePflichten({ haus: true, baujahr: 1970, stichjahr: 2026, zustaende: leer });
    expect(p.map((x) => x.kennung)).toEqual(["geschossdecke", "leitungen", "heizkessel"]);
    expect(p[2].grund).toContain("1970");
  });

  it("neue Heizung und erneuerte Dämmung: nichts mehr", () => {
    const z = new Map([
      ["heizung", { zustand: "ERNEUERT", erneuertJahr: 2015 }],
      ["geschossdecke", { zustand: "ERNEUERT", erneuertJahr: 2015 }],
      ["heizverteilung", { zustand: "ERNEUERT", erneuertJahr: null }],
    ]);
    expect(moeglichePflichten({ haus: true, baujahr: 1970, stichjahr: 2026, zustaende: z })).toEqual([]);
  });

  it("Heizung genau 30 Jahre bzw. vor 1991; unbekanntes Alter → prüfen", () => {
    const mit = (jahr: number) => moeglichePflichten({ haus: true, baujahr: 2000, stichjahr: 2026, zustaende: new Map([["heizung", { zustand: "GUT", erneuertJahr: jahr }]]) });
    expect(mit(1996).some((p) => p.kennung === "heizkessel")).toBe(true);
    expect(mit(1997).some((p) => p.kennung === "heizkessel")).toBe(false);
    expect(mit(1990).some((p) => p.kennung === "heizkessel")).toBe(true);
    const ohne = moeglichePflichten({ haus: true, baujahr: null, stichjahr: 2026, zustaende: leer });
    expect(ohne.find((p) => p.kennung === "heizkessel")!.grund).toContain("unbekannt");
  });
});
