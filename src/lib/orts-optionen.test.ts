import { describe, expect, it } from "vitest";
import { ersterTreffer, gruppiere, kurzname, ortsOptionen, sucheOrte, unterUeberschrift, waehlbare, type OrtsOption } from "./orts-optionen";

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

describe("Mietverhältnisse unter ihrer Einheit", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  const mv = (id: string, wohnungId: string, name: string, beginn: string, ende?: string) => ({ id, wohnungId, beginn: d(beginn), ende: ende ? d(ende) : null, mieter: [{ name }] });
  const mvs = [
    mv("alt1", "w2", "Anton Alt", "2015-01-01", "2018-12-31"),
    mv("kuenftig", "w2", "Kurt Künftig", "2027-03-01"),
    mv("alt2", "w2", "Berta Bald", "2019-01-01", "2023-06-30"),
    mv("laeuft", "w2", "Erika Muster", "2023-07-01", "2027-02-28"),
    mv("zehn", "w10", "Zoe Zehn", "2020-01-01"),
    mv("fremd", "w-fehlt", "Ohne Einheit", "2020-01-01"),
  ];
  const liste = ortsOptionen({ objekte, wohnungen, mvs }, { objektWert: (id) => `wohnobjekt:${id}`, stichtag: d("2026-12-29") });
  const g = gruppiere(liste);

  it("laufendes zuerst, dann künftige, frühere zuletzt; keines geht verloren", () => {
    expect(liste.map((x) => x.wert)).toEqual([
      "wohnobjekt:o1",
      "wohnung:w2",
      "mietverhaeltnis:laeuft",
      "mietverhaeltnis:kuenftig",
      "mietverhaeltnis:alt2",
      "mietverhaeltnis:alt1",
      "wohnung:w10",
      "mietverhaeltnis:zehn",
      "wohnobjekt:o2",
      "wohnung:w2514",
      "mietverhaeltnis:fremd",
    ]);
    expect(g.at(-1)?.titel).toBe("Mietverhältnisse");
  });
  it("nennt Zeitraum und Einheit, der volle Text auch das Haus", () => {
    const [laeuft, kuenftig, alt] = [2, 3, 4].map((i) => liste[i]!);
    expect(laeuft.ort).toMatchObject({ kurz: "Erika Muster", zusatz: "läuft seit 01.07.2023 bis 28.02.2027", unter: { wert: "wohnung:w2", kurz: "WE 2" } });
    expect(kuenftig.ort?.zusatz).toBe("künftig: ab 01.03.2027");
    expect(alt.ort?.zusatz).toBe("früher: 01.01.2019 bis 30.06.2023");
    expect(laeuft.text).toBe("Lindenhof · WE 2 · Erika Muster (läuft seit 01.07.2023 bis 28.02.2027)");
  });
  it("am letzten Tag läuft es noch", () => {
    const o = ortsOptionen({ objekte, wohnungen, mvs }, { stichtag: d("2023-06-30") });
    expect(o.find((x) => x.wert === "mietverhaeltnis:alt2")?.ort?.zusatz).toContain("läuft seit");
  });
  it("Suche nach dem Mieter: Treffer mit Einheit und Haus darüber, Eingabe nimmt den Mieter", () => {
    const t = sucheOrte(g, "muster");
    expect(waehlbare(t).map((x) => x.wert)).toEqual(["wohnobjekt:o1", "wohnung:w2", "mietverhaeltnis:laeuft"]);
    expect(ersterTreffer(t, "muster")?.wert).toBe("mietverhaeltnis:laeuft");
    expect(ersterTreffer(sucheOrte(g, "WE 2 künftig"), "WE 2 künftig")?.wert).toBe("mietverhaeltnis:kuenftig");
  });
  it("Suche nach der Einheit: Eingabe nimmt die Einheit, nicht ihren Mieter", () => {
    expect(ersterTreffer(sucheOrte(g, "we 10"), "we 10")?.wert).toBe("wohnung:w10");
    expect(ersterTreffer(sucheOrte(g, "2514"), "2514")?.wert).toBe("wohnung:w2514");
    expect(ersterTreffer(sucheOrte(g, "lindenhof"), "lindenhof")?.wert).toBe("wohnobjekt:o1");
    expect(ersterTreffer(sucheOrte(g, "xyz"), "xyz")).toBeUndefined();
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
