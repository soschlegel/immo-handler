// Gliederung der Hilfe: Liste der Abschnitte (Ids, Gruppen), Gruppierung, Volltext und Filter.

import { createElement, Fragment } from "react";
import { describe, expect, it } from "vitest";
import { HILFE_ABSCHNITTE, HILFE_START_OFFEN } from "@/app/(app)/hilfe/abschnitte";
import { druckUmfang, filtereAbschnitte, gruppiere, HILFE_GRUPPEN, normalisiere, pruefeGliederung, textAusInhalt } from "./gliederung";

const a = (id: string, gruppe: string, titel = id, kurz = "kurz", text = "") => ({ id, gruppe, titel, kurz, text });

describe("Liste der Hilfe-Abschnitte", () => {
  it("hat eindeutige Anker-Ids, bekannte Gruppen und Kurzbeschreibungen", () => {
    expect(pruefeGliederung(HILFE_ABSCHNITTE)).toEqual([]);
  });

  it("enthält alle Abschnitte, jede Gruppe ist belegt", () => {
    expect(HILFE_ABSCHNITTE).toHaveLength(47);
    expect(gruppiere(HILFE_ABSCHNITTE).map((g) => g.id)).toEqual(HILFE_GRUPPEN.map((g) => g.id));
  });

  it("hat die Anker, auf die die App verlinkt", () => {
    const ids = HILFE_ABSCHNITTE.map((x) => x.id);
    expect(ids).toContain("app-installieren");
    for (const id of HILFE_START_OFFEN) expect(ids).toContain(id);
  });

  it("liefert für jeden Abschnitt durchsuchbaren Text", () => {
    for (const x of HILFE_ABSCHNITTE) expect(textAusInhalt(x.inhalt).length).toBeGreaterThan(100);
  });
});

describe("pruefeGliederung", () => {
  it("meldet doppelte Ids, unbekannte Gruppen, ungültige Anker und fehlende Kurzbeschreibung", () => {
    const fehler = pruefeGliederung([a("x", "mieter"), a("x", "gibt-es-nicht"), a("Mit Leer", "mieter"), a("y", "mieter", "y", " ")]);
    expect(fehler).toHaveLength(4);
    expect(fehler.join("\n")).toMatch(/doppelt/);
    expect(fehler.join("\n")).toMatch(/unbekannt/);
    expect(fehler.join("\n")).toMatch(/kein Anker/);
    expect(fehler.join("\n")).toMatch(/Kurzbeschreibung/);
  });
});

describe("gruppiere", () => {
  it("ordnet nach Gruppen-Reihenfolge, behält die Listen-Reihenfolge und lässt leere Gruppen weg", () => {
    const g = gruppiere([a("m1", "mieter"), a("e1", "erste-schritte"), a("m2", "mieter")]);
    expect(g.map((x) => [x.id, x.abschnitte.map((y) => y.id)])).toEqual([
      ["erste-schritte", ["e1"]],
      ["mieter", ["m1", "m2"]],
    ]);
  });
});

describe("textAusInhalt", () => {
  it("liest Text aus verschachtelten Elementen, trennt Blöcke und lässt Boolesches weg", () => {
    const inhalt = createElement(
      Fragment,
      null,
      createElement("p", null, "Erster ", createElement("strong", null, "Absatz"), "."),
      createElement("p", null, "Zweiter", false, null, 3),
    );
    expect(textAusInhalt(inhalt)).toBe("Erster Absatz. Zweiter3");
  });
});

describe("druckUmfang", () => {
  const liste = ["eins", "zwei", "drei"].map((id) => ({ id, gruppe: "bestand", titel: id.toUpperCase(), kurz: "x" }));
  const umfang = (treffer: string[] | null, offen: string[], begriff = "") => {
    const u = druckUmfang(liste, treffer, new Set(offen), begriff);
    return [[...u.ids], u.text];
  };

  it("druckt die offenen Abschnitte, ohne offene alle", () => {
    expect(umfang(null, ["drei", "eins"])).toEqual([["eins", "drei"], "Hilfe – 2 von 3 Abschnitten: EINS; DREI"]);
    expect(umfang(null, [])).toEqual([["eins", "zwei", "drei"], "Hilfe – alle Abschnitte"]);
    expect(umfang(null, ["eins", "zwei", "drei"])[1]).toBe("Hilfe – alle Abschnitte");
  });

  it("die Treffer der Suche gehen vor, auch wenn sie zu sind", () => {
    expect(umfang(["zwei"], ["eins"], " Miete ")).toEqual([["zwei"], "Hilfe – 1 von 3 Abschnitten (Suche „Miete“): ZWEI"]);
    expect(umfang([], ["eins"], "Quark")).toEqual([[], "Hilfe – kein Abschnitt enthält „Quark“"]);
  });
});

describe("filtereAbschnitte", () => {
  const liste = [
    a("zaehler", "mieter", "Zähler und Übergabeprotokoll", "Ablesungen", "Wärmezähler und Heizkostenverteiler"),
    a("strasse", "bestand", "Bestand", "Haus anlegen", "Straße und Hausnummer"),
    a("app", "erste-schritte", "Als App installieren", "Startbildschirm", "Teilen-Symbol → Zum Home-Bildschirm"),
  ];

  it("liefert null bei leerem Begriff (kein Filter)", () => {
    expect(filtereAbschnitte(liste, "  ")).toBeNull();
  });

  it("sucht in Titel, Kurzbeschreibung und Text, ohne Groß-/Kleinschreibung und Umlaute zu unterscheiden", () => {
    expect(filtereAbschnitte(liste, "app")).toEqual(["app"]);
    expect(filtereAbschnitte(liste, "ablesungen")).toEqual(["zaehler"]);
    expect(filtereAbschnitte(liste, "home-bildschirm")).toEqual(["app"]);
    expect(filtereAbschnitte(liste, "Zahler")).toEqual(["zaehler"]);
    expect(filtereAbschnitte(liste, "STRASSE")).toEqual(["strasse"]);
  });

  it("verlangt alle Wörter und liefert leer, wenn nichts passt", () => {
    expect(filtereAbschnitte(liste, "wärme verteiler")).toEqual(["zaehler"]);
    expect(filtereAbschnitte(liste, "wärme haus")).toEqual([]);
    expect(filtereAbschnitte(liste, "gibtsnicht")).toEqual([]);
  });

  it("findet in der echten Hilfe den Installations-Abschnitt", () => {
    const echt = HILFE_ABSCHNITTE.map((x) => ({ ...x, text: textAusInhalt(x.inhalt) }));
    expect(filtereAbschnitte(echt, "installieren")).toContain("app-installieren");
    expect(filtereAbschnitte(echt, "Home-Bildschirm")).toEqual(["app-installieren"]);
  });

  it("normalisiert ß und Akzente", () => {
    expect(normalisiere("Größe Café")).toBe("grosse cafe");
  });
});
