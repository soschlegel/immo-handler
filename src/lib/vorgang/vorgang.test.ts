import { describe, expect, it } from "vitest";
import { leseBezug, leseVorgang, OHNE_VORGANG, passtZumOrt, vorgangFelder, vorgangText, vorgangVon, type Lage } from "./vorgang";
import { schlageVorgangVor, type VorgangKandidat } from "./vorschlag";

const lage = (wohnobjektId: string, wohnungId: string | null = null, mietverhaeltnisId: string | null = null): Lage => ({ wohnobjektId, wohnungId, mietverhaeltnisId });

describe("Vorgang lesen und schreiben", () => {
  it("nimmt „art:id“ und lehnt anderes ab", () => {
    expect(leseVorgang("schaden:abc_1")).toEqual({ art: "schaden", id: "abc_1" });
    for (const x of ["", "schaden:", "schaden:a:b", "abrechnung:a", "mieter:a", "schaden:a b", null, 7]) expect(leseVorgang(x)).toBeNull();
    // Die Abrechnung ist Ort, aber Filter und Abschnitt kennen sie.
    expect(leseBezug("abrechnung:a")).toEqual({ art: "abrechnung", id: "a" });
  });
  it("setzt genau eine Spalte und liest sie zurück", () => {
    expect(vorgangFelder({ art: "kuendigung", id: "k" })).toEqual({ ...OHNE_VORGANG, kuendigungId: "k" });
    expect(vorgangVon(vorgangFelder({ art: "interessent", id: "i" }))).toEqual({ art: "interessent", id: "i" });
    expect(vorgangVon(vorgangFelder(null))).toBeNull();
  });
  it("nennt die Art nur einmal", () => {
    expect(vorgangText({ art: "schaden", titel: "Heizung tropft" })).toBe("Schaden: Heizung tropft");
    expect(vorgangText({ art: "neuvermietung", titel: "Neuvermietung WE 1" })).toBe("Neuvermietung WE 1");
  });
});

describe("passtZumOrt", () => {
  it.each([
    ["derselbe Ort", lage("o", "w"), lage("o", "w"), true],
    ["Eintrag am Objekt, Vorgang in der Einheit", lage("o"), lage("o", "w"), true],
    ["Eintrag am Mietverhältnis, Vorgang am Objekt", lage("o", "w", "m"), lage("o"), true],
    ["Eintrag an der Einheit, Kündigung darunter", lage("o", "w"), lage("o", "w", "m"), true],
    ["Kündigung eines anderen Mietverhältnisses", lage("o", "w", "m1"), lage("o", "w", "m2"), false],
    ["andere Einheit desselben Objekts", lage("o", "w1"), lage("o", "w2"), false],
    ["anderes Objekt", lage("o1"), lage("o2"), false],
  ])("%s", (_, a, b, erwartet) => expect(passtZumOrt(a, b)).toBe(erwartet));
});

describe("schlageVorgangVor", () => {
  const k = (art: VorgangKandidat["art"], id: string, titel: string, o: Partial<VorgangKandidat> = {}): VorgangKandidat => ({ art, id, titel, stand: "", offen: true, href: "", kennungen: [], ...o });
  it("nennt den einzigen offenen Schaden, bei zweien keinen", () => {
    expect(schlageVorgangVor([k("schaden", "a", "Tropft"), k("aufgabe", "b", "Zähler ablesen")], {})).toEqual([{ wert: "schaden:a", grund: "Einziger offener Schaden an diesem Ort" }]);
    expect(schlageVorgangVor([k("schaden", "a", "Tropft"), k("schaden", "c", "Riss")], {})).toEqual([]);
    expect(schlageVorgangVor([k("schaden", "a", "Tropft", { offen: false })], {})).toEqual([]);
  });
  it("Gespräch vor Kennung vor Schaden; jedes nur einmal", () => {
    const alle = [k("schaden", "a", "Tropft", { kennungen: ["RS-4711"] }), k("aufgabe", "b", "Heizung entlüften"), k("schaden", "alt", "Früher", { offen: false })];
    const v = schlageVorgangVor(alle, { gespraech: [{ vorgang: { art: "schaden", id: "alt" }, grund: "Gespräch" }], text: "AW: Schaden RS-4711 / Heizung entlüften!" });
    expect(v.map((x) => x.wert)).toEqual(["schaden:alt", "schaden:a", "aufgabe:b"]);
  });
  it("erkennt nur ganze Wörter und keine kurzen Titel", () => {
    const alle = [k("aufgabe", "a", "Bad"), k("schaden", "s", "Riss", { kennungen: ["RS-4711"] }), k("schaden", "t", "Rohr")];
    expect(schlageVorgangVor(alle, { text: "Bad, Nr. RS-47110" })).toEqual([]);
  });
  it("schlägt nichts vor, was der Ort nicht anbietet oder schon gilt", () => {
    expect(schlageVorgangVor([], { gespraech: [{ vorgang: { art: "schaden", id: "x" }, grund: "g" }] })).toEqual([]);
    expect(schlageVorgangVor([k("schaden", "a", "Tropft")], { bisher: { art: "schaden", id: "a" } })).toEqual([]);
  });
});
