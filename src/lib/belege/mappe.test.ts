import { describe, expect, it } from "vitest";
import { mappenCsv } from "./csv";
import { baueJahresmappe } from "./mappe";
import { abrechnung, beleg, buchung, daten, dokument, tag } from "./test-daten";

const ALLE = { sicht: "steuerlich", steuer: "alle", art: null } as const;

describe("Jahresmappe bauen", () => {
  const rechnung = dokument("r1", { titel: "Rechnung Heizung", datum: tag("2024-12-20"), buchungen: [{ id: "b2", datum: tag("2025-01-10") }] });
  const d = daten({
    buchungen: [
      buchung("b1", { art: "EINNAHME", kategorie: "MIETE", betragCent: 85_000, datum: tag("2025-02-03"), beschreibung: "Miete Februar" }),
      buchung("b2", { betragCent: 23_850, datum: tag("2025-01-10"), beleg: beleg(rechnung) }),
      buchung("b3", { betragCent: 50_000, datum: tag("2025-06-01"), steuerrelevant: false, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteilCent: 20_000 }),
    ],
    abrechnungen: [abrechnung("a1", { posten35a: { anzahl: 1, betragCent: 31_000, lohnanteilCent: 31_000 } }), abrechnung("a0", { jahr: 2024 })],
    dokumente: [
      rechnung,
      dokument("h1", { kategorie: "ABRECHNUNG", titel: "Hausgeldabrechnung", datum: tag("2026-04-15"), abrechnungId: "a1", abrechnungJahr: 2025 }),
      dokument("k1", { kategorie: "KORRESPONDENZ", titel: "Grundsteuerbescheid", datum: tag("2025-02-01") }),
      dokument("s1", { kategorie: "SONSTIGES", titel: "Notiz", datum: null, erstelltAm: new Date("2025-07-01T08:00:00Z") }),
      dokument("f1", { kategorie: "FOTO", datum: tag("2025-05-01") }),
      dokument("alt", { kategorie: "RECHNUNG", datum: tag("2024-05-01") }),
    ],
  });

  it("gruppiert nach Art, sortiert nach Datum, Dokumente der Abrechnung unter ihr", () => {
    const m = baueJahresmappe(d, ALLE);
    expect(m.gruppen.map((g) => g.art)).toEqual(["buchung", "rechnung", "abrechnung", "korrespondenz", "sonstiges"]);
    expect(m.gruppen[0].eintraege.map((e) => e.id)).toEqual(["b2", "b1", "b3"]);
    // Rechnung vom Dezember 2024, bezahlt im Januar 2025: in der Mappe 2025
    expect(m.gruppen[1].eintraege.map((e) => e.id)).toEqual(["r1"]);
    const a = m.gruppen[2].eintraege[0];
    expect(a.typ === "abrechnung" && a.dokumente.map((x) => x.id)).toEqual(["h1"]);
    expect(m.gruppen[2].eintraege).toHaveLength(1); // a0 ist von 2024
    expect(m.gruppen[4].eintraege[0]).toMatchObject({ id: "s1", ohneBelegdatum: true });
    // Fotos gehören nicht in die Mappe, Dokumente anderer Jahre auch nicht
    expect(m.dateien.map((x) => x.id)).toEqual(["r1", "h1", "k1", "s1"]);
  });

  it("Summen und Lücken in ganzen Cent, Beträge voll", () => {
    const m = baueJahresmappe(d, ALLE);
    expect(m.summen).toMatchObject({
      einnahmenCent: 85_000,
      ausgabenCent: 73_850,
      steuerrelevantEinnahmenCent: 85_000,
      steuerrelevantAusgabenCent: 23_850,
      p35aBetragCent: 50_000,
      p35aLohnanteilCent: 20_000,
      p35aAbrechnungBetragCent: 31_000,
      anzahlBuchungen: 3,
      anzahlAbrechnungen: 1,
      anzahlDokumente: 4,
    });
    expect(m.luecken).toEqual({ ausgabenOhneBeleg: 1, dokumenteOhneBelegdatum: 1, belegeOhneZahlung: 1 }); // k1 ist Korrespondenz, a1 hat Guthaben ohne Zahlung
  });

  it("Filter steuerrelevant: Buchungen mit Haken, ihre Belege, Abrechnungen", () => {
    const m = baueJahresmappe(d, { ...ALLE, steuer: "steuerrelevant" });
    expect(m.gruppen.flatMap((g) => g.eintraege.map((e) => e.id))).toEqual(["b2", "b1", "r1", "a1"]);
    expect(m.summen.ausgabenCent).toBe(23_850);
  });

  it("Filter § 35a: gekennzeichnete Buchungen und Abrechnungen mit Posten", () => {
    const m = baueJahresmappe(d, { ...ALLE, steuer: "35a" });
    expect(m.gruppen.flatMap((g) => g.eintraege.map((e) => e.id))).toEqual(["b3", "a1"]);
    expect(m.summen).toMatchObject({ p35aBetragCent: 50_000, p35aLohnanteilCent: 20_000, einnahmenCent: 0 });
  });

  it("Filter Art: nur Buchungen, Export enthält ihre Belege", () => {
    const m = baueJahresmappe(d, { ...ALLE, art: "buchung" });
    expect(m.gruppen.map((g) => g.art)).toEqual(["buchung"]);
    expect(m.dateien.map((x) => x.id)).toEqual(["r1"]);
    // Summen gelten weiter für alle Buchungen des Filters
    expect(m.summen.anzahlBuchungen).toBe(3);
  });

  it("CSV: Kopf, Summen, Zeilen mit Verweis auf die Datei; Texte entschärft", () => {
    const m = baueJahresmappe(
      { ...d, buchungen: [...d.buchungen, buchung("b9", { beschreibung: "=HYPERLINK(\"x\")", betragCent: 123_456, datum: tag("2025-12-31") })] },
      ALLE,
    );
    const csv = mappenCsv(m, (id) => `Ordner/${id}.pdf`);
    expect(csv.startsWith("\ufeffJahresmappe 2025 – Lindenhof · WE 1\r\nFilter: Sicht Steuerlich · Alle Einträge · alle Arten\r\n")).toBe(true);
    expect(csv).toContain("Einnahmen;850,00\r\n");
    expect(csv).toContain("10.01.2025;Ausgabe · Instandhaltung;Buchung b2;Lindenhof · WE 1;;238,50;ja;;;Ordner/r1.pdf;");
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain("1234,56");
    expect(csv).toContain("ohne Belegdatum (Tag des Hochladens)");
  });
});
