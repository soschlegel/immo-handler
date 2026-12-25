import { describe, expect, it } from "vitest";
import { eintrag } from "./beispiel";
import { filtere, gliedere, istGefiltert, jahreIn, OHNE_FILTER } from "./liste";

const liste = [
  eintrag({ id: "mv", titel: "Mietvertrag", kategorie: "MIETVERTRAG", datum: "2022-10-01", fuerMieter: true }),
  eintrag({ id: "n23", titel: "Nebenkostenabrechnung_2023", datum: "2024-12-28" }),
  eintrag({ id: "n24a", titel: "Nebenkostenabrechnung_2024", datum: "2025-10-26" }),
  eintrag({ id: "n24b", titel: "Nebenkostenabrechnung_2024", datum: "2025-10-28" }),
  eintrag({ id: "brief", titel: "Hausordnung", datum: "2025-02-01" }),
];

describe("Dokumentenliste", () => {
  it("Abschnitte in fester Reihenfolge ohne leere, Abrechnungen je Jahr (neuestes zuerst) mit Fassungen", () => {
    expect(gliedere(liste).map((a) => [a.abschnitt, a.anzahl, ...a.gruppen.map((g) => [g.jahr, ...g.eintraege.map((f) => [f.neueste.id, ...f.aeltere.map((d) => d.id)])])])).toEqual([
      ["vertraege", 1, [null, ["mv"]]],
      ["abrechnungen", 3, [2024, ["n24b", "n24a"]], [2023, ["n23"]]],
      ["schreiben", 1, [null, ["brief"]]],
    ]);
  });
  it("Rechnungen und Belege zwischen Abrechnungen und Schreiben, je Jahr", () => {
    const mit = [...liste, eintrag({ id: "r25", kategorie: "RECHNUNG", datum: "2025-03-01" }), eintrag({ id: "r24", kategorie: "SONSTIGES", beleg: true, datum: "2024-05-01" })];
    expect(gliedere(mit).map((a) => a.abschnitt)).toEqual(["vertraege", "abrechnungen", "rechnungen", "schreiben"]);
    expect(gliedere(mit)[2].gruppen.map((g) => [g.jahr, g.eintraege[0].neueste.id])).toEqual([[2025, "r25"], [2024, "r24"]]);
    expect(filtere(mit, { ...OHNE_FILTER, abschnitt: "rechnungen", jahr: 2024 }).map((d) => d.id)).toEqual(["r24"]);
  });
  it("Filter nach Abschnitt, Jahr und Freigabe", () => {
    const ids = (f: Partial<typeof OHNE_FILTER>) => filtere(liste, { ...OHNE_FILTER, ...f }).map((d) => d.id);
    expect(ids({ jahr: 2024 })).toEqual(["n24a", "n24b"]);
    expect(ids({ abschnitt: "schreiben" })).toEqual(["brief"]);
    expect(ids({ nurFreigegebene: true })).toEqual(["mv"]);
    expect(ids({ suche: "abrechnung 2023" })).toEqual(["n23"]);
    expect(jahreIn(liste)).toEqual([2025, 2024, 2023, 2022]);
    expect([istGefiltert(OHNE_FILTER), istGefiltert({ ...OHNE_FILTER, suche: "x" })]).toEqual([false, true]);
  });
});
