import { describe, expect, it } from "vitest";
import { buendleFristen, nebenkostenKnopf, type FristEintrag } from "./fristen-buendel";

function frist(id: string, objekt: string, tageBis: number, abrechnungId: string | null = null): FristEintrag {
  return {
    mietverhaeltnisId: id,
    frist: new Date(Date.UTC(2026, 11, 31)),
    tageBis,
    ampel: tageBis < 0 ? "rot" : tageBis <= 90 ? "gelb" : "gruen",
    abrechnungId,
    wohnung: { wohnobjekt: objekt === "o1" ? "Lindenhof" : "Ulmenstraße", wohnobjektId: objekt },
  };
}

describe("buendleFristen", () => {
  it("fasst je Wohnobjekt zusammen und zählt Entwürfe", () => {
    const b = buendleFristen([frist("a", "o1", 8), frist("b", "o2", 200), frist("c", "o1", 8, "abr1"), frist("d", "o1", 300)]);
    expect(b.map((g) => [g.wohnobjekt, g.eintraege.length, g.entwuerfe])).toEqual([
      ["Lindenhof", 3, 1],
      ["Ulmenstraße", 1, 0],
    ]);
    expect(b[0].naechste.tageBis).toBe(8);
    expect(b[0].eintraege.map((e) => e.mietverhaeltnisId)).toEqual(["a", "c", "d"]);
  });

  it("stellt abgelaufene Fristen nach vorn", () => {
    const b = buendleFristen([frist("a", "o1", 100), frist("b", "o2", -3)]);
    expect(b.map((g) => g.wohnobjektId)).toEqual(["o2", "o1"]);
    expect(b[0].naechste.ampel).toBe("rot");
  });

  it("liefert für keine Fristen keine Gruppe", () => {
    expect(buendleFristen([])).toEqual([]);
  });
});

describe("nebenkostenKnopf", () => {
  it("heißt „Erstellen“ ohne und „Weiter“ mit Entwurf", () => {
    expect(nebenkostenKnopf(null)).toEqual({ art: "erstellen", text: "Erstellen" });
    expect(nebenkostenKnopf("abr1")).toEqual({ art: "weiter", text: "Weiter", href: "/abrechnungen/abr1/nebenkosten" });
  });
});
