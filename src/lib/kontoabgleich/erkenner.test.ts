import { describe, expect, it } from "vitest";
import { erkenne } from "./erkenner";
import { grundsteuerPasst } from "./erkenner/sonstige";
import { passendeKautionsBetraege } from "./kaution";
import { leseDarlehen, leseGrundsteuer, leseHausgeld, leseNkAbrechnung } from "./muster";
import { grundText } from "./texte";
import type { ErkennUmsatz, Kontext, KontextMietverhaeltnis } from "./typen";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

function umsatz(p: Partial<ErkennUmsatz> & { betragCent: number; zweck: string }): ErkennUmsatz {
  return { nr: 2, datum: d("2026-12-01"), wertstellung: null, gegenseite: "", buchungstext: "", iban: "DE02120300000000202051", konto: null, kategorie: null, ibanHash: null, ...p };
}

const mvErika: KontextMietverhaeltnis = {
  id: "mv1",
  wohnungId: "w1",
  beginn: d("2024-01-01"),
  ende: null,
  stufen: [{ gueltigAb: d("2024-01-01"), kaltmieteCent: 50000, nebenkostenVorauszahlungCent: 9000 }],
  anpassungen: [],
  aeltesteOffeneCent: null,
  offeneAbrechnungen: [{ id: "abr1", jahr: 2024, offenCent: -15319 }],
  ibans: [{ hash: "h-erika", gueltigBis: null }],
  mieterNamen: ["erikabeispiel"],
};
const mvHans: KontextMietverhaeltnis = {
  ...mvErika,
  id: "mv0",
  beginn: d("2020-01-01"),
  ende: d("2023-12-31"),
  offeneAbrechnungen: [{ id: "abr0", jahr: 2024, offenCent: 26777 }],
  ibans: [{ hash: "h-hans", gueltigBis: d("2023-12-31") }],
  mieterNamen: ["hansvormieter"],
};

const ctx: Kontext = {
  mietverhaeltnisse: [mvErika, mvHans],
  darlehen: [{ id: "dl1", nummer: "6040000101", ibans: ["h-bank"], nummernGemerkt: [], restschuldStand: null }],
  hausgeld: [
    { vertragsnummer: "3310000001", wohnungId: "w1", ibanHash: "h-hv", betragCent: 89000 },
    { vertragsnummer: "3310000002", wohnungId: "w2", ibanHash: "h-hv", betragCent: 74500 },
  ],
  grundsteuern: [{ wohnungId: "w1", jahr: 2026, betragCent: 16944, aktenzeichen: "501000000001" }],
  grundsteuerZuordnungen: [{ kassenzeichen: "501000000001", wohnungId: "w1", ibanHash: "h-gem" }],
};

const RATE = "Rechnung Darl-Leist. 6040000101 01.11.2026- 30.11.20 Saldo: 79.149,95 Tilg.: 116,48 Zins/Entg: 270,17";

describe("Muster im Verwendungszweck", () => {
  it("Darlehensrate: Nummer, Saldo, Tilgung, Zins", () => {
    expect(leseDarlehen(RATE)).toEqual({ nummer: "6040000101", saldoCent: 7914995, tilgungCent: 11648, zinsCent: 27017 });
    expect(leseDarlehen("Darlehen 123456 Tilg. 1,00 Tilg. 2,00").tilgungCent).toBeNull();
  });
  it("Hausgeld: Vertragsnummer, Monat, Hausgeld, Rücklage", () => {
    expect(leseHausgeld("33.10000001-10.26 Hausgeld 686,56 Ruecklage 203,44 2 TEILBETRAEGE")).toEqual({
      vertragsnummer: "33.10000001",
      monat: "2026-10",
      hausgeldCent: 68656,
      ruecklageCent: 20344,
    });
  });
  it("Nebenkostenabrechnung mit Jahr, auch ohne Leerzeichen", () => {
    expect(leseNkAbrechnung("Nebenkostenabrechnung 2024")).toEqual({ treffer: true, jahr: 2024 });
    expect(leseNkAbrechnung("Miete+Nebenkosten Musterstr. 4 App 614 +Nebenkostenabrechnung2023")).toEqual({ treffer: true, jahr: 2023 });
    expect(leseNkAbrechnung("Miete + Nebenkosten").treffer).toBe(false);
  });
  it("Grundsteuer: Kassenzeichen und Jahr", () => {
    expect(leseGrundsteuer("501000000001/Grundsteuer Rate 2026")).toEqual({ treffer: true, kassenzeichen: "501000000001", jahr: 2026 });
    expect(grundsteuerPasst(4236, 16944)).toBe(true);
    expect(grundsteuerPasst(4237, 16945)).toBe(true);
    expect(grundsteuerPasst(4300, 16944)).toBe(false);
  });
});

describe("Mietzahlung", () => {
  it("bekannte IBAN und Warmmiete → sicher", () => {
    const v = erkenne(umsatz({ betragCent: 59000, zweck: "Miete + Nebenkosten", ibanHash: "h-erika" }), ctx);
    expect(v).toMatchObject({ art: "MIETE", sicher: true, ziel: { mietverhaeltnisId: "mv1" } });
  });
  it("Zahlung am letzten Werktag des Vormonats (Soll des Folgemonats) → sicher", () => {
    const stufen = [
      { gueltigAb: d("2024-01-01"), kaltmieteCent: 50000, nebenkostenVorauszahlungCent: 9000 },
      { gueltigAb: d("2027-01-01"), kaltmieteCent: 52000, nebenkostenVorauszahlungCent: 9000 },
    ];
    const v = erkenne(umsatz({ datum: d("2026-12-30"), betragCent: 61000, zweck: "Miete", ibanHash: "h-erika" }), { ...ctx, mietverhaeltnisse: [{ ...mvErika, stufen }] });
    expect(v).toMatchObject({ art: "MIETE", sicher: true });
  });
  it("Betrag weicht ab → Vorschlag mit Begründung", () => {
    const v = erkenne(umsatz({ betragCent: 58000, zweck: "Miete", ibanHash: "h-erika" }), ctx);
    expect(v).toMatchObject({ art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: "mv1" } });
    expect(v.gruende.map((g) => g.code)).toContain("betrag_weicht_ab");
    expect(grundText(v.gruende[1])).toMatch(/weicht ab/);
  });
  it("unbekannte IBAN → nur Vorschlag (Name passt), nie sicher", () => {
    const v = erkenne(umsatz({ betragCent: 59000, zweck: "Miete Dezember", gegenseite: "Erika Beispiel", ibanHash: "h-fremd" }), ctx);
    expect(v).toMatchObject({ art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: "mv1" } });
    expect(v.gruende.map((g) => g.code)).toEqual(["iban_unbekannt", "name_passt"]);
  });
  it("andere Person zahlt (unbekannte IBAN, fremder Name): Vorschlag über die Warmmiete", () => {
    const v = erkenne(umsatz({ betragCent: 59000, zweck: "Musterstr. 2", gegenseite: "Paul Zahler", ibanHash: null }), ctx);
    expect(v).toMatchObject({ art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: "mv1" } });
    expect(v.gruende.map((g) => g.code)).toContain("warmmiete_passt");
  });
  it("Miete plus Nachzahlung → Vorschlag mit Aufteilung, nie automatisch", () => {
    const v = erkenne(
      umsatz({ betragCent: 63726, datum: d("2025-01-01"), zweck: "Miete+Nebenkosten Musterstr. 4 App 614 +Nebenkostenabrechnung2023", ibanHash: "h-erika" }),
      ctx,
    );
    expect(v).toMatchObject({ art: "MIETE_MIT_NACHZAHLUNG", sicher: false, ziel: { mieteCent: 59000, nachzahlungCent: 4726 } });
  });
  it("IBAN eines beendeten Mietverhältnisses zahlt keine Miete mehr", () => {
    const v = erkenne(umsatz({ betragCent: 59000, zweck: "Miete", gegenseite: "X", ibanHash: "h-hans", datum: d("2026-12-01") }), { ...ctx, mietverhaeltnisse: [mvHans] });
    expect(v.sicher).toBe(false);
    expect(v.gruende.map((g) => g.code)).toContain("iban_abgelaufen");
  });
});

describe("Nebenkostenabrechnung", () => {
  it("Erstattung an die bekannte IBAN, Betrag = offenes Guthaben → sicher", () => {
    const v = erkenne(umsatz({ betragCent: -15319, zweck: "Nebenkostenabrechnung 2024", ibanHash: "h-erika" }), ctx);
    expect(v).toMatchObject({ art: "NK_ABRECHNUNG", sicher: true, ziel: { abrechnungId: "abr1", jahr: 2024 } });
  });
  it("Nachzahlung des Vormieters nach dem Auszug (IBAN bleibt bekannt) → sicher", () => {
    const v = erkenne(umsatz({ betragCent: 26777, zweck: "Nebenkostenabrechnung 2024", ibanHash: "h-hans", gegenseite: "Hans Vormieter" }), ctx);
    expect(v).toMatchObject({ art: "NK_ABRECHNUNG", sicher: true, ziel: { mietverhaeltnisId: "mv0" } });
  });
  it("Betrag passt nicht → Vorschlag", () => {
    const v = erkenne(umsatz({ betragCent: -15000, zweck: "Nebenkostenabrechnung 2024", ibanHash: "h-erika" }), ctx);
    expect(v).toMatchObject({ art: "NK_ABRECHNUNG", sicher: false });
    expect(v.gruende.map((g) => g.code)).toContain("abrechnung_fehlt");
  });
  it("unbekannte IBAN → nie sicher", () => {
    const v = erkenne(umsatz({ betragCent: -15319, zweck: "Nebenkostenabrechnung 2024", gegenseite: "Erika Beispiel", ibanHash: "h-neu" }), ctx);
    expect(v).toMatchObject({ art: "NK_ABRECHNUNG", sicher: false, ziel: { mietverhaeltnisId: "mv1" } });
  });
});

describe("Darlehensrate", () => {
  it("bekannte IBAN, Nummer passt, Tilgung + Zins = Betrag → sicher mit Saldo", () => {
    const v = erkenne(umsatz({ betragCent: -38665, zweck: RATE, ibanHash: "h-bank" }), ctx);
    expect(v).toMatchObject({ art: "DARLEHEN", sicher: true, ziel: { darlehenId: "dl1", zinsCent: 27017, tilgungCent: 11648, saldoCent: 7914995 } });
  });
  it("Summe stimmt nicht → kein sicherer Treffer", () => {
    const v = erkenne(umsatz({ betragCent: -38600, zweck: RATE, ibanHash: "h-bank" }), ctx);
    expect(v).toMatchObject({ art: "DARLEHEN", sicher: false });
    expect(v.ziel.zinsCent).toBeUndefined();
    expect(v.gruende.map((g) => g.code)).toContain("summe_stimmt_nicht");
  });
  it("erfasste Nummer mit Buchstaben im Zweck (DL-4471-0815) → sicher", () => {
    const c = { ...ctx, darlehen: [{ id: "dl2", nummer: "DL44710815", ibans: ["h-bank"], nummernGemerkt: [], restschuldStand: null }] };
    const v = erkenne(umsatz({ betragCent: -72000, zweck: "Darl-Leist. DL-4471-0815 Saldo: 131.931,40 Tilg.: 518,60 Zins/Entg: 201,40", ibanHash: "h-bank" }), c);
    expect(v).toMatchObject({ art: "DARLEHEN", sicher: true, ziel: { darlehenId: "dl2", vertragsnummer: "DL44710815" } });
  });
  it("unbekannte IBAN → Vorschlag (Darlehen über die Nummer)", () => {
    const v = erkenne(umsatz({ betragCent: -38665, zweck: RATE, ibanHash: "h-neu" }), ctx);
    expect(v).toMatchObject({ art: "DARLEHEN", sicher: false, ziel: { darlehenId: "dl1" } });
  });
});

describe("Hausgeld, Sonderumlage, Abrechnungsergebnis", () => {
  it("bekannte Vertragsnummer und IBAN, Summe stimmt, Betrag wie bisher → sicher mit Rücklagenanteil", () => {
    const v = erkenne(umsatz({ betragCent: -89000, zweck: "33.10000001-10.26 Hausgeld 686,56 Ruecklage 203,44 2 TEILBETRAEGE", ibanHash: "h-hv" }), ctx);
    expect(v).toMatchObject({ art: "HAUSGELD", sicher: true, ziel: { wohnungId: "w1", ruecklageCent: 20344, hausgeldCent: 68656, monat: "2026-10" } });
  });
  it("Summe stimmt nicht → Vorschlag ohne Rücklagenanteil", () => {
    const v = erkenne(umsatz({ betragCent: -89000, zweck: "33.10000001-10.26 Hausgeld 686,56 Ruecklage 200,00", ibanHash: "h-hv" }), ctx);
    expect(v).toMatchObject({ art: "HAUSGELD", sicher: false });
    expect(v.ziel.ruecklageCent).toBeUndefined();
  });
  it("neuer Betrag (Wirtschaftsplan) → Vorschlag", () => {
    const v = erkenne(umsatz({ betragCent: -90000, zweck: "33.10000001-01.27 Hausgeld 690,00 Ruecklage 210,00", ibanHash: "h-hv" }), ctx);
    expect(v).toMatchObject({ art: "HAUSGELD", sicher: false });
    expect(v.gruende.map((g) => g.code)).toContain("hausgeld_neu");
  });
  it("unbekannte Vertragsnummer → Vorschlag zum Zuordnen", () => {
    const v = erkenne(umsatz({ betragCent: -50000, zweck: "33.99999999-10.26 Hausgeld 400,00 Ruecklage 100,00", ibanHash: "h-hv" }), ctx);
    expect(v).toMatchObject({ art: "HAUSGELD", sicher: false, ziel: { vertragsnummer: "3399999999" } });
    expect(v.ziel.wohnungId).toBeUndefined();
  });
  it("Sonderumlage und Abrechnungsergebnis: nie automatisch", () => {
    const s = erkenne(umsatz({ betragCent: -167273, zweck: "33.10000001-Sonderumlage - Dachsanierung Sonderumlage", ibanHash: "h-hv" }), ctx);
    expect(s).toMatchObject({ art: "SONDERUMLAGE", sicher: false, ziel: { wohnungId: "w1", kategorie: "INSTANDHALTUNG" } });
    const e = erkenne(umsatz({ betragCent: 62302, zweck: "33.10000002-WEG Abrechnung 2024 Abrechnungsergebnis", ibanHash: "h-hv" }), ctx);
    expect(e).toMatchObject({ art: "WEG_ERGEBNIS", sicher: false, ziel: { wohnungId: "w2", jahr: 2024 } });
  });
});

describe("Grundsteuer, Kaution, Bankzins, unbekannt", () => {
  it("Grundsteuer: gemerktes Kassenzeichen, bekannte IBAN, Vierteljahresrate → sicher", () => {
    const v = erkenne(umsatz({ betragCent: -4236, zweck: "501000000001/Grundsteuer Rate 2026", ibanHash: "h-gem" }), ctx);
    expect(v).toMatchObject({ art: "GRUNDSTEUER", sicher: true, ziel: { wohnungId: "w1", jahr: 2026 } });
  });
  it("Grundsteuer: Betrag passt nicht oder IBAN unbekannt → Vorschlag", () => {
    expect(erkenne(umsatz({ betragCent: -5000, zweck: "501000000001/Grundsteuer Rate 2026", ibanHash: "h-gem" }), ctx).sicher).toBe(false);
    expect(erkenne(umsatz({ betragCent: -4236, zweck: "501000000001/Grundsteuer Rate 2026", ibanHash: "h-x" }), ctx).sicher).toBe(false);
  });
  it("Kaution: Eingang ohne passende offene Rate → Vorschlag", () => {
    const v = erkenne(umsatz({ betragCent: 150000, zweck: "Kaution Musterstr. 2", ibanHash: "h-erika" }), ctx);
    expect(v).toMatchObject({ art: "KAUTION", sicher: false, ziel: { mietverhaeltnisId: "mv1" } });
  });
  it("Kaution: bekannte IBAN und Betrag einer offenen Rate → sicher; über den Namen nie", () => {
    const passend = passendeKautionsBetraege({ vereinbartCent: 150000, beginn: d("2024-01-01"), anlage: null, bewegungen: [] });
    expect(passend.sort((a, b) => a - b)).toEqual([50000, 100000, 150000]);
    const c = { ...ctx, mietverhaeltnisse: [{ ...mvErika, kaution: { passend, guthabenCent: 0 } }, mvHans] };
    expect(erkenne(umsatz({ betragCent: 50000, zweck: "Kaution 1. Rate", ibanHash: "h-erika" }), c)).toMatchObject({ art: "KAUTION", sicher: true });
    expect(erkenne(umsatz({ betragCent: 50000, zweck: "Kaution 1. Rate", gegenseite: "Erika Beispiel", ibanHash: "h-neu" }), c)).toMatchObject({ art: "KAUTION", sicher: false });
    const teil = passendeKautionsBetraege({ vereinbartCent: 150000, beginn: d("2024-01-01"), anlage: null, bewegungen: [{ datum: d("2024-01-01"), art: "EINZAHLUNG", betragCent: 50000 }] });
    expect(teil.sort((a, b) => a - b)).toEqual([50000, 100000]);
    expect(passendeKautionsBetraege({ vereinbartCent: 150000, beginn: d("2024-01-01"), anlage: "BUERGSCHAFT", bewegungen: [] })).toEqual([]);
  });
  it("Kaution: Ausgang an eine unbekannte IBAN → Weiterleitung (nicht buchen); an den Mieter → Rückzahlung, nie automatisch", () => {
    expect(erkenne(umsatz({ betragCent: -150000, zweck: "Kaution Beispiel", ibanHash: "h-kautionskonto" }), ctx)).toMatchObject({ art: "KAUTION_WEITERLEITUNG", sicher: false, ziel: {} });
    expect(erkenne(umsatz({ betragCent: -150000, zweck: "Rueckzahlung Kaution", ibanHash: "h-erika" }), ctx)).toMatchObject({ art: "KAUTION", sicher: false, ziel: { mietverhaeltnisId: "mv1" } });
    const c = { ...ctx, mietverhaeltnisse: [mvErika, { ...mvHans, kaution: { passend: [], guthabenCent: 120000 } }] };
    expect(erkenne(umsatz({ betragCent: -120000, zweck: "Kaution zurueck", gegenseite: "Hans Vormieter", ibanHash: "h-neu", datum: d("2024-02-01") }), c)).toMatchObject({ art: "KAUTION", ziel: { mietverhaeltnisId: "mv0" } });
  });
  it("Habenzins ohne IBAN → ohne Bezug; Sonstiges → unbekannt", () => {
    expect(erkenne(umsatz({ betragCent: 847, zweck: "Habenzins", iban: null }), ctx).art).toBe("OHNE_BEZUG");
    expect(erkenne(umsatz({ betragCent: -1999, zweck: "Einkauf", iban: null }), ctx).art).toBe("UNBEKANNT");
  });
});
