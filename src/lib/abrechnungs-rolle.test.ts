import { describe, expect, it } from "vitest";
import { MELDUNG_ROLLE, nachRolleSortiert, rolleErlaubt, rolleNachAenderung } from "./abrechnungs-rolle";

describe("Rolle in der Abrechnung", () => {
  it("nur an Dokumenten einer Abrechnung erlaubt", () => {
    expect(rolleErlaubt("abrechnung")).toBe(true);
    for (const art of ["wohnobjekt", "wohnung", "mietverhaeltnis", null, undefined]) expect(rolleErlaubt(art)).toBe(false);
  });

  it("an der Abrechnung: Eingabe gilt, ohne Eingabe bleibt der alte Wert, leer entfernt", () => {
    expect(rolleNachAenderung("BELEG", "HAUSGELDABRECHNUNG", "abrechnung", false)).toEqual({ ok: true, rolle: "BELEG" });
    expect(rolleNachAenderung(undefined, "HAUSGELDABRECHNUNG", "abrechnung", false)).toEqual({ ok: true, rolle: "HAUSGELDABRECHNUNG" });
    expect(rolleNachAenderung(null, "HAUSGELDABRECHNUNG", "abrechnung", false)).toEqual({ ok: true, rolle: null });
    // an eine andere Abrechnung umgehängt: Rolle bleibt
    expect(rolleNachAenderung(undefined, "BELEG", "abrechnung", true)).toEqual({ ok: true, rolle: "BELEG" });
  });

  it("Umhängen an einen Ort ohne Abrechnung entfernt die Rolle, auch wenn sie mitgeschickt wird", () => {
    expect(rolleNachAenderung("HEIZKOSTENABRECHNUNG", "HEIZKOSTENABRECHNUNG", "wohnung", true)).toEqual({ ok: true, rolle: null });
    expect(rolleNachAenderung(undefined, "BELEG", "mietverhaeltnis", true)).toEqual({ ok: true, rolle: null });
  });

  it("Rolle an einem Dokument ohne Abrechnung ist ein Fehler", () => {
    expect(rolleNachAenderung("BELEG", null, "wohnung", false)).toEqual({ ok: false, meldung: MELDUNG_ROLLE });
    expect(rolleNachAenderung(null, null, "wohnung", false)).toEqual({ ok: true, rolle: null });
  });

  it("sortiert nach Rolle, ohne Rolle zuletzt, sonst stabil", () => {
    const liste = [
      { id: "a", abrechnungsRolle: null },
      { id: "b", abrechnungsRolle: "BELEG" },
      { id: "c", abrechnungsRolle: "HEIZKOSTENABRECHNUNG" },
      { id: "d", abrechnungsRolle: "HAUSGELDABRECHNUNG" },
      { id: "e", abrechnungsRolle: "BELEG" },
    ];
    expect(nachRolleSortiert(liste).map((d) => d.id)).toEqual(["d", "c", "b", "e", "a"]);
  });
});
