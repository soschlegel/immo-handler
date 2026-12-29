import { describe, expect, it } from "vitest";
import { schlageOrteVor } from "./vorschlag";
import type { ZuordnungsDaten } from "./zuordnung";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const leer = { hausverwaltungId: null, wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null };
const daten: ZuordnungsDaten = {
  eigeneAdressen: ["ich@example.com"],
  regeln: [{ ...leer, muster: "@regel.example", wohnungId: "w-regel" }],
  mieter: [
    { email: "erika@example.com", mietverhaeltnisId: "mv-alt", beginn: d("2020-01-01"), ende: d("2022-12-31") },
    { email: "erika@example.com", mietverhaeltnisId: "mv-neu", beginn: d("2024-01-01"), ende: null },
    { email: "frueher@example.com", mietverhaeltnisId: "mv-frueher", beginn: d("2015-01-01"), ende: d("2018-12-31") },
  ],
  kontakte: [
    { id: "k-1", email: "meister@example.com", wohnobjektIds: ["o-1"], mietverhaeltnisId: null },
    { id: "k-2", email: "elektro@example.com", wohnobjektIds: ["o-1", "o-2"], mietverhaeltnisId: null },
    { id: "k-3", email: "allgemein@example.com", wohnobjektIds: [], mietverhaeltnisId: null },
  ],
  hausverwaltungen: [
    { id: "hv-1", email: "hv@example.com", wohnobjektIds: ["o-1", "o-3"] },
    { id: "hv-2", email: "gross@example.com", wohnobjektIds: ["a", "b", "c", "d", "e"] },
  ],
};
const mail = (von: string, datum = "2025-06-01", an = ["ich@example.com"]) => ({ vonAdresse: von, an, cc: [], datum: d(datum) });
const orte = (m: ReturnType<typeof mail>) => schlageOrteVor(m, daten).map((v) => `${v.ort.art}:${v.ort.id}`);

describe("Vorschlag aus dem Absender", () => {
  it("Mieter: das am Tag der Mail laufende Mietverhältnis, sonst das jüngste, auch ein früheres", () => {
    expect(schlageOrteVor(mail("Erika@example.com"), daten)).toEqual([{ ort: { art: "mietverhaeltnis", id: "mv-neu" }, grund: "Absender ist als Mieter hinterlegt" }]);
    expect(orte(mail("erika@example.com", "2021-05-01"))).toEqual(["mietverhaeltnis:mv-alt"]);
    expect(orte(mail("frueher@example.com"))).toEqual(["mietverhaeltnis:mv-frueher"]);
  });
  it("Hausverwaltung und Kontakt mit mehreren Wohnobjekten: alle zur Wahl; zu viele stehen nur in der Liste", () => {
    expect(orte(mail("hv@example.com"))).toEqual(["wohnobjekt:o-1", "wohnobjekt:o-3"]);
    expect(orte(mail("elektro@example.com"))).toEqual(["wohnobjekt:o-1", "wohnobjekt:o-2"]);
    expect(orte(mail("gross@example.com"))).toEqual([]);
  });
  it("Kontakt mit einem Ort, allgemeiner Kontakt und Unbekannte", () => {
    expect(orte(mail("meister@example.com"))).toEqual(["wohnobjekt:o-1"]);
    expect(orte(mail("allgemein@example.com"))).toEqual([]);
    expect(orte(mail("fremd@example.com"))).toEqual([]);
  });
  it("eigene Regel und selbst geschriebene Mail nennen den richtigen Grund", () => {
    expect(schlageOrteVor(mail("x@regel.example"), daten)[0]).toEqual({ ort: { art: "wohnung", id: "w-regel" }, grund: "Regel für diesen Absender" });
    expect(schlageOrteVor(mail("ich@example.com", "2025-01-01", ["erika@example.com"]), daten)[0]?.grund).toBe("Empfänger ist als Mieter hinterlegt");
  });
});
