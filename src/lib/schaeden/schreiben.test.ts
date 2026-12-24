import { describe, expect, it } from "vitest";
import { PDF_ZEICHEN, type Brief, type BriefVermieter } from "@/lib/schreiben/brief";
import { baueAuftrag, baueTerminankuendigung, type AuftragEingabe, type TerminEingabe } from "./schreiben";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const VERA: BriefVermieter = { name: "Vera Vermieter", personenart: "PERSON", anschrift: "Ahornallee 1\n12345 Musterstadt", vertretenDurch: null, email: null, telefon: "0123 4567" };
const GBR: BriefVermieter = { ...VERA, name: "Grundbesitz Muster GbR", personenart: "GESELLSCHAFT" };
const AUFTRAG: AuftragEingabe = {
  vermieter: [VERA],
  handwerker: { name: "Timo Zange", firma: "Rohr & Warm", anschrift: "Werkstraße 8\n04229 Leipzig" },
  ortName: "Lindenhof · WE 3",
  anschrift: { strasse: "Lindenweg 7", plz: "12345", ort: "Musterstadt" },
  datum: tag("2027-01-10"),
  titel: "Wasserhahn tropft",
  beschreibung: "Kartusche tauschen.",
  raum: "Küche",
  wunschtermin: "ab 14.01.",
  kosten: { art: "RAHMEN", betragCent: 25000 },
  vorOrt: null,
  rechnungAn: "Vera Vermieter\nAhornallee 1\n12345 Musterstadt",
  zusatz: null,
  fotos: 2,
};
const TERMIN: TerminEingabe = {
  vermieter: [VERA],
  mieter: [{ name: "Erika Muster", anrede: "FRAU" }],
  mietsache: { art: "WOHNUNG", bezeichnung: "WE 3", strasse: "Lindenweg 7", plz: "12345", ort: "Musterstadt" },
  datum: tag("2027-01-10"),
  anlass: "Tropfender Wasserhahn.",
  raum: "Küche",
  firma: "Rohr & Warm",
  termin: { terminAm: tag("2027-01-14"), terminVon: "08:00", terminBis: "10:00" },
  zusatz: null,
};
const text = (b: Brief) => [...b.empfaenger, b.betreff, b.anrede, ...b.vorTabelle, ...(b.tabelle?.zeilen.flat() ?? []), ...b.nachTabelle, b.gruss, ...b.unterschrift, ...(b.anlagen ?? [])].join("\n");

describe("Auftrag an den Handwerker", () => {
  it("Ich-Form, Kostenrahmen, Rechnungsanschrift, ohne Angaben zum Mieter", () => {
    const t = text(baueAuftrag(AUFTRAG));
    expect(t).toContain("ich beauftrage Sie");
    expect(t).toMatch(/Kostenrahmen beträgt 250,00\s€/);
    expect(t).toContain("Vera Vermieter, Ahornallee 1, 12345 Musterstadt.");
    expect(t).toContain("Termin und den Zugang mit mir ab");
    expect(t).not.toMatch(/Vor Ort/);
    expect(t).toContain("2 Fotos");
  });
  it("Angebot erteilt keinen Auftrag; Wir-Form", () => {
    const t = text(baueAuftrag({ ...AUFTRAG, vermieter: [GBR], kosten: { art: "ANGEBOT" } }));
    expect(t).toContain("wir bitten Sie um ein Angebot");
    expect(t).not.toMatch(/beauftrag|\bich\b|\bmir\b/);
  });
  it("Mieter nur, wenn ausdrücklich übergeben", () => {
    expect(text(baueAuftrag({ ...AUFTRAG, vorOrt: [{ name: "Erika Muster", telefon: "0170 1" }] }))).toContain("Vor Ort ist Erika Muster (Telefon 0170 1) Ansprechpartner.");
  });
});

describe("Terminankündigung an den Mieter", () => {
  it("Anrede, Anlass, Firma, Zeitfenster, Bitte um Rückmeldung; keine Drohung und keine Schuldfrage", () => {
    const t = text(baueTerminankuendigung(TERMIN));
    expect(t).toContain("Sehr geehrte Frau Muster,");
    expect(t).toContain("folgenden Schaden: Tropfender Wasserhahn. Ich lasse ihn");
    expect(t).toContain("Dafür kommt Rohr & Warm am 14.01.2027, zwischen 08:00 und 10:00 Uhr zu Ihnen.");
    expect(t).toContain("zur betroffenen Stelle (Küche) ermöglicht");
    expect(t).toContain("telefonisch unter 0123 4567");
    expect(t).not.toMatch(/verpflichtet|Kosten|Schadensersatz|Kündigung|rechtlich|Rechtsfolge/i);
  });
});

it("alle Zeichen der Mustertexte enthält die PDF-Schrift", () => {
  for (const b of [baueAuftrag(AUFTRAG), baueAuftrag({ ...AUFTRAG, kosten: { art: "ANGEBOT" }, vorOrt: [{ name: "A", telefon: null }, { name: "B", telefon: "1" }] }), baueTerminankuendigung(TERMIN)]) expect(text(b)).toMatch(PDF_ZEICHEN);
});
