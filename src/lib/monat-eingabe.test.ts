import { describe, expect, it } from "vitest";
import { leseMonat, monatFehlt, MONATSNAMEN, monatsText } from "./monat-eingabe";

describe("Monat in zwei Feldern", () => {
  it("liest nur vollständige Angaben", () => {
    expect(leseMonat({ monat: "03", jahr: "2027" })).toBe("2027-03");
    expect(leseMonat({ monat: "12", jahr: " 1999 " })).toBe("1999-12");
    for (const t of [{ monat: "", jahr: "2027" }, { monat: "03", jahr: "" }, { monat: "13", jahr: "2027" }, { monat: "00", jahr: "2027" }, { monat: "3", jahr: "2027" }, { monat: "03", jahr: "0202" }, { monat: "03", jahr: "20271" }, { monat: "03", jahr: "20x7" }]) {
      expect(leseMonat(t), JSON.stringify(t)).toBeNull();
    }
  });

  it("Jahr Zeichen für Zeichen: bis zum vierten Zeichen fehlt das Jahr, nichts wird verworfen", () => {
    const stufen = ["", "2", "20", "202", "2027"].map((jahr) => ({ monat: "03", jahr }));
    expect(stufen.map(leseMonat)).toEqual([null, null, null, null, "2027-03"]);
    expect(stufen.map(monatFehlt)).toEqual(["jahr", "jahr", "jahr", "jahr", null]);
  });

  it("nennt den fehlenden Teil; leer fehlt nichts", () => {
    expect(monatFehlt({ monat: "", jahr: "2027" })).toBe("monat");
    expect(monatFehlt({ monat: "", jahr: " " })).toBeNull();
  });

  it("gespeicherte Werte kommen unverändert zurück, auch außerhalb der tippbaren Jahre lesbar", () => {
    for (let m = 1; m <= 12; m++) {
      const wert = `2026-${String(m).padStart(2, "0")}`;
      expect(leseMonat(monatsText(wert))).toBe(wert);
    }
    expect(monatsText(null)).toEqual({ monat: "", jahr: "" });
    expect(monatsText("0900-05")).toEqual({ monat: "05", jahr: "0900" });
    expect(MONATSNAMEN).toHaveLength(12);
  });
});
