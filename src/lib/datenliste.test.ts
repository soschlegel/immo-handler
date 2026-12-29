import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { brauchtBreite, leerSatz, teileEintraege, textLaenge } from "./datenliste";

describe("Datenliste", () => {
  it("sammelt leere Felder und lässt leere Freitexte weg; 0 ist ein Wert", () => {
    const { werte, leere, texte } = teileEintraege([
      { titel: "Art", wert: "Wohnung" },
      { titel: "Lage", wert: "" },
      { titel: "Stellplätze", wert: 0 },
      { titel: "Zimmer", wert: null },
      { titel: "Baujahr", wert: undefined },
      { titel: "Notiz", wert: null, aufklappbar: true },
      { titel: "Hinweis", wert: "lang", aufklappbar: true },
    ]);
    expect(werte.map((e) => e.titel)).toEqual(["Art", "Stellplätze"]);
    expect(leere.map((e) => e.titel)).toEqual(["Lage", "Zimmer", "Baujahr"]);
    expect(texte.map((e) => e.titel)).toEqual(["Hinweis"]);
  });

  it("stellt kurze Werte nebeneinander, lange und mehrzeilige nicht", () => {
    expect(brauchtBreite({ wert: "1.030,00 € warm", breit: true })).toBe(false);
    expect(brauchtBreite({ wert: "01.01.2024 – 30.06.2024" })).toBe(true);
    expect(brauchtBreite({ wert: "Weg 1\nOrt" })).toBe(true);
    expect(brauchtBreite({ wert: createElement("a", { href: "/" }, "Lindenhof") })).toBe(false);
    expect(brauchtBreite({ wert: createElement("a", { href: "/" }, "Lindenhof"), breit: true })).toBe(true);
  });

  it("zählt Text in verschachtelten Elementen", () => {
    expect(textLaenge(createElement("p", null, "abc", createElement("b", null, "de"), 7))).toBe(6);
    expect(textLaenge(createElement("br"))).toBe(0);
  });

  it("spricht nur von „noch nicht eingetragen“, wenn man es nachtragen kann", () => {
    expect(leerSatz([{ titel: "Lage", wert: null, eintragen: "/x#feld-lage" }])).toBe("Noch nicht eingetragen");
    expect(leerSatz([{ titel: "Kopie", wert: null }])).toBe("Ohne Angabe");
  });
});
