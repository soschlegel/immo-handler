// Paket „schreiben“: Empfänger-Anschrift nach Auszug, Reihenfolge von Erinnerung und Mahnung, Zeitformen der
// Kautionsabrechnung und Bankverbindung bei Auszahlungen.

import { describe, expect, it } from "vitest";
import { baueKautionsSchreiben, type KautionsSchreibenEingabe } from "@/lib/kaution/schreiben";
import { MELDUNG_VOR_AUSZUG, vorDemAuszug, zeitform } from "@/lib/kaution/zeitpunkt";
import { bezugsErinnerung, erinnerungNachMahnungHinweis, MELDUNG_ERST_ERINNERUNG, mindestTage, pruefeMahnung, standAm, type VerlaufsEintrag } from "@/lib/mahnwesen/reihenfolge";
import { baueMahnschreiben } from "@/lib/mahnwesen/schreiben";
import { baueSchreiben, type SchreibenEingabe } from "@/lib/nebenkosten/schreiben";
import { briefRahmen, PDF_ZEICHEN, type Brief } from "./brief";
import { empfaengerAnschrift, HINWEIS_NEUE_ANSCHRIFT_FEHLT, nachMietende, neueAnschriftVorhanden } from "./empfaenger";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const alles = (b: Brief) => [...b.empfaenger, ...b.vorTabelle, ...b.nachTabelle].join("\n");
const mietsache = { art: "WOHNUNG" as const, bezeichnung: "OG", strasse: "Ulmenstraße 8", plz: "09111", ort: "Chemnitz" };
const neu = { strasse: "Birkenstraße 4", plz: "09112", ort: "Chemnitz" };
const vermieter = [{ name: "Anna Beispiel", anschrift: "Beispielweg 1, 20095 Hamburg", vertretenDurch: null, email: null, telefon: null }];
const bank = { iban: "DE02120300000000202051", kontoinhaber: "Anna Beispiel", bank: "Beispielbank" };

describe("Empfänger-Anschrift", () => {
  it("bis einschließlich zum Ende an die Mietsache", () => {
    const e = empfaengerAnschrift({ mietsache, ende: tag("2025-04-30"), neu }, tag("2025-04-30"));
    expect(e).toEqual({ anschrift: mietsache, quelle: "mietsache", hinweis: null });
    expect(empfaengerAnschrift({ mietsache, ende: null, neu }, tag("2030-01-01")).quelle).toBe("mietsache");
  });

  it("nach dem Ende an die Anschrift nach Auszug", () => {
    const e = empfaengerAnschrift({ mietsache, ende: tag("2025-04-30"), neu: { strasse: " Birkenstraße 4 ", plz: "09112", ort: "Chemnitz" } }, tag("2026-02-01"));
    expect(e).toEqual({ anschrift: neu, quelle: "nach_auszug", hinweis: null });
    const b = briefRahmen({ titel: "Mahnung", vermieter, mieter: [{ name: "Volker Vormieter" }], mietsache, datum: tag("2026-02-01"), empfaenger: e.anschrift });
    expect(b.empfaenger).toEqual(["Volker Vormieter", "Birkenstraße 4", "09112 Chemnitz"]);
  });

  it("nach dem Ende ohne neue Anschrift: Mietsache mit Hinweis, nie still", () => {
    for (const n of [null, { strasse: "Birkenstraße 4", plz: null, ort: null }, { strasse: "  ", plz: "1", ort: "X" }]) {
      const e = empfaengerAnschrift({ mietsache, ende: tag("2025-04-30"), neu: n }, tag("2026-02-01"));
      expect(e.quelle).toBe("mietsache_ohne_neue");
      expect(e.anschrift).toBe(mietsache);
      expect(e.hinweis).toBe(HINWEIS_NEUE_ANSCHRIFT_FEHLT);
    }
    expect(HINWEIS_NEUE_ANSCHRIFT_FEHLT).toMatch(PDF_ZEICHEN);
  });

  it("Hilfsregeln", () => {
    expect(nachMietende(tag("2025-04-30"), tag("2025-05-01"))).toBe(true);
    expect(nachMietende(tag("2025-04-30"), tag("2025-04-30"))).toBe(false);
    expect(neueAnschriftVorhanden({ strasse: "A", plz: null, ort: "B" })).toBe(true);
    expect(neueAnschriftVorhanden(null)).toBe(false);
  });

  it("Schreiben zur Nebenkostenabrechnung nutzt dieselbe Anschrift", () => {
    const s = baueSchreiben(nk({ empfaenger: neu }));
    expect(s.empfaenger).toEqual(["Volker Vormieter", "Birkenstraße 4", "09112 Chemnitz"]);
    expect(baueSchreiben(nk()).empfaenger).toEqual(["Volker Vormieter", "Ulmenstraße 8", "09111 Chemnitz"]);
  });
});

function nk(p: Partial<SchreibenEingabe> = {}): SchreibenEingabe {
  return {
    vermieter,
    bank,
    mieter: [{ name: "Volker Vormieter" }],
    mietsache,
    zeitraum: { von: tag("2025-01-01"), bis: tag("2025-12-31") },
    mietzeit: { von: tag("2025-01-01"), bis: tag("2025-04-30") },
    kostenCent: 50_000,
    co2AbzugCent: 0,
    vorauszahlungenCent: 60_000,
    ergebnisCent: -10_000,
    datum: tag("2026-02-01"),
    faelligAm: tag("2026-03-03"),
    ersatzAufteilung: false,
    neueVorauszahlung: null,
    ...p,
  };
}

describe("Bankverbindung bei Auszahlung", () => {
  it("Guthaben der Nebenkostenabrechnung nennt die Bankverbindung des Vermieters, wenn hinterlegt", () => {
    const t = baueSchreiben(nk()).nachTabelle.join("\n");
    expect(t).toContain("Meine Bankverbindung: Anna Beispiel, IBAN DE02 1203 0000 0000 2020 51 (Beispielbank).");
    expect(baueSchreiben(nk({ bank: null })).nachTabelle.join("\n")).not.toContain("Bankverbindung:");
    expect(t).toMatch(PDF_ZEICHEN);
  });
});

const e = (art: "ERINNERUNG" | "MAHNUNG", datum: string, fristBis: string, erledigtAm: string | null = null): VerlaufsEintrag => ({
  art,
  datum: tag(datum),
  fristBis: tag(fristBis),
  erledigtAm: erledigtAm ? tag(erledigtAm) : null,
});

describe("Reihenfolge Zahlungserinnerung – Mahnung", () => {
  const verlauf = [e("ERINNERUNG", "2026-12-23", "2027-01-02")];

  it("Mahnung am Tag der Erinnerung: ohne Bestätigung abgewiesen", () => {
    const r = pruefeMahnung(verlauf, tag("2026-12-23"), 7, false);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.feld).toBe("trotzFrist");
    expect(!r.ok && r.meldung).toContain("läuft noch bis 02.01.2027");
    expect(!r.ok && r.meldung).toContain("ab dem 03.01.2027");
  });

  it("mit Bestätigung: Frist der Mahnung muss nach der Frist der Erinnerung enden", () => {
    const kurz = pruefeMahnung(verlauf, tag("2026-12-23"), 7, true);
    expect(!kurz.ok && kurz.feld).toBe("fristTage");
    expect(!kurz.ok && kurz.meldung).toContain("mindestens 11 Tage");
    expect(mindestTage(tag("2026-12-23"), tag("2027-01-02"))).toBe(11);
    const ok = pruefeMahnung(verlauf, tag("2026-12-23"), 11, true);
    expect(ok.ok && ok.fristBis.toISOString().slice(0, 10)).toBe("2027-01-03");
    expect(ok.ok && ok.fristLaeuft).toBe(true);
  });

  it("nach Ablauf der Frist ohne Bestätigung; Bezug ist die Erinnerung", () => {
    const r = pruefeMahnung(verlauf, tag("2027-01-05"), 7, false);
    expect(r.ok).toBe(true);
    expect(r.ok && r.fristBis.toISOString().slice(0, 10)).toBe("2027-01-12");
    expect(r.ok && r.erinnerung.datum.toISOString().slice(0, 10)).toBe("2026-12-23");
    expect(r.ok && r.fristLaeuft).toBe(false);
  });

  it("ohne Erinnerung, mit erledigter Erinnerung oder vordatiert vor die Erinnerung: abgewiesen", () => {
    expect(pruefeMahnung([], tag("2027-01-05"), 7, true)).toEqual({ ok: false, meldung: MELDUNG_ERST_ERINNERUNG });
    expect(pruefeMahnung([e("ERINNERUNG", "2026-12-23", "2027-01-02", "2026-12-28")], tag("2027-01-05"), 7, true).ok).toBe(false);
    const vor = pruefeMahnung(verlauf, tag("2026-12-20"), 30, true);
    expect(!vor.ok && vor.feld).toBe("datum");
  });

  it("jüngste offene Erinnerung bis zum Datum; Stand nie in der Zukunft", () => {
    const v = [e("ERINNERUNG", "2026-10-10", "2026-10-20"), e("ERINNERUNG", "2026-12-23", "2027-01-02")];
    expect(bezugsErinnerung(v, tag("2026-12-01"))?.datum.toISOString().slice(0, 10)).toBe("2026-10-10");
    expect(bezugsErinnerung(v, tag("2027-01-10"))?.datum.toISOString().slice(0, 10)).toBe("2026-12-23");
    expect(standAm(tag("2027-01-10"), tag("2026-12-23")).toISOString().slice(0, 10)).toBe("2026-12-23");
    expect(standAm(tag("2026-12-01"), tag("2026-12-23")).toISOString().slice(0, 10)).toBe("2026-12-01");
  });

  it("Hinweis vor einer Erinnerung bei offener Mahnung", () => {
    expect(erinnerungNachMahnungHinweis([e("MAHNUNG", "2026-12-01", "2026-12-08")])).toContain("offene Mahnung vom 01.12.2026");
    expect(erinnerungNachMahnungHinweis([e("MAHNUNG", "2026-12-01", "2026-12-08", "2026-12-05")])).toBeNull();
  });

  it("Mahnung nennt Erinnerung, Stand und das Datum für Einwände", () => {
    const b = baueMahnschreiben({
      art: "MAHNUNG",
      vermieter,
      bank,
      mieter: [{ name: "Aylin Demir" }],
      mietsache,
      datum: tag("2027-01-05"),
      standAm: tag("2027-01-05"),
      fristBis: tag("2027-01-12"),
      posten: [{ schluessel: "2026-12", offenCent: 125_000, faelligAm: tag("2026-12-03") }],
      erinnerungVom: tag("2026-12-23"),
      kontoAb: null,
      zusatz: null,
    });
    const t = alles(b);
    expect(t).toContain("trotz meiner Zahlungserinnerung vom 23.12.2026");
    expect(t).toContain("(Stand 05.01.2027)");
    expect(t).toContain("spätestens bis zum 12.01.2027");
    expect(t).toContain("nicht für geschuldet, teilen Sie mir das bitte bis zum 12.01.2027 mit.");
    expect(t).toMatch(PDF_ZEICHEN);
  });
});

const kaution = (p: Partial<KautionsSchreibenEingabe> = {}): KautionsSchreibenEingabe => ({
  vermieter,
  mieter: [{ name: "Lena Auszug" }],
  mietsache,
  datum: tag("2026-12-23"),
  ende: tag("2026-12-31"),
  rueckgabe: tag("2026-12-31"),
  vereinbartCent: 147_200,
  anlage: "KAUTIONSKONTO",
  bank: "Sparkasse",
  bewegungen: [
    { datum: tag("2024-01-01"), art: "EINZAHLUNG", betragCent: 147_200, text: null },
    { datum: tag("2026-12-23"), art: "EINBEHALT", betragCent: 27_000, grund: "MIETE", text: null },
  ],
  mieterKonto: null,
  rueckzahlungAm: tag("2026-12-23"),
  vermieterBank: bank,
  ...p,
});

describe("Kautionsabrechnung: nichts als geschehen, was noch nicht geschehen ist", () => {
  it("vor dem Auszug: Ende und Rückgabe als bevorstehend, Rückzahlung heute, Vorbehalt", () => {
    const t = alles(baueKautionsSchreiben(kaution()));
    expect(t).toContain("endet am 31.12.2026; die Rückgabe der Mietsache ist für den 31.12.2026 vorgesehen");
    expect(t).not.toContain("zurückerhalten");
    expect(t).not.toContain("geendet");
    expect(t).toContain("Ich überweise ihn heute.");
    expect(t).toContain("Ansprüche aus ihrem Zustand bei der Rückgabe bleiben vorbehalten");
    expect(t).toContain("Meine Bankverbindung: Anna Beispiel, IBAN DE02 1203 0000 0000 2020 51 (Beispielbank).");
    expect(t).toMatch(PDF_ZEICHEN);
  });

  it("nach dem Auszug: Vergangenheit nur für Geschehenes, kein Vorbehalt", () => {
    const t = alles(baueKautionsSchreiben(kaution({ datum: tag("2027-01-10"), rueckzahlungAm: tag("2027-01-08") })));
    expect(t).toContain("hat am 31.12.2026 geendet; die Mietsache habe ich am 31.12.2026 zurückerhalten");
    expect(t).toContain("Ich habe ihn am 08.01.2027 überwiesen.");
    expect(t).not.toContain("vorbehalten");
    const spaeter = alles(baueKautionsSchreiben(kaution({ datum: tag("2027-01-10"), rueckzahlungAm: tag("2027-01-15"), vermieterBank: null })));
    expect(spaeter).toContain("Ich überweise ihn am 15.01.2027.");
    expect(spaeter).not.toContain("Bankverbindung:");
  });

  it("Regel „vor dem Auszug“ und Zeitform", () => {
    expect(vorDemAuszug({ datum: tag("2026-12-23"), ende: tag("2026-12-31"), rueckgabe: null })).toBe(true);
    expect(vorDemAuszug({ datum: tag("2026-12-31"), ende: tag("2026-12-31"), rueckgabe: tag("2026-12-31") })).toBe(false);
    expect(vorDemAuszug({ datum: tag("2027-01-01"), ende: tag("2026-12-31"), rueckgabe: null })).toBe(false);
    expect(vorDemAuszug({ datum: tag("2026-12-20"), ende: tag("2026-12-31"), rueckgabe: tag("2026-12-15") })).toBe(false);
    expect(zeitform(tag("2026-12-22"), tag("2026-12-23"))).toBe("vergangen");
    expect(zeitform(tag("2026-12-23"), tag("2026-12-23"))).toBe("heute");
    expect(zeitform(tag("2026-12-24"), tag("2026-12-23"))).toBe("kuenftig");
    expect(MELDUNG_VOR_AUSZUG).toMatch(PDF_ZEICHEN);
  });
});
