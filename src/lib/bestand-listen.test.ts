import { describe, expect, it } from "vitest";
import { leseMieterParameter, mietverhaeltnisseFuerListe, zaehleStatus, type MietverhaeltnisZeile } from "./mieter-liste";
import { leseWohnungsParameter, wohnungenFuerListe, wohnungsSummen, type WohnungsZeile } from "./wohnungs-liste";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const heute = d("2026-12-20");

describe("Wohnungsliste", () => {
  const objektA = { id: "a", name: "Lindenhof" };
  const objektB = { id: "b", name: "Am Älterbach" };
  const w = (
    id: string,
    objekt: typeof objektA,
    bezeichnung: string,
    qm: number | null,
    mieter: string[] | null,
    art: WohnungsZeile["art"] = "WOHNUNG",
    selbst = false,
  ): WohnungsZeile => ({
    id,
    art,
    bezeichnung,
    nutzung: mieter ? "vermietet" : selbst ? "selbst" : "leer",
    selbstSeit: selbst ? d("2025-01-01") : null,
    lage: null,
    wohnflaecheQm: qm,
    wohnobjekt: objekt,
    aktuell: mieter ? { id: `mv-${id}`, mieter } : null,
    naechstes: null,
  });
  const liste = [
    w("1", objektA, "W10", 80, ["Özdemir"]),
    w("2", objektA, "W2", 55.5, null),
    w("3", objektB, "EG links", null, ["Bäcker", "Zahn"]),
    w("4", objektB, "OG", 72.25, ["Abel"]),
  ];
  const mitHaus = [...liste, w("5", objektB, "Haus", 140, null, "HAUS", true), w("6", objektB, "Garage", null, null, "STELLPLATZ")];
  const ids = (l: WohnungsZeile[]) => l.map((x) => x.id);

  it("liest Parameter, Ungültiges → Standard", () => {
    expect(leseWohnungsParameter({})).toEqual({ objekt: "", art: "", belegung: "alle", sortierung: { spalte: "objekt", richtung: "auf" } });
    expect(leseWohnungsParameter({ belegung: "leer", sort: "-flaeche", objekt: "a" })).toEqual({
      objekt: "a",
      art: "",
      belegung: "leer",
      sortierung: { spalte: "flaeche", richtung: "ab" },
    });
    expect(leseWohnungsParameter({ belegung: "irgendwas", sort: "miete" })).toMatchObject({ belegung: "alle", sortierung: { spalte: "objekt" } });
  });

  it("Standard: nach Wohnobjekt (Umlaut wie Grundbuchstabe), dann Bezeichnung numerisch", () => {
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({})))).toEqual(["3", "4", "2", "1"]);
  });

  it("Filter Wohnobjekt und vermietet/leer", () => {
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ objekt: "a" })))).toEqual(["2", "1"]);
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ belegung: "leer" })))).toEqual(["2"]);
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ belegung: "vermietet", objekt: "b" })))).toEqual(["3", "4"]);
  });

  it("Filter Art und Nutzung (selbst genutzt getrennt von leer)", () => {
    expect(ids(wohnungenFuerListe(mitHaus, leseWohnungsParameter({ art: "HAUS" })))).toEqual(["5"]);
    expect(ids(wohnungenFuerListe(mitHaus, leseWohnungsParameter({ belegung: "selbst" })))).toEqual(["5"]);
    expect(ids(wohnungenFuerListe(mitHaus, leseWohnungsParameter({ belegung: "leer" })))).toEqual(["6", "2"]);
    expect(leseWohnungsParameter({ art: "GEWERBE" }).art).toBe("");
    expect(wohnungsSummen(mitHaus)).toMatchObject({ anzahl: 6, vermietet: 3, selbst: 1, leer: 2 });
  });

  it("Sortierung Fläche (ohne Angabe zuletzt), Mieter (leer zuletzt), Bezeichnung", () => {
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ sort: "flaeche" })))).toEqual(["2", "4", "1", "3"]);
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ sort: "-flaeche" })))).toEqual(["1", "4", "2", "3"]);
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ sort: "mieter" })))).toEqual(["4", "3", "1", "2"]);
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ sort: "-mieter" })))).toEqual(["1", "3", "4", "2"]);
    expect(ids(wohnungenFuerListe(liste, leseWohnungsParameter({ sort: "bezeichnung" })))).toEqual(["3", "4", "2", "1"]);
  });

  it("Summen: Anzahl, vermietet, leer, Fläche (ohne Angabe gezählt)", () => {
    expect(wohnungsSummen(liste)).toEqual({ anzahl: 4, vermietet: 3, selbst: 0, leer: 1, flaecheQm: 207.75, ohneFlaeche: 1 });
    expect(wohnungsSummen([])).toEqual({ anzahl: 0, vermietet: 0, selbst: 0, leer: 0, flaecheQm: 0, ohneFlaeche: 0 });
  });
});

describe("Mieterliste", () => {
  const wohnung = (objekt: string, bezeichnung: string) => ({ id: `${objekt}-${bezeichnung}`, bezeichnung, wohnobjekt: { id: objekt, name: objekt === "a" ? "Lindenhof" : "Am Älterbach" } });
  const mv = (id: string, beginn: string, ende: string | null, w: ReturnType<typeof wohnung>, ...namen: string[]): MietverhaeltnisZeile => ({
    id,
    beginn: d(beginn),
    ende: ende ? d(ende) : null,
    wohnung: w,
    mieter: namen.map((name) => ({ name })),
  });
  const w1 = wohnung("a", "W1");
  const w2 = wohnung("b", "W2");
  const liste = [
    mv("laufend", "2022-01-01", null, w1, "Jürgen Özdemir", "Anna Özdemir"),
    mv("frueher", "2018-04-01", "2021-12-31", w1, "Ülrike Bäcker"),
    mv("kuenftig", "2027-02-01", null, w2, "Zora Abel"),
    mv("endetHeute", "2020-01-01", "2026-12-20", w2, "Mia Müller"),
  ];
  const ids = (l: { id: string }[]) => l.map((x) => x.id);

  it("liest Parameter; Standard: aktuell, nach Mieter", () => {
    expect(leseMieterParameter({})).toEqual({ status: "aktuell", objekt: "", name: "", sortierung: { spalte: "mieter", richtung: "auf" }, konto: "alle" });
    expect(leseMieterParameter({ status: "alle", sort: "-beginn", name: " müll " })).toMatchObject({ status: "alle", name: "müll", sortierung: { spalte: "beginn", richtung: "ab" } });
    expect(leseMieterParameter({ status: "ehemalig", sort: "kaltmiete" })).toMatchObject({ status: "aktuell", sortierung: { spalte: "mieter" } });
  });

  it("Status je Zeile; Ende heute zählt als aktuell", () => {
    const alle = mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "alle" }), heute);
    expect(Object.fromEntries(alle.map((x) => [x.id, x.status]))).toEqual({
      laufend: "aktuell",
      frueher: "frueher",
      kuenftig: "kuenftig",
      endetHeute: "aktuell",
    });
    expect(zaehleStatus(liste, heute)).toEqual({ aktuell: 2, frueher: 1, kuenftig: 1 });
  });

  it("Filter Status, Wohnobjekt und Name (ohne Umlaut-Unterschied)", () => {
    expect(ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({}), heute))).toEqual(["endetHeute", "laufend"]);
    expect(ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "frueher" }), heute))).toEqual(["frueher"]);
    expect(ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "kuenftig" }), heute))).toEqual(["kuenftig"]);
    expect(ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "alle", objekt: "b" }), heute))).toEqual(["kuenftig", "endetHeute"]);
    expect(ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "alle", name: "ozdem" }), heute))).toEqual(["laufend"]);
    expect(ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "alle", name: "ANNA" }), heute))).toEqual(["laufend"]);
  });

  it("Sortierung nach Mieter (Nachname, deutsch), Wohnung, Beginn", () => {
    const alle = (sort: string) => ids(mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "alle", sort }), heute));
    expect(alle("mieter")).toEqual(["kuenftig", "frueher", "endetHeute", "laufend"]);
    expect(alle("-mieter")).toEqual(["laufend", "endetHeute", "frueher", "kuenftig"]);
    expect(alle("wohnung")).toEqual(["endetHeute", "kuenftig", "frueher", "laufend"]);
    expect(alle("beginn")).toEqual(["frueher", "endetHeute", "laufend", "kuenftig"]);
    expect(alle("-beginn")).toEqual(["kuenftig", "laufend", "endetHeute", "frueher"]);
  });
});
