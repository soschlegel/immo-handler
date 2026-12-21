import { describe, expect, it } from "vitest";
import { HINWEIS_PFLICHTEN, moeglichePflichten, PFLICHTEN } from "./pflichten";

const leer = new Map<string, { zustand: string; erneuertJahr: number | null }>();

describe("Pflichten beim Eigentümerwechsel", () => {
  it("nennen Paragraph und Frist nach dem Gebäudemodernisierungsgesetz", () => {
    for (const p of PFLICHTEN) {
      expect(p.paragraph).toMatch(/^§ \d+ GModG$/);
      expect(p.frist).toContain("zwei Jahre");
    }
    expect(PFLICHTEN.map((p) => p.paragraph)).toEqual(["§ 35 GModG", "§ 69 GModG"]);
  });

  it("gelten nur für Häuser", () => {
    expect(moeglichePflichten({ haus: false, zustaende: leer })).toEqual([]);
  });

  it("Haus ohne Angaben: beide möglich, keine Kesselpflicht mehr", () => {
    const p = moeglichePflichten({ haus: true, zustaende: new Map([["heizung", { zustand: "GUT", erneuertJahr: 1985 }]]) });
    expect(p.map((x) => x.kennung)).toEqual(["geschossdecke", "leitungen"]);
    expect(HINWEIS_PFLICHTEN).toContain("Austauschpflicht für alte Heizkessel gibt es");
  });

  it("erneuerte Dämmung: nichts mehr", () => {
    const z = new Map([
      ["geschossdecke", { zustand: "ERNEUERT", erneuertJahr: 2015 }],
      ["heizverteilung", { zustand: "ERNEUERT", erneuertJahr: null }],
    ]);
    expect(moeglichePflichten({ haus: true, zustaende: z })).toEqual([]);
  });
});
