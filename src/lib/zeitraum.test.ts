import { describe, expect, it } from "vitest";
import { leseDatum } from "./datum";
import { aktuelles, endeVorBeginn, findeUeberschneidung, istAktuell, mietStatus, ueberschneiden, zeitstrahl } from "./zeitraum";

const d = (s: string) => leseDatum(s)!;
const z = (beginn: string, ende: string | null, id = beginn) => ({ id, beginn: d(beginn), ende: ende ? d(ende) : null });

describe("ueberschneiden", () => {
  it("getrennte Zeiträume überschneiden sich nicht", () => {
    expect(ueberschneiden(z("2020-01-01", "2020-12-31"), z("2021-01-01", null))).toBe(false);
    expect(ueberschneiden(z("2021-01-01", null), z("2020-01-01", "2020-12-31"))).toBe(false);
  });
  it("gleicher Tag an der Grenze zählt als Überschneidung", () => {
    expect(ueberschneiden(z("2020-01-01", "2020-12-31"), z("2020-12-31", "2021-06-30"))).toBe(true);
  });
  it("offenes Ende gilt als unbegrenzt", () => {
    expect(ueberschneiden(z("2020-01-01", null), z("2030-01-01", "2030-02-01"))).toBe(true);
    expect(ueberschneiden(z("2020-01-01", null), z("2010-01-01", null))).toBe(true);
    expect(ueberschneiden(z("2020-01-01", null), z("2010-01-01", "2019-12-31"))).toBe(false);
  });
  it("enthaltener Zeitraum", () => {
    expect(ueberschneiden(z("2020-01-01", "2020-12-31"), z("2020-03-01", "2020-03-02"))).toBe(true);
  });
  it("eintägige Zeiträume", () => {
    expect(ueberschneiden(z("2020-01-01", "2020-01-01"), z("2020-01-01", "2020-01-01"))).toBe(true);
    expect(ueberschneiden(z("2020-01-01", "2020-01-01"), z("2020-01-02", "2020-01-02"))).toBe(false);
  });
});

describe("endeVorBeginn", () => {
  it("prüft die Reihenfolge", () => {
    expect(endeVorBeginn(z("2020-01-02", "2020-01-01"))).toBe(true);
    expect(endeVorBeginn(z("2020-01-01", "2020-01-01"))).toBe(false);
    expect(endeVorBeginn(z("2020-01-01", null))).toBe(false);
  });
});

describe("findeUeberschneidung", () => {
  const liste = [z("2019-01-01", "2019-12-31", "a"), z("2021-01-01", null, "b")];
  it("findet den Treffer und lässt das eigene aus", () => {
    expect(findeUeberschneidung(liste, z("2019-06-01", "2020-06-01"))?.id).toBe("a");
    expect(findeUeberschneidung(liste, z("2020-01-01", "2020-12-31"))).toBeNull();
    expect(findeUeberschneidung(liste, z("2020-06-01", null))?.id).toBe("b");
    expect(findeUeberschneidung(liste, z("2021-01-01", null), "b")).toBeNull();
  });
});

describe("istAktuell", () => {
  const heute = d("2025-06-15");
  it.each([
    ["2025-06-15", null, true],
    ["2025-06-16", null, false],
    ["2020-01-01", "2025-06-15", true],
    ["2020-01-01", "2025-06-14", false],
    ["2020-01-01", null, true],
  ] as const)("Beginn %s, Ende %s → %s", (beginn, ende, erwartet) => {
    expect(istAktuell(z(beginn, ende), heute)).toBe(erwartet);
  });
  it("aktuelles sucht das passende Element", () => {
    expect(aktuelles([z("2020-01-01", "2020-12-31", "alt"), z("2025-01-01", null, "neu")], heute)?.id).toBe("neu");
    expect(aktuelles([z("2020-01-01", "2020-12-31")], heute)).toBeNull();
  });
});

describe("mietStatus", () => {
  const heute = d("2025-06-15");
  it.each([
    ["2025-06-15", null, "aktuell"],
    ["2020-01-01", "2025-06-15", "aktuell"],
    ["2020-01-01", "2025-06-14", "frueher"],
    ["2025-06-16", null, "kuenftig"],
    ["2025-07-01", "2026-06-30", "kuenftig"],
  ] as const)("Beginn %s, Ende %s → %s", (beginn, ende, erwartet) => {
    expect(mietStatus(z(beginn, ende), heute)).toBe(erwartet);
  });
});

describe("zeitstrahl", () => {
  const heute = d("2025-06-15");
  it("neuestes oben, Leerstand zwischen zwei Mietverhältnissen", () => {
    const s = zeitstrahl([z("2020-01-01", "2022-03-31", "a"), z("2022-06-01", null, "b")], heute);
    expect(s.map((e) => e.art)).toEqual(["miete", "leerstand", "miete"]);
    const leer = s[1] as { von: Date; bis: Date };
    expect(leer.von.toISOString().slice(0, 10)).toBe("2022-04-01");
    expect(leer.bis.toISOString().slice(0, 10)).toBe("2022-05-31");
  });
  it("kein Leerstand bei direktem Anschluss", () => {
    const s = zeitstrahl([z("2022-04-01", null, "b"), z("2020-01-01", "2022-03-31", "a")], heute);
    expect(s.map((e) => e.art)).toEqual(["miete", "miete"]);
  });
  it("offener Leerstand nach dem letzten beendeten Mietverhältnis", () => {
    const s = zeitstrahl([z("2020-01-01", "2024-12-31")], heute);
    expect(s[0]).toMatchObject({ art: "leerstand", bis: null });
  });
  it("leer bleibt leer", () => {
    expect(zeitstrahl([], heute)).toEqual([]);
  });
});
