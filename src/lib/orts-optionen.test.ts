import { describe, expect, it } from "vitest";
import { gruppiere, kurzname, ortsOptionen, sucheOrte, unterUeberschrift, waehlbare, type OrtsOption } from "./orts-optionen";

const LANG = "Wohnungseigentümergemeinschaft Am Alten Güterbahnhof";
const objekte = [
  { id: "o2", name: LANG },
  { id: "o1", name: "Lindenhof" },
];
const wohnungen = [
  { id: "w10", bezeichnung: "WE 10", wohnobjekt: { name: "Lindenhof" } },
  { id: "w2", bezeichnung: "WE 2", wohnobjekt: { name: "Lindenhof" } },
  { id: "w2514", bezeichnung: "WE 2514", wohnobjekt: { name: LANG } },
];
const optionen = ortsOptionen({ objekte, wohnungen }, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" });

describe("kurzname", () => {
  it("lässt den Namen des Wohnobjekts davor weg", () => {
    expect(kurzname("Lindenhof · WE 1", "Lindenhof")).toBe("WE 1");
    expect(kurzname("lindenhof WE 1", "Lindenhof")).toBe("WE 1");
    expect(kurzname("WE 2514", "Lindenhof")).toBe("WE 2514");
  });
  it("kürzt nur an einer Trennstelle und nie auf nichts", () => {
    expect(kurzname("Haus 41", "Haus 4")).toBe("Haus 41");
    expect(kurzname("Haus 4/13", "Haus 4")).toBe("Haus 4/13");
    expect(kurzname("Lindenhof", "Lindenhof")).toBe("Lindenhof");
    expect(kurzname("Lindenhof ·", "Lindenhof")).toBe("Lindenhof ·");
  });
});

describe("ortsOptionen und gruppiere", () => {
  it("je Wohnobjekt eine wählbare Überschrift, darunter die Einheiten mit Kurznamen, Zahlen richtig sortiert", () => {
    const g = gruppiere([{ wert: "", text: "alle" }, ...optionen]);
    expect(g.map((x) => [x.titel, x.kopf?.wert ?? null, x.eintraege.map((e) => e.ort?.kurz ?? e.text)])).toEqual([
      [null, null, ["alle"]],
      ["Lindenhof", "wohnobjekt:o1", ["WE 2", "WE 10"]],
      [LANG, "wohnobjekt:o2", ["WE 2514"]],
    ]);
    expect(optionen[0].ort?.zusatz).toBe("mit allen Einheiten");
  });
  it("ohne `objektWert` sind nur Einheiten wählbar", () => {
    const g = gruppiere(ortsOptionen({ objekte: [], wohnungen }, { einheitWert: (id) => id }));
    expect(g.every((x) => x.kopf === null)).toBe(true);
    expect(waehlbare(g).map((x) => x.wert)).toEqual(["w2", "w10", "w2514"]);
  });
  it("gleich benannte Wohnobjekte: mit Id richtig zugeordnet, ohne Id nicht geraten", () => {
    const doppelt = [{ id: "a", name: "Haus" }, { id: "b", name: "Haus" }];
    const w = { id: "w", bezeichnung: "WE 1", wohnobjekt: { name: "Haus" } };
    const mitId = gruppiere(ortsOptionen({ objekte: doppelt, wohnungen: [{ ...w, wohnobjektId: "b" }] }, { objektWert: (id) => id }));
    expect(mitId.find((g) => g.eintraege.length)?.kopf?.wert).toBe("b");
    const ohneId = gruppiere(ortsOptionen({ objekte: doppelt, wohnungen: [w] }, { objektWert: (id) => id }));
    expect(ohneId.find((g) => g.eintraege.length)?.kopf).toBeNull();
  });
  it("andere Arten unter eigener Überschrift, Einträge ohne Gruppe am Ende bleiben am Ende", () => {
    const g = gruppiere([...optionen, ...unterUeberschrift("Mietverhältnisse", [{ wert: "mv:1", text: "WE 2 – Muster" }]), { wert: "ohne", text: "übergreifend" }]);
    expect(g.map((x) => x.titel)).toEqual(["Lindenhof", LANG, "Mietverhältnisse", null]);
    expect(g[2].kopf).toBeNull();
  });
  it("verliert keinen Eintrag und keinen Wert", () => {
    const alle: OrtsOption[] = [{ wert: "", text: "alle" }, ...optionen];
    expect(waehlbare(gruppiere(alle)).map((x) => x.wert).sort()).toEqual(alle.map((x) => x.wert).sort());
  });
});

describe("sucheOrte", () => {
  const g = gruppiere([{ wert: "", text: "Alle Objekte" }, ...optionen]);
  const werte = (s: string) => waehlbare(sucheOrte(g, s)).map((x) => x.wert);
  it("leer: alles", () => expect(werte("  ")).toHaveLength(6));
  it("Einheit: Treffer samt Überschrift", () => expect(werte("2514")).toEqual(["wohnobjekt:o2", "wohnung:w2514"]));
  it("Wohnobjekt: alle seine Einheiten; Umlaute und Groß-/Kleinschreibung egal", () => {
    expect(werte("guterbahnhof")).toEqual(["wohnobjekt:o2", "wohnung:w2514"]);
    expect(werte("LINDEN")).toEqual(["wohnobjekt:o1", "wohnung:w2", "wohnung:w10"]);
  });
  it("mehrere Wörter über Objekt und Einheit hinweg", () => expect(werte("linden 10")).toEqual(["wohnobjekt:o1", "wohnung:w10"]));
  it("nichts gefunden", () => expect(werte("xyz")).toEqual([]));
});
