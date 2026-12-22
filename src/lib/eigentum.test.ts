import { describe, expect, it } from "vitest";
import {
  anteilsStand,
  anteilVon,
  basispunkteAus,
  centFuer,
  formatiereAnteil,
  leseProzent,
  pruefeAnteile,
  prozentText,
  teileCent,
  vermieterBezeichnung,
  wirksameAnteile,
} from "./eigentum";

const a = (eigentuemerId: string, basispunkte: number) => ({ eigentuemerId, basispunkte });

describe("Prozent lesen und zeigen", () => {
  it("liest deutsche und englische Schreibweisen", () => {
    expect(leseProzent("33,33")).toBe(3333);
    expect(leseProzent("50")).toBe(5000);
    expect(leseProzent("12.5 %")).toBe(1250);
    expect(leseProzent("100")).toBe(10000);
  });
  it("lehnt 0, über 100 und zu viele Nachkommastellen ab", () => {
    expect(leseProzent("0")).toBeNull();
    expect(leseProzent("100,01")).toBeNull();
    expect(leseProzent("33,333")).toBeNull();
    expect(leseProzent("-5")).toBeNull();
    expect(leseProzent("abc")).toBeNull();
  });
  it("wandelt zwischen Datenbank und Basispunkten", () => {
    expect(basispunkteAus("33.33")).toBe(3333);
    expect(basispunkteAus("100")).toBe(10000);
    expect(basispunkteAus("5.5")).toBe(550);
    expect(prozentText(3333)).toBe("33.33");
    expect(prozentText(10000)).toBe("100.00");
    expect(prozentText(5)).toBe("0.05");
    expect(formatiereAnteil(5000)).toBe("50\u00a0%");
    expect(formatiereAnteil(3334)).toBe("33,34\u00a0%");
  });
});

describe("Summenprüfung", () => {
  it("lässt leer und genau 100 % zu, auch mit Rundungsfall", () => {
    expect(pruefeAnteile([])).toEqual({ ok: true });
    expect(pruefeAnteile([a("x", 10000)])).toEqual({ ok: true });
    expect(pruefeAnteile([a("x", 3333), a("y", 3333), a("z", 3334)])).toEqual({ ok: true });
  });
  it("lehnt falsche Summe, doppelte Eigentümer und ungültige Anteile ab", () => {
    const zuWenig = pruefeAnteile([a("x", 3333), a("y", 3333), a("z", 3333)]);
    expect(zuWenig.ok).toBe(false);
    if (!zuWenig.ok) expect(zuWenig.meldung).toContain("99,99\u00a0%");
    expect(pruefeAnteile([a("x", 5000), a("x", 5000)]).ok).toBe(false);
    expect(pruefeAnteile([a("x", 0), a("y", 10000)]).ok).toBe(false);
  });
});

describe("wirksame Anteile", () => {
  it("eigene Anteile der Einheit ersetzen die des Objekts vollständig", () => {
    const objekt = [a("vater", 10000)];
    const einheit = [a("ich", 5000), a("frau", 5000)];
    expect(wirksameAnteile(einheit, objekt)).toEqual({ anteile: einheit, herkunft: "einheit" });
    expect(wirksameAnteile([], objekt)).toEqual({ anteile: objekt, herkunft: "objekt" });
    expect(wirksameAnteile([], [])).toEqual({ anteile: [], herkunft: "keine" });
    expect(anteilVon(einheit, "frau")).toBe(5000);
    expect(anteilVon(einheit, "vater")).toBe(0);
  });
});

describe("anteilige Cent", () => {
  it("verliert keinen Cent", () => {
    const drei = [a("x", 3333), a("y", 3333), a("z", 3334)];
    for (const betrag of [0, 1, 2, 100, 101, 99_999, 123_457, -1001]) {
      const teile = teileCent(betrag, drei);
      expect(teile.reduce((s, t) => s + t, 0)).toBe(betrag);
    }
    expect(teileCent(100, drei)).toEqual([33, 33, 34]);
    expect(teileCent(101, [a("x", 5000), a("y", 5000)])).toEqual([51, 50]);
    expect(teileCent(-101, [a("x", 5000), a("y", 5000)])).toEqual([-51, -50]);
  });
  it("liefert den Teil eines Eigentümers", () => {
    const zwei = [a("x", 5000), a("y", 5000)];
    expect(centFuer(101, zwei, "x") + centFuer(101, zwei, "y")).toBe(101);
    expect(centFuer(101, zwei, "z")).toBe(0);
    expect(teileCent(500, [])).toEqual([]);
  });
});

describe("Bezeichnung und Stand", () => {
  it("nennt mehrere Vermieter", () => {
    expect(vermieterBezeichnung(["A"])).toBe("A");
    expect(vermieterBezeichnung(["A", "B"])).toBe("A und B");
    expect(vermieterBezeichnung(["A", "B", "C"])).toBe("A, B und C");
    expect(vermieterBezeichnung([])).toBe("");
  });
  it("Stand hängt nicht von der Reihenfolge ab", () => {
    expect(anteilsStand([a("y", 5000), a("x", 5000)])).toBe(anteilsStand([a("x", 5000), a("y", 5000)]));
    expect(anteilsStand([])).toBe("");
  });
});
