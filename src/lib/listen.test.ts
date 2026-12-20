import { describe, expect, it } from "vitest";
import {
  auswahl,
  leseSortierung,
  listenHref,
  naechsteSortierung,
  parameter,
  sortiere,
  sortierungText,
  suchform,
  vergleicheText,
} from "./listen";

describe("Suchparameter", () => {
  it("parameter: erster Wert, getrimmt, begrenzt", () => {
    expect(parameter({ a: " x " }, "a")).toBe("x");
    expect(parameter({ a: ["eins", "zwei"] }, "a")).toBe("eins");
    expect(parameter({}, "a")).toBe("");
    expect(parameter({ a: "x".repeat(300) }, "a")).toHaveLength(100);
  });

  it("auswahl: Unbekanntes und Leeres → Standard", () => {
    const werte = ["alle", "leer"] as const;
    expect(auswahl("leer", werte, "alle")).toBe("leer");
    expect(auswahl("quatsch", werte, "alle")).toBe("alle");
    expect(auswahl("", werte, "alle")).toBe("alle");
  });

  it("leseSortierung mit Minus für absteigend, Unbekanntes → Standard", () => {
    const spalten = ["name", "flaeche"] as const;
    const standard = { spalte: "name", richtung: "auf" } as const;
    expect(leseSortierung("flaeche", spalten, standard)).toEqual({ spalte: "flaeche", richtung: "auf" });
    expect(leseSortierung("-flaeche", spalten, standard)).toEqual({ spalte: "flaeche", richtung: "ab" });
    expect(leseSortierung("--flaeche", spalten, standard)).toEqual(standard);
    expect(leseSortierung("preis", spalten, standard)).toEqual(standard);
    expect(leseSortierung("", spalten, standard)).toEqual(standard);
    expect(sortierungText({ spalte: "flaeche", richtung: "ab" })).toBe("-flaeche");
  });

  it("naechsteSortierung: gleiche Spalte kehrt um, andere beginnt aufsteigend", () => {
    expect(naechsteSortierung({ spalte: "a", richtung: "auf" }, "a")).toEqual({ spalte: "a", richtung: "ab" });
    expect(naechsteSortierung({ spalte: "a", richtung: "ab" }, "a")).toEqual({ spalte: "a", richtung: "auf" });
    expect(naechsteSortierung<"a" | "b">({ spalte: "a", richtung: "ab" }, "b")).toEqual({ spalte: "b", richtung: "auf" });
  });

  it("listenHref lässt leere und Standardwerte weg", () => {
    expect(listenHref("/mieter", { status: "aktuell", sort: "", objekt: "o1" }, { status: "aktuell" })).toBe("/mieter?objekt=o1");
    expect(listenHref("/mieter", { status: "aktuell" }, { status: "aktuell" })).toBe("/mieter");
    expect(listenHref("/mieter", { name: "Jürgen Öz" })).toBe("/mieter?name=J%C3%BCrgen+%C3%96z");
  });
});

describe("deutsche Sortierung", () => {
  it("Umlaute wie Grundbuchstaben, Groß/klein egal, Zahlen numerisch", () => {
    const namen = ["Zeller", "Özdemir", "Ober", "ärger", "Abel", "Müller", "Mueller", "Muster"];
    expect([...namen].sort(vergleicheText)).toEqual(["Abel", "ärger", "Mueller", "Müller", "Muster", "Ober", "Özdemir", "Zeller"]);
    expect(["W10", "W2", "W1"].sort(vergleicheText)).toEqual(["W1", "W2", "W10"]);
  });

  it("suchform ohne Umlaut-Punkte und klein", () => {
    expect(suchform("Jürgen ÖZDEMIR")).toBe("jurgen ozdemir");
    expect(suchform("Groß")).toBe("groß");
  });
});

describe("sortiere", () => {
  const liste = [
    { id: "1", name: "Bär", qm: 50 },
    { id: "2", name: "anton", qm: null },
    { id: "3", name: "Bar", qm: 80 },
    { id: "4", name: "Cäsar", qm: 50 },
  ];
  const ids = (l: typeof liste) => l.map((x) => x.id);

  it("aufsteigend und absteigend; Gleichstand behält die Reihenfolge (stabil)", () => {
    expect(ids(sortiere(liste, (x) => [x.name], "auf"))).toEqual(["2", "1", "3", "4"]);
    expect(ids(sortiere(liste, (x) => [x.name], "ab"))).toEqual(["4", "1", "3", "2"]);
  });

  it("leere Werte in beiden Richtungen zuletzt; weitere Schlüssel immer aufsteigend", () => {
    expect(ids(sortiere(liste, (x) => [x.qm, x.name], "auf"))).toEqual(["1", "4", "3", "2"]);
    expect(ids(sortiere(liste, (x) => [x.qm, x.name], "ab"))).toEqual(["3", "1", "4", "2"]);
  });

  it("verändert die Eingabe nicht", () => {
    const kopie = [...liste];
    sortiere(liste, (x) => [x.name], "ab");
    expect(liste).toEqual(kopie);
  });
});

describe("Nachname zuerst", () => {
  it("nimmt das letzte Wort als Nachnamen", async () => {
    const { nachnameZuerst, namenNachNachname } = await import("./listen");
    expect(nachnameZuerst("Mia Müller")).toBe("Müller Mia");
    expect(nachnameZuerst("Dr. Anna-Lena von Hohenberg")).toBe("Hohenberg Dr. Anna-Lena von");
    expect(nachnameZuerst("  Cher ")).toBe("Cher");
    expect(nachnameZuerst("Müller, Hans")).toBe("Müller, Hans");
    expect(nachnameZuerst("Beispiel Vermietung GmbH")).toBe("Beispiel Vermietung GmbH");
    expect(namenNachNachname(["Jürgen Özdemir", "Anna-Lena Abel"])).toBe("Özdemir Jürgen, Abel Anna-Lena");
  });

  it("sortiert Mieter nach Nachname statt Vorname", async () => {
    const { nachnameZuerst, sortiere } = await import("./listen");
    const namen = ["Zoë Abel", "Björn Österreich", "Anna Zimmer", "Elif Çelik"];
    expect(sortiere(namen, (n) => [nachnameZuerst(n)], "auf")).toEqual(["Zoë Abel", "Elif Çelik", "Björn Österreich", "Anna Zimmer"]);
  });
});
