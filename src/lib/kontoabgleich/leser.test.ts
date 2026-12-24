import { describe, expect, it } from "vitest";
import { CsvFehler, dekodiere, erkenneTrennzeichen, leseCsv, MAX_BYTES, zerlege } from "./csv-leser";
import { leseKontoauszug } from "./einlesen";
import { ordneSpaltenZu, pruefeZuordnung } from "./spalten";
import { fingerabdruckGrundlagen } from "./umsatz";
import { erkenneBetragsformat, erkenneDatumsformat, leseBetragIn, leseDatumIn } from "./werte";

const KOPF =
  "Buchungsdatum;Wertstellungsdatum;Empfaenger;Verwendungszweck;Buchungstext;Betrag;IBAN;BIC;Kategorie;Konto;Umbuchung;Notiz;Schlagworte;SteuerKategorie;ParentKategorie;AbweichenderEmpfaenger;Splitbuchung;Auswertungsdatum";
const ZEILEN = [
  "01.12.2026;01.12.2026;Erika Beispiel;Miete + Nebenkosten;;650,00;DE02120300000000202051;;Nebenkosten;DE02500105170137075030;;;;;Wohnen;;false;01.12.2026",
  "30.11.2026;30.11.2026;Max Inhaber;Rechnung                           Darl-Leist. 6040000101 01.11.2026-  30.11.20 Saldo: 79.149,95 Tilg.: 116,48 Zins/Entg: 270,17;;-386,65;DE02300209000106531065;;Sonstige Finanzierung;DE02500105170137075030;;;;;Sonstige Ausgaben;Max Inhaber;false;30.11.2026",
  "30.09.2026;30.09.2026;Musterbank;Habenzins;;8,47;;;Sonstige Einnahmen;DE02500105170137075030;;;;;Sonstige Einnahmen;;false;30.09.2026",
];
const utf8 = (t: string) => new TextEncoder().encode(t);

describe("CSV-Leser", () => {
  it("liest den Export aus Finanzblick mit BOM und CRLF; Texte bereinigt, Beträge in Cent mit Vorzeichen", () => {
    const e = leseKontoauszug(utf8("\uFEFF" + [KOPF, ...ZEILEN].join("\r\n") + "\r\n"));
    expect(e.art).toBe("ok");
    if (e.art !== "ok") return;
    expect(e.csv.trennzeichen).toBe(";");
    expect(e.csv.zeichensatz).toBe("utf-8");
    expect(e.umsaetze).toHaveLength(3);
    const [miete, rate, zins] = e.umsaetze;
    expect(miete.betragCent).toBe(65000);
    expect(miete.datum.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(miete.iban).toBe("DE02120300000000202051");
    expect(miete.konto).toBe("DE02500105170137075030");
    expect(rate.betragCent).toBe(-38665);
    expect(rate.zweck).toBe("Rechnung Darl-Leist. 6040000101 01.11.2026- 30.11.20 Saldo: 79.149,95 Tilg.: 116,48 Zins/Entg: 270,17");
    expect(zins.iban).toBeNull();
    expect(e.fehler).toEqual([]);
  });

  it("Windows-1252 ohne BOM wird erkannt (Umlaute)", () => {
    const text = "Buchungstag;Valuta;Beguenstigter/Zahlungspflichtiger;Verwendungszweck;Betrag\n02.01.2026;02.01.2026;Jürgen Müßig;Miete Januar;590,00\n";
    const bytes = Uint8Array.from([...text].map((c) => ({ ü: 0xfc, ß: 0xdf })[c as "ü"] ?? c.charCodeAt(0)));
    expect(dekodiere(bytes).zeichensatz).toBe("windows-1252");
    const e = leseKontoauszug(bytes);
    expect(e.art).toBe("ok");
    if (e.art === "ok") expect(e.umsaetze[0].gegenseite).toBe("Jürgen Müßig");
  });

  it("UTF-16 wird abgelehnt, leere und zu große Dateien auch", () => {
    expect(() => dekodiere(Uint8Array.from([0xff, 0xfe, 0x41, 0]))).toThrow(CsvFehler);
    expect(() => leseCsv(new Uint8Array())).toThrow(/leer/);
    expect(() => leseCsv(new Uint8Array(MAX_BYTES + 1).fill(0x41))).toThrow(/zu groß/);
  });

  it("Trennzeichen: Semikolon, Komma, Tabulator; Komma in Anführungszeichen zählt nicht", () => {
    expect(erkenneTrennzeichen("a;b;c\n1;2;3")).toBe(";");
    expect(erkenneTrennzeichen('Datum,Betrag,Zweck\n01.01.2026,"1,50",x\n02.01.2026,"2,50",y')).toBe(",");
    expect(erkenneTrennzeichen("a\tb\n1\t2")).toBe("\t");
    expect(() => erkenneTrennzeichen("nur text\nohne trenner")).toThrow(CsvFehler);
  });

  it("RFC 4180: Anführungszeichen, verdoppelte Anführungszeichen, Umbruch in der Zelle; offene Anführung ist ein Fehler", () => {
    const z = zerlege('a;"b;""c""";"d\r\ne"\nf;g;h', ";");
    expect(z).toEqual([
      { nr: 1, zellen: ["a", 'b;"c"', "d\r\ne"] },
      { nr: 3, zellen: ["f", "g", "h"] },
    ]);
    expect(() => zerlege('a;"b\nc', ";")).toThrow(/nicht geschlossen/);
  });

  it("kaputte Zeilen (andere Spaltenzahl) werden gemeldet, nicht verarbeitet; Vorspann vor dem Kopf übersprungen", () => {
    const text = "Kontoauszug;Musterbank\n\nBuchungstag;Verwendungszweck;Betrag\n01.01.2026;Miete;590,00\n02.01.2026;kaputt\n03.01.2026;x;-1,00;\n";
    const e = leseKontoauszug(utf8(text));
    expect(e.art).toBe("ok");
    if (e.art !== "ok") return;
    expect(e.umsaetze.map((u) => u.betragCent)).toEqual([59000, -100]);
    expect(e.fehler).toEqual([{ nr: 5, meldung: "Zeile hat 2 statt 3 Spalten." }]);
  });

  it("Zeilen ohne Datum oder Betrag werden mit Nummer gemeldet", () => {
    const e = leseKontoauszug(utf8("Datum;Betrag\n01.01.2026;5,00\n;5,00\n02.01.2026;abc\n03.01.2026;0,00\n"));
    expect(e.art).toBe("format");
    const e2 = leseKontoauszug(utf8("Datum;Betrag\n01.01.2026;5,00\n;5,00\n02.01.2026;0,00\n"));
    expect(e2.art).toBe("ok");
    if (e2.art === "ok") expect(e2.fehler.map((f) => f.nr)).toEqual([3, 4]);
  });

  it("Grenze der Zeilen", () => {
    const zeilen = Array.from({ length: 20_001 }, () => "01.01.2026;1,00");
    expect(() => leseCsv(utf8(["Datum;Betrag", ...zeilen].join("\n")))).toThrow(/zu viele Zeilen/);
  });
});

describe("Spalten und Formate", () => {
  it("bekannte deutsche Kopfzeilen, Soll/Haben getrennt", () => {
    const z = ordneSpaltenZu(["Buchungstag", "Valuta", "Auftraggeber/Begünstigter", "Verwendungszweck", "Soll", "Haben", "Kontonummer/IBAN"]);
    expect(z).toMatchObject({ buchungsdatum: 0, wertstellung: 1, gegenseite: 2, zweck: 3, soll: 4, haben: 5, iban: 6 });
    expect(pruefeZuordnung(z, 7).ok).toBe(true);
    const e = leseKontoauszug(utf8("Buchungstag;Soll;Haben\n01.01.2026;386,65;\n02.01.2026;;590,00\n"));
    expect(e.art === "ok" && e.umsaetze.map((u) => u.betragCent)).toEqual([-38665, 59000]);
  });

  it("unbekannte Kopfzeile → Zuordnung von Hand; doppelt belegte Spalte wird gemeldet", () => {
    const e = leseKontoauszug(utf8("A;B;C\n01.01.2026;x;5,00\n"));
    expect(e.art).toBe("spalten");
    const e2 = leseKontoauszug(utf8("A;B;C\n01.01.2026;x;5,00\n"), { zuordnung: { buchungsdatum: 0, zweck: 1, betrag: 2 } });
    expect(e2.art).toBe("ok");
    expect(pruefeZuordnung({ buchungsdatum: 0, betrag: 0 }, 3).ok).toBe(false);
  });

  it("Datum: eindeutig oder mehrdeutig (TT/MM und MM/TT) – dann fragt die App", () => {
    expect(erkenneDatumsformat(["01.12.2026", "30.11.2026"])).toEqual({ art: "eindeutig", format: "TT.MM.JJJJ" });
    expect(erkenneDatumsformat(["2026-12-01"])).toEqual({ art: "eindeutig", format: "JJJJ-MM-TT" });
    expect(erkenneDatumsformat(["01/02/2026", "03/04/2026"])).toEqual({ art: "mehrdeutig", formate: ["TT/MM/JJJJ", "MM/TT/JJJJ"] });
    expect(erkenneDatumsformat(["01/02/2026", "13/04/2026"])).toEqual({ art: "eindeutig", format: "TT/MM/JJJJ" });
    expect(leseDatumIn("31.02.2026", "TT.MM.JJJJ")).toBeNull();
    const e = leseKontoauszug(utf8("Datum;Betrag\n01/02/2026;5,00\n"));
    expect(e.art).toBe("format");
    if (e.art === "format") expect(e.datum).toEqual(["TT/MM/JJJJ", "MM/TT/JJJJ"]);
    const e2 = leseKontoauszug(utf8("Datum;Betrag\n01/02/2026;5,00\n"), { datum: "MM/TT/JJJJ" });
    expect(e2.art === "ok" && e2.umsaetze[0].datum.toISOString().slice(0, 10)).toBe("2026-01-02");
  });

  it("Betrag: deutsches und englisches Dezimalzeichen, Vorzeichen hinten, Minuszeichen U+2212", () => {
    expect(leseBetragIn("-1.234,56", "de")).toBe(-123456);
    expect(leseBetragIn("1,234.56", "en")).toBe(123456);
    expect(leseBetragIn("386,65-", "de")).toBe(-38665);
    expect(leseBetragIn("\u2212 5,00 €", "de")).toBe(-500);
    expect(leseBetragIn("1,234", "de")).toBeNull();
    expect(erkenneBetragsformat(["-386,65", "590,00", "1.672,73"])).toEqual({ art: "eindeutig", format: "de" });
    expect(erkenneBetragsformat(["-386.65", "590.00"])).toEqual({ art: "eindeutig", format: "en" });
    expect(erkenneBetragsformat(["590", "12"])).toEqual({ art: "eindeutig", format: "de" });
    expect(erkenneBetragsformat(["1.234,56", "386.65"])).toEqual({ art: "keins" });
  });
});

describe("Fingerabdruck-Grundlage", () => {
  it("stabil, unabhängig von anderen Zeilen; gleiche Zeilen am selben Tag werden durchgezählt", () => {
    const e = leseKontoauszug(utf8([KOPF, ...ZEILEN, ZEILEN[2]].join("\n")));
    const e2 = leseKontoauszug(utf8([KOPF, ZEILEN[2], ZEILEN[0]].join("\n")));
    if (e.art !== "ok" || e2.art !== "ok") throw new Error("nicht gelesen");
    const a = fingerabdruckGrundlagen(e.umsaetze);
    const b = fingerabdruckGrundlagen(e2.umsaetze);
    expect(a[2]).not.toBe(a[3]);
    expect(a[2].endsWith("|1")).toBe(true);
    expect(a[3].endsWith("|2")).toBe(true);
    expect(b[0]).toBe(a[2]);
    expect(b[1]).toBe(a[0]);
    expect(a[0]).toBe("DE02500105170137075030|2026-12-01|65000|DE02120300000000202051|mietenebenkosten|1");
  });
});
