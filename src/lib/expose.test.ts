import { describe, expect, it } from "vitest";
import {
  ausstattungsListe,
  eckdaten,
  energieausweisOrt,
  energieausweisZeilen,
  exposeDateiname,
  fehlendePflichtangaben,
  freieMerkmaleAusText,
  kennwertText,
  ordneFotos,
  pruefeRundgangUrl,
  titelbildVon,
  verschiebe,
} from "./expose";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Ausstattung", () => {
  it("feste Merkmale in fester Reihenfolge, dann freie", () => {
    expect(ausstattungsListe(["KELLER", "BALKON", "UNBEKANNT"], ["Dachboden", " "])).toEqual(["Balkon", "Keller", "Dachboden"]);
  });
  it("freie Merkmale aus Text: Zeilen, Spiegelstriche weg, Dubletten weg", () => {
    expect(freieMerkmaleAusText("- Dachboden\r\n\n• Dachboden\nKamin ")).toEqual(["Dachboden", "Kamin"]);
  });
});

describe("Energieausweis", () => {
  const voll = {
    liegtVor: true,
    art: "VERBRAUCH",
    kennwert: "112.5",
    energietraeger: "Gas",
    baujahr: 1994,
    effizienzklasse: "D",
    gueltigBis: d("2030-05-31"),
  };
  it("vollständig: nichts fehlt", () => {
    expect(fehlendePflichtangaben(voll, d("2026-12-20"))).toEqual([]);
  });
  it("ohne Angaben, mit Lücken, abgelaufen", () => {
    expect(fehlendePflichtangaben(null)).toHaveLength(1);
    expect(fehlendePflichtangaben({ ...voll, art: null, kennwert: null, effizienzklasse: null })).toHaveLength(3);
    expect(fehlendePflichtangaben({ ...voll, gueltigBis: d("2025-01-01") }, d("2026-12-20"))[0]).toContain("01.01.2025");
  });
  it("liegt nicht vor: keine Lücke, im Exposé ein Satz", () => {
    const nicht = { ...voll, liegtVor: false };
    expect(fehlendePflichtangaben(nicht)).toEqual([]);
    expect(energieausweisZeilen(nicht)).toEqual([["Energieausweis", "liegt noch nicht vor"]]);
  });
  it("Zeilen mit passender Bezeichnung des Kennwerts", () => {
    expect(energieausweisZeilen(voll)[1]).toEqual(["Endenergieverbrauch", "112,5 kWh/(m²·a)"]);
    expect(energieausweisZeilen({ ...voll, art: "BEDARF" })[1][0]).toBe("Endenergiebedarf");
    expect(kennwertText(null)).toBe("");
  });
  it("Ort: Haus an der Einheit, sonst am Wohnobjekt", () => {
    expect(energieausweisOrt("HAUS")).toBe("wohnung");
    expect(energieausweisOrt("WOHNUNG")).toBe("wohnobjekt");
  });
});

describe("Fotos", () => {
  const fotos = [
    { id: "a", erstelltAm: new Date(3) },
    { id: "b", erstelltAm: new Date(1) },
    { id: "c", erstelltAm: new Date(2) },
  ];
  it("gespeicherte Reihenfolge zuerst, Rest nach dem Hochladen, Verwaiste fallen weg", () => {
    expect(ordneFotos(fotos, ["a", "weg", "a"]).map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(ordneFotos(fotos, []).map((f) => f.id)).toEqual(["b", "c", "a"]);
  });
  it("Titelbild: gewähltes oder erstes", () => {
    expect(titelbildVon(fotos, "c")?.id).toBe("c");
    expect(titelbildVon(fotos, "weg")?.id).toBe("a");
    expect(titelbildVon([], null)).toBeNull();
  });
  it("verschieben", () => {
    expect(verschiebe(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(verschiebe(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
  });
});

describe("Rundgang und Eckdaten", () => {
  it("nur https mit Host, ohne Zugangsdaten", () => {
    expect(pruefeRundgangUrl(" https://rundgang.example.com/x ")).toEqual({ ok: true, url: "https://rundgang.example.com/x" });
    expect(pruefeRundgangUrl("http://rundgang.example.com").ok).toBe(false);
    expect(pruefeRundgangUrl("javascript:alert(1)").ok).toBe(false);
    expect(pruefeRundgangUrl("https://a:b@rundgang.example.com").ok).toBe(false);
    expect(pruefeRundgangUrl("https://localhost/x").ok).toBe(false);
  });
  it("Eckdaten nur mit Werten, Gesamtmiete als Summe", () => {
    const z = eckdaten({
      art: "WOHNUNG",
      lage: "2. OG links",
      wohnflaecheQm: "65.5",
      zimmer: "2.5",
      grundstuecksflaecheQm: null,
      baujahr: 1994,
      kaltmieteCent: 80000,
      nebenkostenCent: 20000,
      kautionCent: null,
      heizkostenCent: null,
      freiAb: null,
    });
    expect(Object.fromEntries(z)).toMatchObject({ Wohnfläche: "65,5 m²", Zimmer: "2,5", "Frei ab": "nach Vereinbarung" });
    expect(Object.fromEntries(z).Gesamtmiete).toMatch(/^1\.000,00\s€ monatlich$/);
    expect(z.some(([t]) => t === "Kaution")).toBe(false);
  });
  it("Dateiname ohne störende Zeichen", () => {
    expect(exposeDateiname("Whg 3/links", "2026-12-20")).toBe("Exposé Whg 3-links 2026-12-20.pdf");
  });
});
