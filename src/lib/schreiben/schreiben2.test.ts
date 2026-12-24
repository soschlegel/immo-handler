// Paket „schreiben2“: Anrede, ich/wir, Absenderzeile, Kontakt, Reihenfolge der Bankverbindung, Anschrift der Einheit,
// Seitenbereich; Anschreiben der Nebenkostenabrechnung mit Teil-Mietzeit.

import { describe, expect, it } from "vitest";
import { baueKautionsSchreiben, type KautionsBewegungText } from "@/lib/kaution/schreiben";
import { baueMahnschreiben } from "@/lib/mahnwesen/schreiben";
import { baueSchreiben, verwendungszweck, zeitraumKurz, type SchreibenEingabe } from "@/lib/nebenkosten/schreiben";
import { anredeZeile, anschriftNamen, nachnameAus } from "./anrede";
import { bankFuerSchreiben, geltendeBank } from "./bankverbindung";
import { absenderFassungen, kontaktSatz, ortAus, PDF_ZEICHEN, waehleZeile, type Brief, type BriefVermieter } from "./brief";
import { empfaengerAnschrift, mietsacheAnschrift } from "./empfaenger";
import { istNatuerlichePerson, personenartAnzeige, schreibForm } from "./form";
import { leseSeitenbereich } from "./seitenbereich";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Anrede", () => {
  it("ein Mieter je Art", () => {
    expect(anredeZeile([{ name: "Max Muster", anrede: "HERR" }])).toBe("Sehr geehrter Herr Muster,");
    expect(anredeZeile([{ name: "Erika Muster", anrede: "FRAU" }])).toBe("Sehr geehrte Frau Muster,");
    expect(anredeZeile([{ name: "Erika Muster" }])).toBe("Guten Tag Erika Muster,");
    expect(anredeZeile([{ name: "Muster GmbH", anrede: "FREI", anredeFrei: "Sehr geehrte Damen und Herren, " }])).toBe("Sehr geehrte Damen und Herren,");
    expect(anredeZeile([])).toBe("Guten Tag,");
  });

  it("zwei Mieter: gemischt, einer ohne Angabe, einer frei", () => {
    const frau = { name: "Erika Muster", anrede: "FRAU" as const };
    const herr = { name: "Max Muster", anrede: "HERR" as const };
    expect(anredeZeile([frau, herr])).toBe("Sehr geehrte Frau Muster, sehr geehrter Herr Muster,");
    expect(anredeZeile([herr, { name: "Erika Muster" }])).toBe("Guten Tag Max Muster und Erika Muster,");
    expect(anredeZeile([herr, { name: "Erika Muster", anrede: "FREI", anredeFrei: "Sehr geehrte Familie Muster" }])).toBe("Sehr geehrte Familie Muster,");
    // „frei“ ohne Text (kann es laut CHECK nicht geben) fällt zurück
    expect(anredeZeile([{ name: "Erika Muster", anrede: "FREI", anredeFrei: " " }])).toBe("Guten Tag Erika Muster,");
  });

  it("Nachname: Komma, Namensteile, Titel, Doppelname, Zusatz, eigene Angabe", () => {
    expect(nachnameAus("Muster, Max")).toBe("Muster");
    expect(nachnameAus("Anna von der Heide")).toBe("von der Heide");
    expect(nachnameAus("Dr. Max Muster")).toBe("Dr. Muster");
    expect(nachnameAus("Prof. Dr. Eva Muster-Probe")).toBe("Prof. Dr. Muster-Probe");
    expect(nachnameAus("Max Muster jun.")).toBe("Muster");
    expect(nachnameAus("Muster")).toBe("Muster");
    expect(anredeZeile([{ name: "Maria Garcia Lopez", anrede: "FRAU", anredeNachname: "Garcia Lopez" }])).toBe("Sehr geehrte Frau Garcia Lopez,");
  });

  it("Anschriftfeld: „Herrn“/„Frau“ über dem Namen, bei mehreren je Zeile, sonst wie bisher", () => {
    expect(anschriftNamen([{ name: "Max Muster", anrede: "HERR" }])).toEqual(["Herrn", "Max Muster"]);
    expect(anschriftNamen([{ name: "Erika Muster", anrede: "FRAU" }, { name: "Max Muster", anrede: "HERR" }])).toEqual(["Frau Erika Muster", "Herrn Max Muster"]);
    expect(anschriftNamen([{ name: "Erika Muster", anrede: "FRAU" }, { name: "Max Muster" }])).toEqual(["Erika Muster und Max Muster"]);
    expect(anschriftNamen([{ name: "Muster GmbH", anrede: "FREI", anredeFrei: "Sehr geehrte Damen und Herren" }])).toEqual(["Muster GmbH"]);
  });
});

describe("ich oder wir", () => {
  it("genau eine natürliche Person → ich, sonst wir", () => {
    for (const n of ["Vera Vermieter", "Dr. Anna von der Heide", "Jörg Müller-Lüdenscheidt", "Max Baum", "Muster, Max"]) expect(istNatuerlichePerson(n), n).toBe(true);
    for (const n of ["Muster", "Muster GbR", "Haus Muster GmbH", "Eheleute Muster", "Familie Max Muster", "Anna und Max Muster", "Anna & Max Muster", "Muster Immobilien", "Muster Hausverwaltung", "Erbengemeinschaft Karl Muster", "WEG Lindenallee 12", "Muster Verwaltungsgesellschaft mbH"]) {
      expect(istNatuerlichePerson(n), n).toBe(false);
    }
    expect(schreibForm([{ name: "Vera Vermieter" }])).toBe("ich");
    expect(schreibForm([{ name: "Vera Vermieter" }, { name: "Karl Vermieter" }])).toBe("wir");
    expect(schreibForm([])).toBe("wir");
    // Paket „nacharbeit3“: Die Angabe geht vor; mehrere Vermieter bleiben „wir“
    expect(schreibForm([{ name: "Muster Bau", personenart: "PERSON" }])).toBe("ich");
    expect(schreibForm([{ name: "Vera Vermieter", personenart: "GESELLSCHAFT" }])).toBe("wir");
    expect(schreibForm([{ name: "Vera Vermieter", personenart: null }])).toBe("ich");
    expect(schreibForm([{ name: "Vera Vermieter", personenart: "PERSON" }, { name: "Karl Vermieter", personenart: "PERSON" }])).toBe("wir");
    expect(personenartAnzeige({ name: "Muster Bau" })).toBe("nicht angegeben – nach dem Namen angenommen: Gesellschaft oder Gemeinschaft, Schreiben mit „wir“");
    expect(personenartAnzeige({ name: "Muster Bau", personenart: "PERSON" })).toBe("natürliche Person – Schreiben als alleiniger Vermieter mit „ich“");
  });
});

const vera: BriefVermieter = { name: "Vera Vermieter", anschrift: "Beispielweg 7\n20095 Hamburg", vertretenDurch: null, email: "vera@example.com", telefon: "040 123456" };
const karl: BriefVermieter = { ...vera, name: "Karl Vermieter", email: null, telefon: null };

describe("Absender, Ort und Kontakt", () => {
  it("eine Zeile; bei Überlänge kürzere Fassung, zuletzt gekürzt statt umgebrochen", () => {
    expect(absenderFassungen([vera])[0]).toBe("Vera Vermieter · Beispielweg 7 · 20095 Hamburg");
    const drei = absenderFassungen([vera, karl, { ...vera, name: "Grundbesitz Muster GbR" }]);
    expect(drei[0]).toBe("Vera Vermieter, Karl Vermieter und Grundbesitz Muster GbR · Beispielweg 7 · 20095 Hamburg");
    expect(waehleZeile(drei, (t) => t.length <= 60)).toBe("Vera Vermieter u. a. · Beispielweg 7 · 20095 Hamburg");
    const kurz = waehleZeile([`${"Sehr langer Name ".repeat(20)}\n zweite Zeile`], (t) => t.length <= 40);
    expect(kurz.length).toBeLessThanOrEqual(40);
    expect(kurz).toMatch(/…$/);
    expect(kurz).not.toContain("\n");
    expect(absenderFassungen([])).toEqual([]);
  });

  it("Ort aus der Anschrift, Kontakt nur wenn hinterlegt", () => {
    expect(ortAus("Beispielweg 7\n20095 Hamburg")).toBe("Hamburg");
    expect(ortAus("Beispielweg 7, 06108 Halle (Saale)")).toBe("Halle (Saale)");
    expect(ortAus("Beispielweg 7")).toBeNull();
    expect(kontaktSatz([karl, vera], "wir")).toBe("Sie erreichen uns telefonisch unter 040 123456 oder per E-Mail unter vera@example.com.");
    expect(kontaktSatz([{ ...vera, telefon: null }], "ich")).toBe("Sie erreichen mich per E-Mail unter vera@example.com.");
    expect(kontaktSatz([karl], "ich")).toBe("");
  });
});

describe("Bankverbindung: Einheit → Objekt → Eigentümer → Betreiber", () => {
  const b = (iban: string | null) => ({ iban, kontoinhaber: null, bank: null });
  it("die erste vorhandene IBAN gilt", () => {
    const vermieter = [b(null), b("E")];
    expect(geltendeBank({ einheit: b("W"), objekt: b("O") }, vermieter)).toMatchObject({ iban: "W", quelle: "einheit" });
    expect(geltendeBank({ einheit: null, objekt: b("O") }, vermieter)).toMatchObject({ iban: "O", quelle: "objekt" });
    expect(geltendeBank({ einheit: null, objekt: null }, vermieter)).toMatchObject({ iban: "E", quelle: "vermieter" });
    // ohne Eigentümer ist der Betreiber der einzige Vermieter
    expect(bankFuerSchreiben({ einheit: null, objekt: null }, [b("B")])).toEqual({ iban: "B", kontoinhaber: null, bank: null });
    expect(geltendeBank({ einheit: null, objekt: null }, [b(null)])).toBeNull();
  });
});

describe("Anschrift der Einheit", () => {
  const objekt = { strasse: "Lindenallee 12 + 14", plz: "22041", ort: "Hamburg" };
  it("Straße und Zusatz der Einheit, ohne Angabe wie bisher; im Anschriftfeld", () => {
    expect(mietsacheAnschrift({ anschriftStrasse: "Lindenallee 12", anschriftZusatz: "App. 3" }, objekt)).toEqual({ strasse: "Lindenallee 12, App. 3", plz: "22041", ort: "Hamburg" });
    expect(mietsacheAnschrift({ anschriftZusatz: "App. 3" }, objekt).strasse).toBe("Lindenallee 12 + 14, App. 3");
    expect(mietsacheAnschrift({ anschriftStrasse: " ", anschriftZusatz: null }, objekt)).toEqual(objekt);
    const mietsache = mietsacheAnschrift({ anschriftStrasse: "Lindenallee 12", anschriftZusatz: "App. 3" }, objekt);
    expect(empfaengerAnschrift({ mietsache, ende: null, neu: null }, tag("2026-01-01")).anschrift.strasse).toBe("Lindenallee 12, App. 3");
  });
});

describe("Seitenbereich der Anlage", () => {
  it("Bereiche, einzelne Seiten, alle; Fehler statt stillem Weglassen", () => {
    expect(leseSeitenbereich("1–3, 5", 8)).toEqual({ ok: true, seiten: [1, 2, 3, 5] });
    expect(leseSeitenbereich("1-2; 2 bis 4", 8)).toEqual({ ok: true, seiten: [1, 2, 3, 4] });
    expect(leseSeitenbereich("", 2)).toEqual({ ok: true, seiten: [1, 2] });
    expect(leseSeitenbereich("1–9", 8)).toEqual({ ok: false, meldung: "Das Dokument hat nur 8 Seiten." });
    for (const t of ["8–1", "0", "a", "1–", "1,,2"]) expect(leseSeitenbereich(t, 8).ok, t).toBe(false);
  });
});

const mietsache = { art: "WOHNUNG" as const, bezeichnung: "WE 12", strasse: "Lindenallee 12, App. 3", plz: "22041", ort: "Hamburg" };
const max = { name: "Max Muster", anrede: "HERR" as const };
const bank = { iban: "DE02120300000000202051", kontoinhaber: "Vera Vermieter", bank: "Beispielbank" };
const jahr = { von: tag("2025-01-01"), bis: tag("2025-12-31") };

const nk = (p: Partial<SchreibenEingabe> = {}): SchreibenEingabe => ({
  vermieter: [vera],
  bank,
  mieter: [max],
  mietsache,
  zeitraum: jahr,
  mietzeit: { von: tag("2025-03-01"), bis: tag("2025-12-31") },
  kostenCent: 148_000,
  co2AbzugCent: 2_000,
  vorauszahlungenCent: 120_000,
  vorauszahlungenText: "10 × 120,00 €",
  ergebnisCent: 26_000,
  datum: tag("2026-12-23"),
  faelligAm: tag("2027-01-22"),
  ersatzAufteilung: true,
  neueVorauszahlung: { ab: tag("2027-02-01"), betragCent: 14_500, bisherCent: 12_000 },
  anlagen: ["Einzelabrechnung des Messdienstes 2025"],
  ...p,
});

const alles = (b: Brief) => [b.absender[0], ...b.empfaenger, b.datum, b.kopfzeile, b.betreff, b.unterzeile ?? "", b.anrede, ...b.vorTabelle, ...(b.tabelle?.zeilen.flat() ?? []), ...(b.tabelle?.summen.flat() ?? []), ...b.nachTabelle, b.gruss, ...b.unterschrift, ...(b.anlagen ?? [])].join("\n");

describe("Anschreiben der Nebenkostenabrechnung", () => {
  it("Teil-Mietzeit in Betreff, Kopfzeile und Verwendungszweck; Anschrift, Rechnung, Anlagen", () => {
    const s = baueSchreiben(nk());
    expect(s.empfaenger).toEqual(["Herrn", "Max Muster", "Lindenallee 12, App. 3", "22041 Hamburg"]);
    expect(s.datum).toBe("Hamburg, 23.12.2026");
    expect(s.kopfzeile).toBe("Betriebskostenabrechnung 01.03.2025 bis 31.12.2025 · Max Muster");
    expect(s.betreff).toBe("Betriebskostenabrechnung für die Zeit vom 01.03.2025 bis 31.12.2025");
    expect(s.unterzeile).toBe("Wohnung: Lindenallee 12, App. 3 (WE 12), 22041 Hamburg");
    expect(s.anrede).toBe("Sehr geehrter Herr Muster,");
    expect(s.vorTabelle[0]).toContain("Ihre Mietzeit (306 Tage)");
    expect(s.tabelle?.zeilen.map((z) => z[0])).toEqual(["Ihre Betriebskosten", "abzüglich Anteil des Vermieters an den CO2-Kosten", "abzüglich Ihrer Vorauszahlungen (10 × 120,00 €)"]);
    expect(s.tabelle?.summen).toEqual([["Nachzahlung", "260,00\u00a0€"]]);
    const t = alles(s);
    expect(t).toContain("„Betriebskosten 01.03. bis 31.12.2025, WE 12“");
    expect(t).toContain("bis zum 22.01.2027 auf das Konto von Vera Vermieter, IBAN DE02 1203 0000 0000 2020 51 (Beispielbank)");
    expect(t).toContain("beträgt sie 145,00\u00a0€ statt bisher 120,00\u00a0€. Die Kaltmiete bleibt unverändert.");
    expect(s.unterschrift).toEqual(["Vera Vermieter"]);
    expect(s.anlagen).toEqual(["Aufstellung der Betriebskosten", "Einzelabrechnung des Messdienstes 2025"]);
    expect(t).not.toContain("Mustertext");
    expect(t).toMatch(PDF_ZEICHEN);
  });

  it("ganze Mietzeit nennt das Jahr; Guthaben und Ausgleich", () => {
    const ganz = alles(baueSchreiben(nk({ mietzeit: jahr })));
    expect(ganz).toContain("„Betriebskosten 2025, WE 12“");
    expect(ganz).not.toContain("Ihre Mietzeit (");
    expect(alles(baueSchreiben(nk({ ergebnisCent: -5_000 })))).toContain("Das Guthaben von 50,00\u00a0€ erstatte ich Ihnen bis zum 22.01.2027.");
    expect(alles(baueSchreiben(nk({ ergebnisCent: 0 })))).toContain("nichts nachzuzahlen");
    expect(zeitraumKurz({ von: tag("2024-07-01"), bis: tag("2025-06-30") })).toBe("01.07.2024 bis 30.06.2025");
    expect(verwendungszweck({ zeitraum: jahr, mietzeit: null, bezeichnung: "Garage 1" })).toBe("Betriebskosten 2025, Garage 1");
  });
});

describe("Ich- und Wir-Form in jedem Schreiben", () => {
  const ICH = /\b(ich|mich|mir|mein\w*)\b/i;
  const WIR = /\b(wir|uns|unser\w*)\b/i;
  const kautionen: KautionsBewegungText[][] = [
    [{ datum: tag("2024-01-01"), art: "EINZAHLUNG", betragCent: 90_000, text: null }],
    [
      { datum: tag("2024-01-01"), art: "EINZAHLUNG", betragCent: 90_000, text: null },
      { datum: tag("2026-12-01"), art: "EINBEHALT", betragCent: 10_000, grund: "NK_AUSSTEHEND", text: null },
    ],
    [
      { datum: tag("2024-01-01"), art: "EINZAHLUNG", betragCent: 10_000, text: null },
      { datum: tag("2026-12-01"), art: "EINBEHALT", betragCent: 10_000, grund: "SCHADEN", text: "Fensterrahmen" },
    ],
  ];
  const briefe = (vermieter: BriefVermieter[]): Brief[] => [
    ...[26_000, -5_000, 0].map((ergebnisCent) => baueSchreiben(nk({ vermieter, ergebnisCent }))),
    ...(["ERINNERUNG", "MAHNUNG"] as const).flatMap((art) =>
      [null, tag("2026-11-01")].map((erinnerungVom) =>
        baueMahnschreiben({ art, vermieter, bank, mieter: [max], mietsache, datum: tag("2026-12-01"), fristBis: tag("2026-12-10"), posten: [{ schluessel: "2026-11", offenCent: 80_000, faelligAm: tag("2026-11-04") }], erinnerungVom, kontoAb: null, zusatz: null }),
      ),
    ),
    ...kautionen.flatMap((bewegungen) =>
      [null, tag("2026-11-20"), tag("2026-12-01"), tag("2026-12-20")].flatMap((rueckzahlungAm) =>
        [tag("2026-11-30"), tag("2026-12-31")].map((rueckgabe) =>
          baueKautionsSchreiben({ vermieter, mieter: [max], mietsache, datum: tag("2026-12-01"), ende: rueckgabe, rueckgabe, vereinbartCent: 90_000, anlage: "KAUTIONSKONTO", bank: "Beispielbank", bewegungen, mieterKonto: null, rueckzahlungAm, vermieterBank: bank }),
        ),
      ),
    ),
  ];

  it("ich: nie „wir/uns/unser“; wir: nie „ich/mir/mein“; Name am Ende einmal; Anrede überall", () => {
    for (const b of briefe([vera])) {
      expect(alles(b)).not.toMatch(WIR);
      expect(alles(b)).toMatch(ICH);
      expect(b.unterschrift).toEqual(["Vera Vermieter"]);
      expect(b.anrede).toBe("Sehr geehrter Herr Muster,");
      expect(alles(b)).toContain("Sie erreichen mich telefonisch unter 040 123456");
      expect(alles(b)).not.toContain("Mustertext");
      expect(b.vorlage).toMatch(/^Mustertext .* \d\.\d, Stand/);
    }
    for (const b of briefe([vera, karl])) {
      expect(alles(b)).not.toMatch(ICH);
      expect(alles(b)).toMatch(WIR);
      expect(b.unterschrift).toEqual(["Vera Vermieter", "Karl Vermieter"]);
    }
    for (const b of briefe([{ ...vera, name: "Muster Grundbesitz GbR" }])) expect(alles(b)).not.toMatch(ICH);
  });
});
