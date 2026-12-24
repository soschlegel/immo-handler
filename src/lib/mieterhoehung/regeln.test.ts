import { describe, expect, it } from "vitest";
import { einwaende, fristenNachZugang, fruehesterZugang, gebietHinweis, pruefeVergleichsmieterhoehung, rechenweg, type StufeMitGrund, type VergleichsmieteEingabe } from "./regeln";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const ein = (d: Date) => d.toISOString().slice(0, 10);
const stufe = (ab: string, kalt: number, grund = "VEREINBARUNG", nk: number | null = 19_000): StufeMitGrund => ({ gueltigAb: tag(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: nk, grund });
const eingabe = (stufen: StufeMitGrund[], p: Partial<VergleichsmieteEingabe> = {}): VergleichsmieteEingabe => ({
  stufen,
  zugang: tag("2027-01-18"),
  flaecheHundertstelQm: 8_000,
  spanne: { vonCent: 900, bisCent: 1_300, mittelCent: 1_100 },
  gebiet: { abgesenkt: false, quelle: null, bis: null },
  ...p,
});
const rechne = (stufen: StufeMitGrund[], p: Partial<VergleichsmieteEingabe> = {}) => pruefeVergleichsmieterhoehung(eingabe(stufen, p))!;

describe("Fristen nach dem Zugang (§ 558b BGB)", () => {
  it.each([
    ["2027-01-18", "2027-03-31", "2027-04-01"],
    ["2027-01-01", "2027-03-31", "2027-04-01"],
    ["2027-01-31", "2027-03-31", "2027-04-01"],
    ["2027-12-31", "2028-02-29", "2028-03-01"],
    ["2026-12-15", "2027-02-28", "2027-03-01"],
    ["2027-11-30", "2028-01-31", "2028-02-01"],
  ])("Zugang %s → Frist %s, neue Miete ab %s", (zugang, frist, wirksam) => {
    const r = fristenNachZugang(tag(zugang));
    expect([ein(r.fristBis), ein(r.wirksamAb)]).toEqual([frist, wirksam]);
  });
});

describe("Wartefrist (§ 558 Abs. 1 BGB)", () => {
  it.each([
    ["2026-01-01", "2027-01-01"],
    // 15 Monate erst am 15.04.: ein Monat später
    ["2026-01-15", "2027-02-01"],
    ["2026-01-31", "2027-02-01"],
    ["2027-02-28", "2028-03-01"],
    ["2028-02-29", "2029-03-01"],
  ])("letzte Erhöhung %s → Zugang ab %s", (letzte, zugang) => {
    expect(ein(fruehesterZugang(tag(letzte)))).toBe(zugang);
    // Der Tag davor wäre immer zu früh.
    const davor = new Date(tag(zugang).getTime() - 86_400_000);
    const r = rechne([stufe("2020-01-01", 60_000), stufe(letzte, 65_000)], { zugang: davor });
    expect(r.zuFrueh).toBe(true);
    expect(rechne([stufe("2020-01-01", 60_000), stufe(letzte, 65_000)], { zugang: tag(zugang) }).zuFrueh).toBe(false);
  });

  it("Modernisierung, Betriebskosten, Vorauszahlung und Senkung zählen nicht als Erhöhung", () => {
    const r = rechne([stufe("2020-01-01", 70_000), stufe("2026-06-01", 74_000, "MODERNISIERUNG"), stufe("2026-08-01", 74_000, "BETRIEBSKOSTEN", 21_000), stufe("2026-09-01", 73_000)]);
    expect(r.letzteErhoehung).toEqual({ ab: tag("2020-01-01"), art: "beginn" });
    expect(r).toMatchObject({ zuFrueh: false, ausgenommenSeitLetzter: true, bisherCent: 73_000, vorauszahlungCent: 19_000 });
  });

  it("eine schon eingetragene Erhöhung vor Beginn der neuen Miete zählt, eine spätere wird genannt", () => {
    expect(rechne([stufe("2020-01-01", 70_000), stufe("2027-03-01", 72_000)])).toMatchObject({ zuFrueh: true, bisherCent: 72_000 });
    const r = rechne([stufe("2020-01-01", 70_000), stufe("2027-04-01", 72_000)]);
    expect(r).toMatchObject({ zuFrueh: false, bisherCent: 70_000, spaetereStufe: tag("2027-04-01") });
  });
});

describe("Kappungsgrenze (§ 558 Abs. 3 BGB)", () => {
  it("20 % und 15 % auf die Miete drei Jahre vor Beginn der neuen Miete, abgerundet", () => {
    const stufen = [stufe("2018-01-01", 70_000), stufe("2022-01-01", 75_000)];
    expect(rechne(stufen).kappung).toEqual({ grenzeBp: 2000, stichtag: tag("2024-04-01"), anfangsmiete: false, ausgangCent: 75_000, ausgenommenCent: 0, hoechstCent: 90_000 });
    expect(rechne(stufen, { gebiet: { abgesenkt: true, quelle: null, bis: null } }).kappung).toMatchObject({ grenzeBp: 1500, hoechstCent: 86_250 });
    // 333,33 € × 1,15 = 383,3295 €
    expect(rechne([stufe("2018-01-01", 33_333)], { gebiet: { abgesenkt: true, quelle: null, bis: null } }).kappung.hoechstCent).toBe(38_332);
  });

  it("mehrere Erhöhungen in drei Jahren: Es zählt die Miete vor drei Jahren, nicht die letzte", () => {
    const r = rechne([stufe("2018-01-01", 70_000), stufe("2024-06-01", 75_000), stufe("2025-10-01", 80_000)]);
    expect(r).toMatchObject({ bisherCent: 80_000, zuFrueh: false, hoechstCent: 84_000, massgeblich: "kappung" });
    expect(r.letzteErhoehung.ab).toEqual(tag("2025-10-01"));
  });

  it("Erhöhung genau am Stichtag gehört zur Ausgangsmiete, einen Tag später nicht", () => {
    expect(rechne([stufe("2018-01-01", 70_000), stufe("2024-04-01", 75_000)]).kappung.ausgangCent).toBe(75_000);
    expect(rechne([stufe("2018-01-01", 70_000), stufe("2024-04-02", 75_000)]).kappung.ausgangCent).toBe(70_000);
  });

  it("kurzes Mietverhältnis: Anfangsmiete, Wartefrist ab Mietbeginn", () => {
    const r = rechne([stufe("2025-07-15", 70_000)]);
    expect(r.kappung).toMatchObject({ anfangsmiete: true, ausgangCent: 70_000, hoechstCent: 84_000 });
    expect(ein(r.fruehesterZugang)).toBe("2026-08-01");
    expect(rechne([stufe("2026-07-15", 70_000)]).zuFrueh).toBe(true);
  });

  it("Modernisierung in den drei Jahren kommt dazu, davor steckt sie in der Ausgangsmiete", () => {
    expect(rechne([stufe("2018-01-01", 75_000), stufe("2026-01-01", 79_000, "MODERNISIERUNG")]).kappung).toMatchObject({ ausgangCent: 75_000, ausgenommenCent: 4_000, hoechstCent: 94_000 });
    expect(rechne([stufe("2018-01-01", 75_000), stufe("2023-01-01", 79_000, "MODERNISIERUNG")]).kappung).toMatchObject({ ausgangCent: 79_000, ausgenommenCent: 0, hoechstCent: 94_800 });
  });

  it("Schaltjahr: 3 Jahre zurück bleiben beim Monatsersten", () => {
    expect(ein(rechne([stufe("2018-01-01", 1)], { zugang: tag("2027-12-31") }).kappung.stichtag)).toBe("2025-03-01");
  });
});

describe("Vergleichsmiete und Höchstbetrag", () => {
  it("Mittelwert × Fläche begrenzt, ohne Mittelwert der Oberwert", () => {
    const stufen = [stufe("2018-01-01", 80_000)];
    expect(rechne(stufen)).toMatchObject({ hoechstCent: 88_000, massgeblich: "vergleichsmiete", vergleich: { qmCent: 1_100, basisArt: "mittelwert", hoechstCent: 88_000 } });
    expect(rechne(stufen, { spanne: { vonCent: 900, bisCent: 1_300, mittelCent: null } })).toMatchObject({ hoechstCent: 96_000, massgeblich: "kappung" });
    // 65,37 m² × 9,99 € = 653,0463 € → abgerundet
    expect(rechne(stufen, { flaecheHundertstelQm: 6_537, spanne: { vonCent: 999, bisCent: 999, mittelCent: null } }).vergleich?.hoechstCent).toBe(65_304);
  });

  it("Fehlendes wird genannt, nichts geschätzt; die Kappung bleibt", () => {
    const stufen = [stufe("2018-01-01", 80_000)];
    expect(rechne(stufen, { flaecheHundertstelQm: null })).toMatchObject({ hoechstCent: null, fehlt: ["wohnflaeche"], bisherQmCent: null, kappung: { hoechstCent: 96_000 } });
    expect(rechne(stufen, { flaecheHundertstelQm: 0 }).fehlt).toEqual(["wohnflaeche"]);
    expect(rechne(stufen, { spanne: null })).toMatchObject({ hoechstCent: null, fehlt: ["vergleichsmiete"] });
    expect(rechenweg(rechne(stufen, { spanne: null }), tag("2027-01-18")).at(-1)).toMatchObject({ wert: "nicht prüfbar", erklaerung: expect.stringContaining("Vergleichsmiete je m²") });
    expect(pruefeVergleichsmieterhoehung(eingabe([]))).toBeNull();
  });

  it("Einwände: zu früh, nicht höher, über Kappung, über Vergleichsmiete", () => {
    const r = rechne([stufe("2018-01-01", 80_000)]);
    expect(einwaende(r, 88_000)).toEqual([]);
    expect(einwaende(r, null)).toEqual([]);
    expect(einwaende(r, 80_000).map((x) => x.text).join()).toContain("über der bisherigen");
    expect(einwaende(r, 88_001).map((x) => x.text).join()).toContain("§ 558 Abs. 1 BGB");
    expect(einwaende(r, 96_001)).toHaveLength(2);
    expect(einwaende(rechne([stufe("2026-07-15", 70_000)]), 71_000)).toEqual([{ feld: "zugang", text: expect.stringContaining("01.08.2027") }]);
  });

  it("abgelaufenes „gilt bis“ der abgesenkten Grenze: weiter 15 %, aber mit Hinweis", () => {
    const gebiet = { abgesenkt: true, quelle: "Verordnung", bis: tag("2026-12-31") };
    expect(gebietHinweis(gebiet, tag("2027-01-18"))).toContain("31.12.2026");
    expect(gebietHinweis(gebiet, tag("2026-12-31"))).toBeNull();
    expect(gebietHinweis({ ...gebiet, abgesenkt: false }, tag("2027-01-18"))).toBeNull();
    expect(rechne([stufe("2018-01-01", 80_000)], { gebiet }).kappung.grenzeBp).toBe(1500);
  });
});
