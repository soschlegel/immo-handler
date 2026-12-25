import { describe, expect, it } from "vitest";
import { KONTAKT_ROLLEN } from "@/lib/kontakt-rolle";
import { SCHADEN_KATEGORIEN } from "@/lib/schaeden/arten";
import { ADRESS_ARTEN, ART_GRUPPEN, leseArten, stelleAdressbuchZusammen, type AdressZeile } from "./adressbuch";
import { dublettenGruende, findeDubletten } from "./dubletten";
import { GEWERKE, gewerkeText, gewerkPasst, hatGewerke, sortiereHandwerker, type HandwerkerAngebot } from "./gewerk";
import { telefonHref, telefonSchluessel, telefonZiffern } from "./telefon";

describe("Telefonnummern", () => {
  it("Inlandsform aus jeder Schreibweise", () => {
    for (const n of ["0171 555-0100", "+49 171 5550100", "0049 (0)171/5550100", "+49 (0) 171 555 01 00".replace("(0) ", "(0)")]) expect(telefonZiffern(n), n).toBe("01715550100");
    expect(telefonZiffern("+43 1 5550100")).toBe("004315550100");
    expect(telefonSchluessel("-12")).toBeNull();
    expect(telefonSchluessel(null)).toBeNull();
    expect(telefonHref("+49 (0)171 555")).toBe("tel:+49171555");
  });
});

describe("Dubletten", () => {
  const k = (x: object) => ({ name: null, firma: null, email: null, telefon: null, mobil: null, ...x });
  it("gleiche E-Mail, Nummer über Kreuz (Telefon/Mobil) oder Name mit Firma", () => {
    expect(dublettenGruende(k({ email: "A@example.com" }), k({ email: "a@example.com" }))).toEqual(["email"]);
    expect(dublettenGruende(k({ telefon: "0171 5550100" }), k({ mobil: "+49 171 5550100" }))).toEqual(["telefon"]);
    expect(dublettenGruende(k({ name: "Jörg  Maier", firma: "Dach AG" }), k({ name: "jorg maier", firma: "DACH AG" }))).toEqual(["name"]);
    expect(dublettenGruende(k({ firma: "Dach AG" }), k({ firma: "Dach AG", name: "" }))).toEqual(["name"]);
  });
  it("Gegenbeispiele: gleicher Name bei anderer Firma, gleiche Durchwahl, lauter leere Felder", () => {
    expect(dublettenGruende(k({ name: "Maier", firma: "A" }), k({ name: "Maier", firma: "B" }))).toEqual([]);
    expect(dublettenGruende(k({ name: "Maier" }), k({ name: "Maier", firma: "B" }))).toEqual([]);
    expect(dublettenGruende(k({ telefon: "112" }), k({ telefon: "112" }))).toEqual([]);
    expect(dublettenGruende(k({}), k({}))).toEqual([]);
  });
  it("die meisten Übereinstimmungen zuerst", () => {
    const a = k({ name: "X", email: "x@example.com" });
    const liste = [k({ name: "Y", email: "x@example.com" }), k({ name: "X", email: "x@example.com" }), k({ name: "Z" })];
    expect(findeDubletten(a, liste).map((t) => t.kontakt)).toEqual([liste[1], liste[0]]);
  });
});

describe("Handwerker zum Schaden", () => {
  const h = (id: string, x: Partial<HandwerkerAngebot> = {}): HandwerkerAngebot => ({ id, name: id, firma: null, rolle: "HANDWERKER", gewerke: [], bevorzugt: false, amObjekt: true, ...x });
  it("bevorzugt mit passendem Gewerk am Objekt, dann übrige am Objekt, dann allgemeine", () => {
    const elektro = { gewerke: ["ELEKTRO"] };
    const liste = [
      h("allgemein-ohne", { amObjekt: false }),
      h("allgemein-bevorzugt", { amObjekt: false, bevorzugt: true, ...elektro }),
      h("beirat", { rolle: "VERWALTUNGSBEIRAT" }),
      h("maler", { gewerke: ["MALER"], bevorzugt: true }),
      h("hausmeister", { rolle: "HAUSMEISTER" }),
      h("passend", elektro),
      h("erster", { bevorzugt: true, ...elektro }),
    ];
    expect(sortiereHandwerker(liste, "ELEKTRO").map((k) => k.id)).toEqual(["erster", "passend", "maler", "hausmeister", "beirat", "allgemein-bevorzugt", "allgemein-ohne"]);
    // „Sonstiges“ hat kein passendes Gewerk: Es zählen Ort und „bevorzugt“
    expect(sortiereHandwerker(liste, "SONSTIGES").map((k) => k.id).slice(0, 2)).toEqual(["erster", "maler"]);
    expect(liste[0]!.id).toBe("allgemein-ohne");
  });
  it("jede Kategorie außer „Sonstiges“ kennt ein Gewerk", () => {
    for (const k of SCHADEN_KATEGORIEN) expect(gewerkPasst(k, [...GEWERKE]), k).toBe(k !== "SONSTIGES");
    expect(gewerkPasst("WASSER", ["ELEKTRO"])).toBe(false);
    expect([hatGewerke("HANDWERKER"), hatGewerke("VERSORGER"), hatGewerke("HAUSMEISTER")]).toEqual([true, true, false]);
    expect(gewerkeText(["DACH", "ELEKTRO"])).toBe("Elektro, Dach");
  });
});

describe("Adressbuch zusammenstellen", () => {
  const z = (schluessel: string, x: Partial<AdressZeile>): AdressZeile => ({ schluessel, id: schluessel, art: "SONSTIGE", name: "", firma: null, bezeichnung: null, telefon: null, mobil: null, email: null, orte: [], allgemein: false, stand: null, gewerke: [], bevorzugt: false, href: "/", ...x });

  it("jede Art gehört zu genau einer Gruppe, auch jede Rolle der Kontakte", () => {
    const arten = ART_GRUPPEN.flatMap((g) => [...g.arten]);
    expect([...arten].sort()).toEqual([...ADRESS_ARTEN].sort());
    for (const r of KONTAKT_ROLLEN) expect(arten).toContain(r);
  });

  it("liest Gruppen und einzelne Arten, meldet Unbekanntes", () => {
    expect(leseArten(["angehoerige", "HANDWERKER, eigentuemer"])).toEqual({ arten: ["EIGENTUEMER", "HANDWERKER", "BUERGE", "BETREUER", "ANGEHOERIGE", "ANSPRECHPARTNER"], unbekannt: [] });
    expect(leseArten(["handwerker"]).arten).toEqual(["HAUSMEISTER", "HANDWERKER", "VERSORGER"]);
    expect(leseArten(["quatsch", ""])).toEqual({ arten: [], unbekannt: ["quatsch"] });
  });

  it("sortiert über die Quellen nach Nachname bzw. Firma, stabil bei gleichem Namen", () => {
    const { zeilen } = stelleAdressbuchZusammen([[z("b", { name: "Anna Zett" }), z("c", { firma: "Mitte GmbH" })], [z("a", { name: "Zoe Älter" }), z("d", { name: "Anna Zett", art: "MIETER", stand: "aktuell" })]], {});
    expect(zeilen.map((x) => x.schluessel)).toEqual(["a", "c", "d", "b"]);
  });

  it("frühere Mieter fehlen in der Vorgabe und werden nur gezählt, wenn sie sonst passen", () => {
    const quellen = [[z("m1", { name: "Alt", art: "MIETER", stand: "frueher" }), z("m2", { name: "Alt Zwei", art: "MIETER", stand: "frueher" }), z("k", { name: "Bürge", art: "BUERGE", stand: "frueher" })]];
    expect(stelleAdressbuchZusammen(quellen, {})).toMatchObject({ ausgeblendet: 2, zeilen: [{ schluessel: "k" }] });
    expect(stelleAdressbuchZusammen(quellen, { suche: "zwei" })).toMatchObject({ ausgeblendet: 1, zeilen: [] });
    expect(stelleAdressbuchZusammen(quellen, { arten: ["BUERGE"] }).ausgeblendet).toBe(0);
    expect(stelleAdressbuchZusammen(quellen, { fruehere: true }).zeilen).toHaveLength(3);
  });

  it("Suche: alle Wörter in beliebigen Feldern, Nummern in jeder Schreibweise, Gewerk", () => {
    const quellen = [[z("x", { name: "Jörg Müller", firma: "Dach & Co", telefon: "+49 221 555-0101", email: "jm@example.com", gewerke: ["DACH"] })]];
    for (const s of ["muller dach", "JM@example", "0221/5550101", "221 555", "dach"]) expect(stelleAdressbuchZusammen(quellen, { suche: s }).zeilen, s).toHaveLength(1);
    for (const s of ["muller maler", "0221 999"]) expect(stelleAdressbuchZusammen(quellen, { suche: s }).zeilen, s).toHaveLength(0);
  });

  it("20.000 Einträge mit Suche in weniger als einer Sekunde Rechenzeit", () => {
    const viele = Array.from({ length: 20_000 }, (_, i) => z(`k${i}`, { name: `Vorname${i % 97} Nachname${i}`, telefon: `0221 ${i}`, email: `p${i}@example.com` }));
    const start = process.cpuUsage();
    expect(stelleAdressbuchZusammen([viele], { suche: "nachname1" }).zeilen.length).toBeGreaterThan(1000);
    const { user, system } = process.cpuUsage(start);
    expect((user + system) / 1000).toBeLessThan(1000);
  });
});
