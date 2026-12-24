// Mustertexte des Pakets „kaution“: Inhalt, Ton (keine Gebühren, Zinsen, Drohung, Kündigung) und Zeichen der PDF-Schrift.

import { describe, expect, it } from "vitest";
import { baueKautionsSchreiben, type KautionsSchreibenEingabe } from "@/lib/kaution/schreiben";
import { baueMahnschreiben, type MahnEingabe } from "@/lib/mahnwesen/schreiben";
import { PDF_ZEICHEN, type Brief } from "./brief";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const alles = (b: Brief) =>
  [...b.absender, ...b.empfaenger, b.datum, b.betreff, b.anrede, ...b.vorTabelle, ...(b.tabelle?.zeilen.flat() ?? []), ...(b.tabelle?.summen.flat() ?? []), ...(b.tabelle?.spalten.map((s) => s.titel) ?? []), ...b.nachTabelle, b.gruss, ...b.unterschrift, ...(b.anlagen ?? []), b.kopfzeile, b.unterzeile ?? "", b.vorlage].join("\n");

const gemeinsam = {
  vermieter: [
    { name: "Petra Eigen", anschrift: "Am Markt 1\n04109 Leipzig", vertretenDurch: null, email: "petra@example.com", telefon: null },
    { name: "Paul Eigen", anschrift: "Am Markt 1\n04109 Leipzig", vertretenDurch: "Petra Eigen", email: null, telefon: null },
  ],
  mieter: [{ name: "Bernd Neu" }, { name: "Carla Neu" }],
  mietsache: { art: "WOHNUNG" as const, bezeichnung: "WE 3", strasse: "Lindenweg 5", plz: "04109", ort: "Leipzig" },
};

const mahn = (art: "ERINNERUNG" | "MAHNUNG", p: Partial<MahnEingabe> = {}): MahnEingabe => ({
  ...gemeinsam,
  art,
  bank: { iban: "DE89370400440532013000", kontoinhaber: "Petra Eigen", bank: "Testbank" },
  datum: tag("2026-11-20"),
  fristBis: tag("2026-11-30"),
  posten: [
    { schluessel: "2026-10", offenCent: 90000, faelligAm: tag("2026-10-05") },
    { schluessel: "abrechnung:x", offenCent: 12345, faelligAm: tag("2026-10-15"), abrechnungsJahr: 2025 },
  ],
  erinnerungVom: null,
  kontoAb: null,
  zusatz: null,
  ...p,
});

describe("Zahlungserinnerung und Mahnung", () => {
  it("Erinnerung: freundlich, Aufstellung, Frist, Bankverbindung, gekreuzt", () => {
    const b = baueMahnschreiben(mahn("ERINNERUNG"));
    const t = alles(b);
    expect(b.anrede).toBe("Guten Tag Bernd Neu und Carla Neu,");
    expect(b.absender[0]).toBe("Petra Eigen und Paul Eigen · Am Markt 1 · 04109 Leipzig");
    expect(b.tabelle?.zeilen).toEqual([
      ["Miete Oktober 2026", "05.10.2026", "900,00\u00a0€"],
      ["Nachzahlung aus der Betriebskostenabrechnung 2025", "15.10.2026", "123,45\u00a0€"],
    ]);
    expect(t).toContain("bis zum 30.11.2026 auf das Konto von Petra Eigen, IBAN DE89 3704 0044 0532 0130 00 (Testbank)");
    expect(t).toContain("Sollte sich Ihre Zahlung mit diesem Schreiben gekreuzt haben, betrachten Sie es bitte als gegenstandslos.");
    expect(t).toContain("„Miete Oktober 2026“");
    expect(t).toContain("Mustertext Zahlungserinnerung 1.2");
    expect(t).not.toMatch(/vorbehalten/);
  });

  it("Mahnung: bestimmt, Bezug auf die Erinnerung, Vorbehalt ohne Benennung, Zusatztext", () => {
    const b = baueMahnschreiben(mahn("MAHNUNG", { erinnerungVom: tag("2026-11-10"), zusatz: "Bitte melden Sie sich bei Schwierigkeiten." }));
    const t = alles(b);
    expect(t).toContain("trotz unserer Zahlungserinnerung vom 10.11.2026");
    expect(t).toContain("spätestens bis zum 30.11.2026");
    expect(t).toContain("Weitere Rechte aus dem Mietverhältnis bleiben vorbehalten.");
    expect(t).toContain("Bitte melden Sie sich bei Schwierigkeiten.");
    expect(t).toContain("Offen insgesamt");
    expect(t).toContain("1.023,45\u00a0€");
  });

  it("keine Gebühren, keine Zinsen, keine Kündigung oder Drohung; nur Zeichen der PDF-Schrift", () => {
    for (const art of ["ERINNERUNG", "MAHNUNG"] as const) {
      const t = alles(baueMahnschreiben(mahn(art, { bank: null, kontoAb: tag("2026-01-01"), posten: [{ schluessel: "anfang", offenCent: 100, faelligAm: tag("2026-01-01") }] })));
      expect(t).not.toMatch(/Gebühr|Zins|Kündig|kündig|gerichtlich|Anwalt|Inkasso|Schufa/);
      expect(t).toContain("auf das Ihnen bekannte Konto");
      expect(t).toContain("Rückstand aus der Zeit vor dem 01.01.2026");
      expect(t).toMatch(PDF_ZEICHEN);
    }
  });
});

const kaution = (p: Partial<KautionsSchreibenEingabe> = {}): KautionsSchreibenEingabe => ({
  ...gemeinsam,
  datum: tag("2027-01-20"),
  ende: tag("2026-12-31"),
  rueckgabe: tag("2027-01-02"),
  vereinbartCent: 180000,
  anlage: "KAUTIONSKONTO",
  bank: "Sparkasse Leipzig",
  bewegungen: [
    { datum: tag("2024-01-01"), art: "EINZAHLUNG", betragCent: 60000, text: "1. Rate" },
    { datum: tag("2024-02-05"), art: "EINZAHLUNG", betragCent: 60000, text: null },
    { datum: tag("2024-03-05"), art: "EINZAHLUNG", betragCent: 60000, text: null },
    { datum: tag("2026-12-31"), art: "ZINSEN", betragCent: 1234, text: null },
    { datum: tag("2027-01-20"), art: "EINBEHALT", betragCent: 15000, grund: "NEBENKOSTEN", text: "Betriebskosten 2025" },
    { datum: tag("2027-01-20"), art: "EINBEHALT", betragCent: 20000, grund: "NK_AUSSTEHEND", text: null },
  ],
  mieterKonto: "de12 5001 0517 0648 4898 90",
  rueckzahlungAm: tag("2027-01-25"),
  ...p,
});

describe("Abrechnung der Mietkaution", () => {
  it("Ende, Rückgabe, Zinsen, Einbehalte, vorläufiger Einbehalt, Auszahlung, Aufstellung", () => {
    const b = baueKautionsSchreiben(kaution());
    const t = alles(b);
    expect(t).toContain("hat am 31.12.2026 geendet; die Mietsache haben wir am 02.01.2027 zurückerhalten");
    expect(t).toContain("Vereinbart war eine Kaution von 1.800,00\u00a0€.");
    expect(t).toContain("Zinsen von 12,34\u00a0€; sie stehen Ihnen zu und erhöhen die Kaution");
    expect(t).toContain("bei Sparkasse Leipzig angelegt");
    expect(t).toContain("Von der Kaution behalten wir 350,00\u00a0€ ein: Nachzahlung aus einer Nebenkostenabrechnung: Betriebskosten 2025 (150,00\u00a0€)");
    expect(t).toContain("ist vorläufig");
    expect(t).toContain("Es ergibt sich ein Betrag von 1.462,34\u00a0€ zu Ihren Gunsten. Wir überweisen ihn am 25.01.2027 auf Ihr Konto IBAN DE12 5001 0517 0648 4898 90.");
    expect(b.tabelle?.zeilen).toHaveLength(6);
    expect(b.tabelle?.summen.at(-1)).toEqual(["Auszuzahlen", "1.462,34\u00a0€"]);
    expect(t).toMatch(PDF_ZEICHEN);
    expect(t).not.toMatch(/angemessen|Kündig/);
  });

  it("ohne Einbehalt und ohne Bankverbindung; vollständig verrechnet", () => {
    const ohne = alles(baueKautionsSchreiben(kaution({ bewegungen: kaution().bewegungen.slice(0, 3), mieterKonto: null, rueckzahlungAm: null })));
    expect(ohne).toContain("Wir behalten von der Kaution nichts ein.");
    expect(ohne).toContain("Bitte teilen Sie uns die Bankverbindung mit");
    const verrechnet = alles(
      baueKautionsSchreiben(kaution({ bewegungen: [{ datum: tag("2024-01-01"), art: "EINZAHLUNG", betragCent: 50000, text: null }, { datum: tag("2027-01-20"), art: "EINBEHALT", betragCent: 50000, grund: "MIETE", text: "Dezember 2026" }] })),
    );
    expect(verrechnet).toContain("vollständig verrechnet");
    expect(verrechnet).toMatch(PDF_ZEICHEN);
  });
});
