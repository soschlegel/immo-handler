import { describe, expect, it } from "vitest";
import { daempfungFormel, indexFehler, indexFruehesterZugang, indexRechenweg, indexwertText, indexWirksamAb, jahrestage, leseIndexwert, leseMonat, rechneIndexmiete, type IndexEingabe, type IndexStand } from "./indexmiete";
import type { StufeMitGrund } from "./regeln";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const ein = (d: Date) => d.toISOString().slice(0, 10);
const stufe = (ab: string, kalt: number, grund = "VEREINBARUNG"): StufeMitGrund => ({ gueltigAb: tag(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: 15_000, grund });
const stand = (monat: string, wertZehntel: number, basisjahr = 2020): IndexStand => ({ monat: tag(`${monat}-01`), wertZehntel, basisjahr });
const rechne = (alt: IndexStand, neu: IndexStand, p: Partial<IndexEingabe> = {}) =>
  rechneIndexmiete({ stufen: [stufe("2025-01-01", 80_000)], alt, neu, zugang: tag("2027-01-18"), daempfung: { ab: null, gebiet: false }, ...p })!;
const GILT = { daempfung: { ab: tag("2027-01-10"), gebiet: true } };

describe("Eingaben", () => {
  it("Indexwert und Monat", () => {
    expect(["124,8", "124.8", " 120 ", "0", "124,85", "x"].map(leseIndexwert)).toEqual([1248, 1248, 1200, null, null, null]);
    expect([indexwertText(1248), indexwertText(1200)]).toEqual(["124,8", "120,0"]);
    expect(["2026-05", "2026-05-17", "05.2026", "5/2026", "17.05.2026"].map((x) => leseMonat(x) && ein(leseMonat(x)!))).toEqual(Array(5).fill("2026-05-01"));
    expect(["2026-13", "Mai 2026", ""].map(leseMonat)).toEqual([null, null, null]);
  });
  it("verschiedene Basisjahre und falsche Reihenfolge werden abgelehnt", () => {
    expect(indexFehler(stand("2025-05", 1215), stand("2026-05", 1064, 2025))).toMatchObject({ feld: "basisjahr", text: expect.stringContaining("rechnet nicht um") });
    expect(indexFehler(stand("2026-05", 1215), stand("2026-05", 1248))?.feld).toBe("monat");
    expect(indexFehler(stand("2025-05", 1215), stand("2026-05", 1248))).toBeNull();
  });
});

describe("Rechnung (§ 557b BGB)", () => {
  it("rechnet mit den Indexwerten, kaufmännisch auf den Cent", () => {
    // 800,00 × 124,8 / 121,5 = 821,7283…; 3,3 / 121,5 = 2,716 %
    expect(rechne(stand("2025-05", 1215), stand("2026-05", 1248))).toMatchObject({ neuCent: 82_173, aenderungBp: 272, angewendetBp: 272, monate: 12, daempfung: "aus", vorauszahlungCent: 15_000 });
  });
  it("lange keine Anpassung: gerechnet ab dem Stand der letzten Anpassung, das Jahr ist nur ein Mindestabstand", () => {
    // Mietbeginn 2021, seitdem unverändert: 800,00 × 124,8 / 103,1 = 968,38 €
    const r = rechne(stand("2021-01", 1031), stand("2026-11", 1248), { stufen: [stufe("2021-02-01", 80_000)] });
    expect(r).toMatchObject({ neuCent: 96_838, monate: 70, zuFrueh: false, daempfung: "aus" });
    expect(ein(r.fruehesterZugang)).toBe("2021-12-01");
    // Teil-Mietzeit: Beginn mitten im Monat, elf Monate alt → zu früh, gleich wie alt der Indexstand ist
    expect(rechne(stand("2021-01", 1031), stand("2026-11", 1248), { stufen: [stufe("2026-04-15", 80_000)] }).zuFrueh).toBe(true);
  });
  it("gefallener Index: Senkung", () => {
    expect(rechne(stand("2025-05", 1250), stand("2026-05", 1240))).toMatchObject({ neuCent: 79_360, aenderungBp: -80 });
  });
  it.each([
    ["2027-01-01", "2027-03-01"],
    ["2027-01-31", "2027-03-01"],
    ["2027-11-30", "2028-01-01"],
    ["2027-12-31", "2028-02-01"],
  ])("Zugang %s → zu zahlen ab %s", (zugang, ab) => expect(ein(indexWirksamAb(tag(zugang)))).toBe(ab));
  it("Jahresfrist: auch eine Senkung unterbricht, Modernisierung nicht", () => {
    expect(ein(indexFruehesterZugang(tag("2026-03-01")))).toBe("2027-01-01");
    expect(ein(indexFruehesterZugang(tag("2026-03-02")))).toBe("2027-02-01");
    expect(ein(indexFruehesterZugang(tag("2028-02-29")))).toBe("2029-01-01");
    const mit = (...s: StufeMitGrund[]) => rechne(stand("2025-05", 1215), stand("2026-05", 1248), { stufen: [stufe("2020-01-01", 80_000), ...s] });
    expect(mit(stufe("2026-03-01", 81_000, "INDEX")).zuFrueh).toBe(false);
    expect(mit(stufe("2026-04-01", 79_000, "INDEX")).zuFrueh).toBe(true);
    expect(mit(stufe("2026-06-01", 85_000, "MODERNISIERUNG"))).toMatchObject({ zuFrueh: false, bisherCent: 85_000, ausgenommenSeitLetzter: true });
  });
});

describe("Dämpfung über 3 % (beschlossen, abgeschaltet)", () => {
  const alt = stand("2025-05", 1000);
  const neu = stand("2026-05", 1080);
  it("ohne Datum, ohne Gebiet oder vor dem Datum gilt sie nicht", () => {
    expect(rechne(alt, neu)).toMatchObject({ neuCent: 86_400, daempfung: "aus" });
    expect(rechne(alt, neu, { daempfung: { ab: null, gebiet: true } }).daempfung).toBe("aus");
    expect(rechne(alt, neu, { daempfung: { ab: tag("2027-01-10"), gebiet: false } })).toMatchObject({ neuCent: 86_400, daempfung: "kein-gebiet" });
    expect(rechne(alt, neu, { daempfung: { ab: tag("2027-01-19"), gebiet: true } })).toMatchObject({ neuCent: 86_400, daempfung: "vor-stichtag" });
  });
  it("8 % → 3 % + 2,5 % = 5,5 %, auch am Tag des Datums und in beide Richtungen", () => {
    const r = rechne(alt, neu, { daempfung: { ab: tag("2027-01-18"), gebiet: true } });
    expect(r).toMatchObject({ neuCent: 84_400, ungedaempftCent: 86_400, aenderungBp: 800, angewendetBp: 550, daempfung: "angewendet" });
    expect(daempfungFormel(r).replace(/\u00a0/g, " ")).toBe("3 % + (8,00 % − 3 %) / 2 = 5,50 %");
    const minus = rechne(alt, stand("2026-05", 920), GILT);
    expect(minus).toMatchObject({ neuCent: 75_600, angewendetBp: -550 });
    expect(daempfungFormel(minus).replace(/\u00a0/g, " ")).toBe("−(3 % + (8,00 % − 3 %) / 2) = −5,50 %");
  });
  it("genau 3 % bleibt ungedämpft, knapp darüber geht stetig weiter", () => {
    expect(rechne(alt, stand("2026-05", 1030), GILT)).toMatchObject({ neuCent: 82_400, daempfung: "bis-3-prozent" });
    expect(rechne(alt, stand("2026-05", 1031), GILT)).toMatchObject({ neuCent: 82_440, daempfung: "angewendet" });
  });
  it("mehr als zwölf Monate Abstand: je Jahr einzeln, angefangene Jahre anteilig; ohne Zwischenstände offen", () => {
    const start = stand("2025-05", 1000);
    const zw = (monat: string, wertZehntel: number) => ({ monat: tag(`${monat}-01`), wertZehntel });
    expect(jahrestage(tag("2025-05-01"), tag("2026-05-01"))).toEqual([]);
    expect(jahrestage(tag("2025-05-01"), tag("2026-06-01")).map(ein)).toEqual(["2026-05-01"]);
    expect(jahrestage(tag("2024-05-01"), tag("2026-11-01")).map(ein)).toEqual(["2025-05-01", "2026-05-01"]);

    // 100 → 108 (12 Monate) → 110 (6 Monate): Beispiel zu Regel 7
    const ende = stand("2026-11", 1100);
    const offen = rechne(start, ende, GILT);
    expect(offen).toMatchObject({ monate: 18, daempfung: "zwischenwerte-fehlen", neuCent: 88_000, jahre: [] });
    expect(offen.zwischenMonate.map(ein)).toEqual(["2026-05-01"]);
    expect(rechne(start, ende, { ...GILT, zwischen: [zw("2026-04", 1070)] }).daempfung).toBe("zwischenwerte-fehlen");
    const r = rechne(start, ende, { ...GILT, zwischen: [zw("2026-05", 1080)] });
    expect(r).toMatchObject({ daempfung: "angewendet", neuCent: 85_814, ungedaempftCent: 88_000, aenderungBp: 1000, angewendetBp: 727 });
    expect(r.jahre.map((j) => [j.monate, j.grenzeBp, j.aenderungBp, j.angewendetBp])).toEqual([[12, 300, 800, 550], [6, 150, 185, 168]]);

    // Zwei ruhige Jahre: 5 % in 24 Monaten bleiben ungekürzt – als ein Jahr gerechnet wären es nur 4 %
    expect(rechne(stand("2024-05", 1000), stand("2026-05", 1050), { ...GILT, zwischen: [zw("2025-05", 1025)] })).toMatchObject({ daempfung: "bis-3-prozent", neuCent: 84_000, angewendetBp: 500 });
    // Fallender Index im zweiten Jahr: ebenfalls gedämpft (−8 % → −5,5 %)
    expect(rechne(stand("2024-05", 1000), stand("2026-05", 920), { ...GILT, zwischen: [zw("2025-05", 1000)] })).toMatchObject({ neuCent: 75_600, angewendetBp: -550 });
    // Gilt die Dämpfung nicht, braucht es keine Zwischenstände
    expect(rechne(start, ende)).toMatchObject({ daempfung: "aus", neuCent: 88_000, zwischenMonate: [] });
    const text = indexRechenweg(r, start, ende, tag("2027-01-18")).map((x) => x.erklaerung).join("\n").replace(/\u00a0/g, " ");
    expect(text).toContain("Annahme der App");
    const ohne = indexRechenweg(offen, start, ende, tag("2027-01-18"));
    expect(ohne.find((x) => x.titel === "Neue Kaltmiete")).toMatchObject({ wert: "offen" });
    expect(text).toContain("Mai 2025 bis Mai 2026: 8,00 %, davon zählen 5,50 %; Mai 2026 bis November 2026 (6 Monate, Grenze 1,50 %): 1,85 %, davon zählen 1,68 %");
  });
  it("Rechenweg nennt beide Beträge", () => {
    const text = indexRechenweg(rechne(alt, neu, GILT), alt, neu, tag("2027-01-18")).map((x) => `${x.titel} ${x.wert} ${x.erklaerung}`).join("\n").replace(/\u00a0/g, " ");
    expect(text).toContain("844,00 €");
    expect(text).toContain("ohne Begrenzung wären es 864,00 €");
  });
});
