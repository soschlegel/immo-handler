import { describe, expect, it } from "vitest";
import { eintrag } from "./beispiel";
import { gliedereKurz, grenzeFuer, listenVorschau } from "./kurz";
import { OHNE_FILTER } from "./liste";

const mit = (id: string, kategorie: string, datum: string, titelVorschlag: unknown = null) => ({ ...eintrag({ id, titel: `Titel ${id}`, kategorie, datum }), titelVorschlag });
const briefe = Array.from({ length: 9 }, (_, i) => mit(`b${i + 1}`, "KORRESPONDENZ", `2025-0${i + 1}-01`, i === 0 ? { titel: "x" } : null));
const rechnungen = [mit("r25", "RECHNUNG", "2025-01-01"), mit("r24", "RECHNUNG", "2024-01-01")];

describe("gekürzte Dokumentenliste", () => {
  it("je Abschnitt die neuesten, mit der Zahl aller Zeilen; zugeklappte Jahre ohne Einträge", () => {
    const v = listenVorschau([...briefe, ...rechnungen], 3);
    expect(v).toMatchObject({ gesamt: 11, jahre: [2025, 2024], technischeTitel: 1, freigegebene: false });
    const [r, b] = v.abschnitte;
    expect(r.gruppen.map((g) => [g.jahr, g.zeilen, g.eintraege.length])).toEqual([[2025, 1, 1], [2024, 1, 0]]);
    expect([b.anzahl, b.gruppen[0].zeilen]).toEqual([9, 9]);
    expect(b.gruppen[0].eintraege.map((f) => f.neueste.id)).toEqual(["b9", "b8", "b7"]);
  });
  it("ohne Grenze alles", () => {
    expect(gliedereKurz([...briefe, ...rechnungen]).flatMap((a) => a.gruppen.flatMap((g) => g.eintraege))).toHaveLength(11);
  });
  it("beim Suchen alle Treffer, mit Filter ein Schritt, sonst die ersten", () => {
    expect([grenzeFuer({ ...OHNE_FILTER, suche: "x" }, true), grenzeFuer({ ...OHNE_FILTER, jahr: 2025 }, true), grenzeFuer(OHNE_FILTER, false)]).toEqual([Infinity, 25, 5]);
  });
});
