import { describe, expect, it } from "vitest";
import { formularName, formularSeite, interneAdresse, mitFormular, nurAnker, ohneFormular, ruecksprung } from "./adresse";
import { abschnitteAus } from "./abschnitte";
import { formularStufe } from "./stufe";

describe("formularStufe", () => {
  it("kurz bis fünf Felder, darüber mittel, mit Abschnitten groß", () => {
    expect(formularStufe({ felder: 0 })).toBe("kurz");
    expect(formularStufe({ felder: 5 })).toBe("kurz");
    expect(formularStufe({ felder: 6 })).toBe("mittel");
    expect(formularStufe({ felder: 4, mindestens: "mittel" })).toBe("mittel");
    expect(formularStufe({ felder: 2, abschnitte: true })).toBe("gross");
  });
});

describe("Adresse des Detailfelds", () => {
  it("behält Filter, Blättern und Reiter und lässt den Doppelpunkt lesbar", () => {
    const s = mitFormular("?reiter=buchungen&kategorie=MIETE&seite=3", formularName("buchung", "abc"));
    expect(s).toBe("?reiter=buchungen&kategorie=MIETE&seite=3&formular=buchung:abc");
    expect(ohneFormular(s)).toBe("?reiter=buchungen&kategorie=MIETE&seite=3");
  });
  it("ersetzt ein offenes Formular statt ein zweites anzuhängen", () => {
    expect(mitFormular("?formular=buchung:a&jahr=2025", "buchung-neu")).toBe("?formular=buchung-neu&jahr=2025");
  });
  it("ohne Parameter bleibt die Suche leer bzw. unverändert", () => {
    expect(ohneFormular("?formular=x")).toBe("");
    expect(ohneFormular("")).toBe("");
    expect(ohneFormular("?a=1")).toBe("?a=1");
    expect(ohneFormular("a=1")).toBe("?a=1");
  });
  it("Umlaute und Sonderzeichen in Filtern überleben", () => {
    const p = new URLSearchParams(mitFormular("?suche=M%C3%BCller%20%26%20Co", "aufgabe-neu"));
    expect(p.get("suche")).toBe("Müller & Co");
  });
  it("Name mit und ohne Id", () => {
    expect(formularName("aufgabe")).toBe("aufgabe-neu");
    expect(formularName("aufgabe", null)).toBe("aufgabe-neu");
    expect(formularName("aufgabe", "x1")).toBe("aufgabe:x1");
  });
});

describe("Herkunft der Formularseiten", () => {
  it("nimmt nur Adressen innerhalb der App", () => {
    expect(interneAdresse("/wohnungen/1?reiter=finanzen#x")).toBe("/wohnungen/1?reiter=finanzen#x");
    for (const boese of ["https://boese.example", "//boese.example", "/\\boese.example", "javascript:alert(1)", "", "x", "/a\nb", "/./%09//b\\", "/.//boese.example", "/api/dateien/1"]) {
      expect(interneAdresse(boese), boese).toBeNull();
    }
    expect(interneAdresse(undefined)).toBeNull();
    expect(interneAdresse(["/a", "/b"])).toBe("/a");
  });
  it("sonst gilt die Vorgabe", () => {
    expect(ruecksprung("//x", "/wohnobjekte")).toBe("/wohnobjekte");
    expect(ruecksprung("/mieter", "/wohnobjekte")).toBe("/mieter");
  });
  it("baut die Adresse mit Parametern und Herkunft", () => {
    expect(formularSeite("/mietverhaeltnisse/neu", { wohnung: "w1", leer: null }, "/wohnungen/w1?reiter=mietverhaeltnisse")).toBe(
      "/mietverhaeltnisse/neu?wohnung=w1&von=%2Fwohnungen%2Fw1%3Freiter%3Dmietverhaeltnisse",
    );
    expect(formularSeite("/wohnobjekte/neu")).toBe("/wohnobjekte/neu");
  });
  it("Anker auf derselben Seite sind kein Verlassen", () => {
    expect(nurAnker("/a?b=1", "/a?b=1#x")).toBe(true);
    expect(nurAnker("/a?b=1", "/a#x")).toBe(false);
    expect(nurAnker("/a", "https://anderswo.example/a")).toBe(false);
  });
});

describe("abschnitteAus", () => {
  it("beginnt an jedem Abschnitt eine Gruppe und lässt Felder davor ohne Titel", () => {
    const g = abschnitteAus([{ name: "a" }, { name: "b", abschnitt: "Eins" }, { name: "c" }, { name: "d", abschnitt: "Zwei" }]);
    expect(g.map((x) => [x.titel, x.felder.map((f) => f.name)])).toEqual([
      [undefined, ["a"]],
      ["Eins", ["b", "c"]],
      ["Zwei", ["d"]],
    ]);
    expect(abschnitteAus([])).toEqual([]);
  });
});
