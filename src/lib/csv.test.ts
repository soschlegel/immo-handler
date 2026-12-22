import { describe, expect, it } from "vitest";
import { baueCsv, BOM, centZelle, entschaerfe } from "./csv";
import { berechneSteuerReport } from "./steuer-report";
import { steuerReportCsv } from "./steuer-report-csv";

describe("CSV", () => {
  it("BOM, Semikolon, CRLF, Anführungszeichen nur bei Bedarf", () => {
    const csv = baueCsv([["a", "b;c", 'd"e', "f\ng"], [], [null, undefined, centZelle(123456)]]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.slice(1)).toBe('a;"b;c";"d""e";"f\ng"\r\n\r\n;;1234,56\r\n');
  });

  it("entschärft Zellen, die mit =, +, -, @, Tab oder CR beginnen", () => {
    for (const t of ["=SUMME(A1)", "+1", "-1+1", "@cmd", "\tx", "\rx"]) expect(entschaerfe(t)).toBe(`'${t}`);
    for (const t of ["Miete", "1=1", "a-b", " =x", ""]) expect(entschaerfe(t)).toBe(t);
    expect(baueCsv([['=HYPERLINK("http://x";"y")']]).slice(1)).toBe(`"'=HYPERLINK(""http://x"";""y"")"\r\n`);
  });

  it("Beträge im deutschen Format, negative mit Minus (eigene Zahlen werden nicht entschärft)", () => {
    expect(centZelle(0)).toEqual({ zahl: "0,00" });
    expect(centZelle(5)).toEqual({ zahl: "0,05" });
    expect(centZelle(-123456)).toEqual({ zahl: "-1234,56" });
    expect(baueCsv([[centZelle(-100)]]).slice(1)).toBe("-1,00\r\n");
  });
});

describe("CSV des Steuer-Reports", () => {
  const r = berechneSteuerReport({
    jahr: 2025,
    buchungen: [
      {
        id: "b1",
        art: "EINNAHME",
        kategorie: "MIETE",
        betragCent: 85000,
        datum: new Date("2025-01-03T00:00:00Z"),
        beschreibung: "=1+1 Miete Januar",
        steuerrelevant: true,
        wohnungId: "w1",
        wohnobjektId: null,
        beleg: { id: "d1", titel: "Kontoauszug; Januar" },
      },
      {
        id: "b2",
        art: "AUSGABE",
        kategorie: "GRUNDSTEUER",
        betragCent: 30000,
        datum: new Date("2025-02-15T00:00:00Z"),
        beschreibung: null,
        steuerrelevant: true,
        wohnungId: "w1",
        wohnobjektId: null,
        beleg: null,
      },
      {
        id: "b3",
        art: "AUSGABE",
        kategorie: "VERSICHERUNG",
        betragCent: 120000,
        datum: new Date("2025-06-01T00:00:00Z"),
        beschreibung: "@Gebäude",
        steuerrelevant: true,
        wohnungId: null,
        wohnobjektId: "o1",
        beleg: null,
      },
    ],
    grundsteuern: [{ wohnungId: "w1", betragCent: 30000 }],
    wohnungen: [{ id: "w1", bezeichnung: "WE 1", wohnobjektName: "Haus" }],
    objekte: [{ id: "o1", name: "Haus" }],
  });
  const csv = steuerReportCsv(r);
  const zeilen = csv.slice(1).split("\r\n");

  it("Kopf, Zusammenfassung mit Gesamtzeile, Kategorien, Buchungen mit Beleg, Hinweis zur Grundsteuer", () => {
    expect(csv.startsWith(BOM)).toBe(true);
    expect(zeilen[0]).toBe("Steuer-Report 2025");
    expect(zeilen).toContain("Bereich;Einnahmen;Ausgaben;davon Grundsteuer (erfasst);Überschuss");
    expect(zeilen).toContain("Haus · WE 1;850,00;300,00;0,00;550,00");
    expect(zeilen).toContain("Haus (am Objekt);0,00;1200,00;0,00;-1200,00");
    expect(zeilen).toContain("Gesamt;850,00;1500,00;0,00;-650,00");
    expect(zeilen).toContain("Haus · WE 1;Ausgabe;Grundsteuer;300,00");
    expect(zeilen).toContain(`03.01.2025;Haus · WE 1;Einnahme;Miete;850,00;'=1+1 Miete Januar;"Kontoauszug; Januar";d1`);
    expect(zeilen).toContain("01.06.2025;Haus (am Objekt);Ausgabe;Versicherung;1200,00;'@Gebäude;;");
    expect(zeilen.some((z) => z.startsWith("Haus · WE 1: Grundsteuer ist als Buchung erfasst"))).toBe(true);
    // keine Zelle mit gefährlichem Anfang außer eigenen negativen Zahlen
    const zellen = zeilen.flatMap((z) => z.split(";"));
    expect(zellen.filter((z) => /^[=+@]/.test(z))).toEqual([]);
    // Paket „steuer“: Die Gliederung am Ende wiederholt die Überschüsse (Bereich „am Objekt“ und gesamt).
    expect(zellen.filter((z) => z.startsWith("-"))).toEqual(["-1200,00", "-650,00", "-1200,00", "-650,00"]);
    // Gliederung: Posten mit Seite, Rubrik, Betrag, Buchungs- und Beleg-Id; Summen; vorhandene Abschnitte unverändert
    expect(zeilen).toContain("Bereich;Seite;Rubrik;Posten;Betrag;So gerechnet;Buchungs-Id;Beleg-Id;Vermerk");
    expect(zeilen).toContain("Haus · WE 1;Einnahmen;Mieteinnahmen;'=1+1 Miete Januar;850,00;;b1;d1;");
    expect(zeilen).toContain("Gesamt;Werbungskosten;Summe Werbungskosten;Summe;1500,00;;;;");
  });
});
