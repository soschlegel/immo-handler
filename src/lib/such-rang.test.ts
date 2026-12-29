import { describe, expect, it } from "vitest";
import { funktionenZuerst, namensStufe, nurGenannte, ordneGruppen, ordneZiele } from "./such-rang";

const ziel = (quelle: string, titel: string, mehr: { rang?: number; link?: string; nachrangig?: boolean } = {}) => ({ quelle, titel, rang: 0, link: `/${quelle}/${titel}`, ...mehr });

describe("namensStufe", () => {
  it.each([
    ["WE 1", "WE 1", 4],
    ["WE 1", "we1", 4],
    ["Lindenhof WE 1", "WE 1", 3],
    ["WE 12", "WE 1", 2],
    ["Elif Demir", "Demir", 3],
    ["Elif Demir", "demir elif", 3],
    ["Demirci", "Demir", 2],
    ["Jürgen Größmann", "groessm", 2],
    ["Café am Markt", "cafe", 3],
    ["Gartenhaus", "haus", 1],
    ["WE 2", "WE 1", 0],
    ["", "WE 1", 0],
    ["WE 1", "!!", 0],
  ])("%s zu %s: %i", (name, eingabe, stufe) => expect(namensStufe(name, eingabe)).toBe(stufe));
});

describe("ordneGruppen", () => {
  const gruppe = (quelle: string, ...titel: string[]) => ({ quelle, treffer: titel.map((t) => ({ titel: t })) });
  const namen = (g: { quelle: string }[]) => g.map((x) => x.quelle);

  it("Ziele stehen vor Dokumenten und E-Mails", () => {
    expect(namen(ordneGruppen("WE 1", [gruppe("dokumente", "WE 1"), gruppe("emails", "WE 1"), gruppe("wohnungen", "WE 1"), gruppe("mieter", "Erika Muster")]))).toEqual(["wohnungen", "mieter", "dokumente", "emails"]);
  });
  it("der bessere Name entscheidet unter den Zielen, sonst die feste Reihenfolge", () => {
    expect(namen(ordneGruppen("Demir", [gruppe("wohnungen", "Demirhaus 2"), gruppe("mieter", "Elif Demir"), gruppe("kontakte", "Demir")]))).toEqual(["kontakte", "mieter", "wohnungen"]);
    expect(namen(ordneGruppen("Lindenhof", [gruppe("wohnungen", "WE 1"), gruppe("wohnobjekte", "Lindenhof")]))).toEqual(["wohnobjekte", "wohnungen"]);
    expect(namen(ordneGruppen("x", [gruppe("kontakte", "A"), gruppe("wohnungen", "B")]))).toEqual(["wohnungen", "kontakte"]);
  });
  it("Texte behalten ihre Reihenfolge", () => {
    expect(namen(ordneGruppen("Haus", [gruppe("dokumente", "A"), gruppe("abrechnungen", "Haus"), gruppe("wissen", "Haus")]))).toEqual(["dokumente", "abrechnungen", "wissen"]);
  });
});

describe("ordneZiele", () => {
  it("genauer Name zuerst, Beendetes und Kandidaten danach, je Adresse einmal, höchstens so viele wie verlangt", () => {
    const liste = ordneZiele(
      "WE 1",
      [
        ziel("wohnungen", "WE 11", { rang: 5 }),
        ziel("wohnungen", "WE 1", { link: "/wohnungen/kandidat", nachrangig: true }),
        ziel("wohnungen", "WE 1", { link: "/wohnungen/bestand" }),
        ziel("mieter", "Erika Muster", { link: "/mietverhaeltnisse/1" }),
        ziel("mieter", "Max Muster", { link: "/mietverhaeltnisse/1" }),
      ],
      4,
    );
    expect(liste.map((t) => t.link)).toEqual(["/wohnungen/bestand", "/wohnungen/kandidat", "/wohnungen/WE 11", "/mietverhaeltnisse/1"]);
  });
});

describe("nurGenannte", () => {
  it("lässt nur weg, wenn etwas den Namen trägt", () => {
    const liste = [ziel("wohnungen", "WE 1"), ziel("wohnungen", "WE 2")];
    expect(nurGenannte("WE 1", liste).map((t) => t.titel)).toEqual(["WE 1"]);
    expect(nurGenannte("Lindenhof", liste)).toHaveLength(2);
  });
});

describe("funktionenZuerst", () => {
  it("nur bei guter Funktion und wenn nichts genau so heißt", () => {
    expect(funktionenZuerst("Schlüssel", [ziel("kontakte", "Schlüssel-Notdienst Meier"), ziel("wohnobjekte", "Schlüsselhof")], true)).toBe(true);
    expect(funktionenZuerst("Schlüssel", [ziel("mieter", "Anna Schlüssel")], true)).toBe(false);
    expect(funktionenZuerst("Schlüssel", [ziel("kontakte", "Schlüssel")], true)).toBe(false);
    expect(funktionenZuerst("Schlüssel", [], false)).toBe(false);
  });
});
