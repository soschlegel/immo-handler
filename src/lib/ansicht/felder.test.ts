import { describe, expect, it } from "vitest";
import { teileFelder, versteckterWert } from "./felder";

const namen = (x: { name: string }[]) => x.map((f) => f.name);

describe("Formularfelder je Ansicht", () => {
  const felder = [
    { name: "titel", pflicht: true, abschnitt: "Titel" },
    { name: "link", bereich: "mietverhaeltnisse" as const, abschnitt: "Weiteres" },
    { name: "notiz" },
    { name: "ab", bereich: "selbstnutzung" as const },
  ];

  it("blendet nur aus, was die Ansicht nicht zeigt, und verliert keine Überschrift", () => {
    expect(teileFelder(felder, "BEIDES")).toEqual({ sichtbar: felder, versteckt: [] });
    const e = teileFelder(felder, "EIGENHEIM");
    expect([namen(e.sichtbar), namen(e.versteckt)]).toEqual([["titel", "notiz", "ab"], ["link"]]);
    expect(e.sichtbar[1]).toMatchObject({ abschnitt: "Weiteres" });
    expect(namen(teileFelder(felder, "VERMIETUNG").versteckt)).toEqual(["ab"]);
  });

  it("Pflichtfelder, Datei-Felder und Felder, von denen andere abhängen, bleiben sichtbar", () => {
    const b = "mietverhaeltnisse" as const;
    const f = [{ name: "p", pflicht: true, bereich: b }, { name: "d", typ: "datei", bereich: b }, { name: "s", bereich: b }, { name: "x", nurWenn: { feld: "s", werte: ["ja"] } }];
    expect(namen(teileFelder(f, "EIGENHEIM").sichtbar)).toEqual(["p", "d", "s", "x"]);
  });

  it("schickt den gespeicherten Wert mit", () => {
    expect([versteckterWert({}, "https://example.org"), versteckterWert({}, undefined), versteckterWert({ typ: "schalter" }, "ja"), versteckterWert({ typ: "schalter" }, undefined)]).toEqual(["https://example.org", "", "ja", "nein"]);
  });
});
