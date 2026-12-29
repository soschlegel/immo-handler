import { describe, expect, it } from "vitest";
import { leseSchluesselliste, MAX_SCHLUESSEL, pruefeSchluessel, schluesselText, schluesselWeichenAb } from "./schluessel";

const pfade = (eingabe: unknown) => pruefeSchluessel(eingabe).fehler.map((f) => f.pfad.join("."));

describe("Schlüssel der Einheit", () => {
  it("liest Zahl und Text, kürzt Leerzeichen und lässt leere Zeilen weg", () => {
    const { liste, fehler } = pruefeSchluessel([{ art: " Haustür ", anzahl: "2" }, { art: "", anzahl: "" }, { art: "Keller", anzahl: 1 }, { art: "" }]);
    expect(fehler).toEqual([]);
    expect(liste).toEqual([{ art: "Haustür", anzahl: 2 }, { art: "Keller", anzahl: 1 }]);
    expect(schluesselText(liste)).toBe("Haustür: 2, Keller: 1");
    for (const nichts of [null, undefined, []]) expect(pruefeSchluessel(nichts)).toEqual({ liste: [], fehler: [] });
  });

  it("nennt je Fehler die Zeile der Eingabe", () => {
    expect(pfade([{ art: "", anzahl: "" }, { art: "", anzahl: 1 }, { art: "Tor", anzahl: "" }, { art: "tor ", anzahl: 1 }, { art: "x".repeat(81), anzahl: 1 }])).toEqual(["1.art", "2.anzahl", "3.art", "4.art"]);
    for (const anzahl of [0, -1, 100, 1.5, "1,5", "zwei", true]) expect(pfade([{ art: "Tor", anzahl }])).toEqual(["0.anzahl"]);
    expect(pfade("Haustür")).toEqual([""]);
  });

  it("erkennt Abweichungen des Vertrags von der Einheit; Reihenfolge, Schreibweise und leere Zeilen zählen nicht", () => {
    const einheit = [{ art: "Haustür", anzahl: "2" }, { art: "Keller", anzahl: "1" }];
    expect(schluesselWeichenAb([{ art: " keller", anzahl: "1 " }, { art: "", anzahl: "" }, { art: "Haustür", anzahl: "2" }], einheit)).toBe(false);
    for (const vertrag of [[], einheit.slice(1), [einheit[0], { art: "Keller", anzahl: "3" }], [einheit[0], { art: "Keller", anzahl: "" }], [...einheit, { art: "Tor", anzahl: "" }]]) expect(schluesselWeichenAb(vertrag, einheit)).toBe(true);
  });

  it("nimmt höchstens die Höchstzahl an Arten; Gespeichertes wird nachsichtig gelesen", () => {
    const viele = Array.from({ length: MAX_SCHLUESSEL + 1 }, (_, i) => ({ art: `Tür ${i}`, anzahl: 1 }));
    expect(pruefeSchluessel(viele.slice(1)).fehler).toEqual([]);
    expect(pfade(viele)).toEqual([""]);
    expect(leseSchluesselliste(viele)).toHaveLength(MAX_SCHLUESSEL);
    expect(leseSchluesselliste([{ art: "Haustür", anzahl: "" }, null, { art: "Keller", anzahl: 1, notiz: "x" }])).toEqual([{ art: "Keller", anzahl: 1 }]);
    expect(leseSchluesselliste(null)).toEqual([]);
  });
});
