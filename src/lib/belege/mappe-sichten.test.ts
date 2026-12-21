// Jahresmappe in den Sichten „steuerlich“ und „angefallen“ (Paket „sichten“): wo steht was, Vermerke, Lücken und
// Summen ohne Doppelzählung. Die Rohdaten enthalten alle Jahre (wie die Kandidaten des Dienstes).

import { describe, expect, it } from "vitest";
import type { Sicht } from "./jahr";
import { baueJahresmappe } from "./mappe";
import { abrechnung, beleg, buchung, daten, dokument, tag } from "./test-daten";
import type { Jahresmappe, MappenAbrechnung, MappenBuchung, MappenDokument } from "./typen";
import { uebersichtZeilen } from "./uebersicht";
import { abrechnungVermerke, buchungVermerke, dokumentVermerke } from "./vermerke";

// Rechnung Dezember 2025, bezahlt Januar 2026
const heizung = dokument("r-heiz", { titel: "Rechnung Heizung", datum: tag("2025-12-18"), buchungen: [{ id: "b-heiz", datum: tag("2026-01-08") }] });
// Rechnung ohne Zahlung
const offen = dokument("r-offen", { titel: "Rechnung Maler", datum: tag("2025-10-01") });
// Jahresabrechnung 2025, Dokument im April 2026, Nachzahlung im März 2026 mit dem Abrechnungsdokument als Beleg
const hgDok = dokument("d-hg", {
  kategorie: "ABRECHNUNG",
  titel: "Hausgeldabrechnung 2025",
  datum: tag("2026-02-20"),
  abrechnungId: "a-hg",
  abrechnungJahr: 2025,
  buchungen: [{ id: "b-nach", datum: tag("2026-03-15") }],
});
const hgAnlage = dokument("d-hg-anl", { kategorie: "ABRECHNUNG", titel: "Einzelaufstellung", datum: tag("2026-02-20"), abrechnungId: "a-hg", abrechnungJahr: 2025 });
// Nebenkostenabrechnung 2025 mit Guthaben, keine Zahlung erfasst
const nkDok = dokument("d-nk", { kategorie: "ABRECHNUNG", titel: "Nebenkosten 2025", datum: tag("2026-05-01"), abrechnungId: "a-nk", abrechnungJahr: 2025 });
// Dokument ohne Belegdatum, ohne Buchung (hochgeladen 2026)
const notiz = dokument("d-notiz", { kategorie: "SONSTIGES", titel: "Notiz", datum: null, erstelltAm: new Date("2026-02-01T09:00:00Z") });
// Beleg mit zwei Buchungen in verschiedenen Jahren (Abschlag 2025, Rest 2026)
const dach = dokument("r-dach", {
  titel: "Rechnung Dach",
  datum: tag("2025-11-10"),
  buchungen: [
    { id: "b-dach1", datum: tag("2025-11-20") },
    { id: "b-dach2", datum: tag("2026-01-20") },
  ],
});

const roh = daten({
  buchungen: [
    buchung("b-heiz", { betragCent: 23_850, datum: tag("2026-01-08"), beschreibung: "Heizung", beleg: beleg(heizung) }),
    buchung("b-nach", { betragCent: 41_200, datum: tag("2026-03-15"), kategorie: "HAUSGELD", beschreibung: "Nachzahlung Hausgeld 2025", beleg: beleg(hgDok) }),
    buchung("b-ohne", { betragCent: 5_000, datum: tag("2025-07-01"), beschreibung: "Kleinmaterial" }),
    buchung("b-miete", { art: "EINNAHME", kategorie: "MIETE", betragCent: 85_000, datum: tag("2025-02-03"), beschreibung: "Miete" }),
    buchung("b-dach1", { betragCent: 100_000, datum: tag("2025-11-20"), beschreibung: "Dach Abschlag", beleg: beleg(dach), steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteilCent: 40_000 }),
    buchung("b-dach2", { betragCent: 50_000, datum: tag("2026-01-20"), beschreibung: "Dach Rest", beleg: beleg(dach) }),
  ],
  abrechnungen: [
    abrechnung("a-hg", { ergebnisCent: 41_200, zahlungen: [{ id: "b-nach", datum: tag("2026-03-15") }], posten35a: { anzahl: 1, betragCent: 30_000, lohnanteilCent: 25_000 } }),
    abrechnung("a-nk", { art: "NEBENKOSTEN", ergebnisCent: -8_000 }),
  ],
  dokumente: [heizung, offen, hgDok, hgAnlage, nkDok, notiz, dach],
});

const mappe = (jahr: number, sicht: Sicht) => baueJahresmappe({ ...roh, jahr }, { sicht, steuer: "alle", art: null });
const alle = (m: Jahresmappe) => m.gruppen.flatMap((g) => g.eintraege);
const buchungIds = (m: Jahresmappe) => alle(m).filter((e): e is MappenBuchung => e.typ === "buchung").map((e) => e.id).sort();
const dokIds = (m: Jahresmappe) =>
  alle(m)
    .flatMap((e) => (e.typ === "dokument" ? [e.id] : e.typ === "abrechnung" ? e.dokumente.map((d) => d.id) : []))
    .sort();
const abr = (m: Jahresmappe, id: string) => alle(m).find((e): e is MappenAbrechnung => e.typ === "abrechnung" && e.id === id);
const buch = (m: Jahresmappe, id: string) => alle(m).find((e): e is MappenBuchung => e.typ === "buchung" && e.id === id);
const dok = (m: Jahresmappe, id: string) => alle(m).find((e): e is MappenDokument => e.typ === "dokument" && e.id === id);

describe("Sicht steuerlich (Zu- und Abfluss)", () => {
  const m25 = mappe(2025, "steuerlich");
  const m26 = mappe(2026, "steuerlich");

  it("Rechnung Dezember / Zahlung Januar: Buchung und Beleg im Jahr der Zahlung", () => {
    expect(buchungIds(m26)).toContain("b-heiz");
    expect(dokIds(m26)).toContain("r-heiz");
    expect(dokIds(m25)).not.toContain("r-heiz");
  });

  it("Rechnung ohne Zahlung: im Jahr des Belegdatums mit Vermerk, zählt als Lücke", () => {
    const d = dok(m25, "r-offen")!;
    expect(d.ohneZahlung).toBe(true);
    expect(dokumentVermerke(d)).toEqual([expect.objectContaining({ text: "keine Zahlung erfasst", warnung: true })]);
    // Notiz ohne Buchung: Feld gesetzt, aber kein Vermerk (nur Rechnungen)
    expect(dok(m26, "d-notiz")!.ohneZahlung).toBe(true);
    expect(dokumentVermerke(dok(m26, "d-notiz")!)).toEqual([]);
    // Lücke: r-offen und die Nebenkostenabrechnung mit Guthaben ohne Zahlung (Notiz und Korrespondenz zählen nicht)
    expect(m25.luecken.belegeOhneZahlung).toBe(2);
  });

  it("Jahresabrechnung 2025 mit Nachzahlung März 2026: Nachweis 2025 mit Vermerk, zusätzlich 2026 samt Beleg", () => {
    const a25 = abr(m25, "a-hg")!;
    expect(a25).toMatchObject({ nachweisZahlung: false, ohneZahlung: false });
    expect(a25.dokumente.map((d) => d.id)).toEqual(["d-hg-anl", "d-hg"]); // gleiches Datum, nach Titel
    expect(abrechnungVermerke(a25, "steuerlich", 2025).map((v) => v.text)).toEqual(["Nachzahlung bezahlt am 15.03.2026 – zählt steuerlich 2026"]);
    const a26 = abr(m26, "a-hg")!;
    expect(a26).toMatchObject({ nachweisZahlung: true, datum: tag("2026-03-15") });
    expect(a26.dokumente.map((d) => d.id)).toEqual(["d-hg"]); // nur der Beleg der Zahlung
    expect(abrechnungVermerke(a26, "steuerlich", 2026)[0].text).toBe("Zahlung am 15.03.2026 · Abrechnung 2025");
    expect(buchungIds(m26)).toContain("b-nach");
    expect(buchungIds(m25)).not.toContain("b-nach");
  });

  it("Abrechnung ohne Zahlung: Vermerk am Ergebnis", () => {
    const a = abr(m25, "a-nk")!;
    expect(a.ohneZahlung).toBe(true);
    expect(abrechnungVermerke(a, "steuerlich", 2025).map((v) => v.text)).toEqual(["Guthaben zählt steuerlich im Jahr der Zahlung", "keine Zahlung erfasst"]);
    expect(abr(m26, "a-nk")).toBeUndefined();
    // Ergebnis 0 → kein Vermerk
    const null0 = baueJahresmappe({ ...roh, abrechnungen: [abrechnung("a0", { ergebnisCent: 0 })] }, { sicht: "steuerlich", steuer: "alle", art: null });
    expect(null0.luecken.belegeOhneZahlung).toBe(1); // nur r-offen
  });

  it("Buchung ohne Beleg: im Jahr der Zahlung, ohne Vermerk zum Jahr", () => {
    const b = buch(m25, "b-ohne")!;
    expect(b).toMatchObject({ ohneBeleg: true, jahrNach: "zahlung", zahlungInAnderemJahr: false });
    expect(buchungVermerke(b, "steuerlich")).toEqual([]);
  });

  it("Dokument ohne Belegdatum: im Jahr des Hochladens, gekennzeichnet", () => {
    expect(dok(m26, "d-notiz")).toMatchObject({ ohneBelegdatum: true, quelle: "hochgeladen" });
    expect(m26.luecken.dokumenteOhneBelegdatum).toBe(1);
  });

  it("Beleg mit zwei Buchungen in verschiedenen Jahren: in beiden Jahren, je mit der Buchung des Jahres", () => {
    expect(dok(m25, "r-dach")!.belegZu).toEqual(["b-dach1"]);
    expect(dok(m26, "r-dach")!.belegZu).toEqual(["b-dach2"]);
  });

  it("§ 35a-Posten der Abrechnung zählen nur im Abrechnungsjahr", () => {
    expect(m25.summen.p35aAbrechnungBetragCent).toBe(30_000);
    expect(m26.summen.p35aAbrechnungBetragCent).toBe(0);
    expect(m26.summen.anzahlAbrechnungen).toBe(1);
  });
});

describe("Sicht angefallen (Zugehörigkeit)", () => {
  const m25 = mappe(2025, "angefallen");
  const m26 = mappe(2026, "angefallen");

  it("Rechnung Dezember / Zahlung Januar: Buchung und Beleg im Jahr des Belegs, Zahlungsdatum sichtbar", () => {
    const b = buch(m25, "b-heiz")!;
    expect(b).toMatchObject({ jahrNach: "beleg", zahlungInAnderemJahr: true });
    expect(buchungVermerke(b, "angefallen").map((v) => v.text)).toEqual(["bezahlt am 08.01.2026"]);
    expect(dokIds(m25)).toContain("r-heiz");
    expect(buchungIds(m26)).not.toContain("b-heiz");
    expect(dokIds(m26)).not.toContain("r-heiz");
  });

  it("Rechnung ohne Zahlung: im Jahr des Belegdatums, ohne Vermerk und ohne Lücke", () => {
    expect(dok(m25, "r-offen")!.ohneZahlung).toBe(false);
    expect(m25.luecken.belegeOhneZahlung).toBeNull();
  });

  it("Jahresabrechnung 2025 mit Nachzahlung März 2026: Abrechnung und Nachzahlung in 2025, nichts in 2026", () => {
    const a = abr(m25, "a-hg")!;
    expect(a.dokumente.map((d) => d.id)).toEqual(["d-hg-anl", "d-hg"]);
    expect(abrechnungVermerke(a, "angefallen", 2025).map((v) => v.text)).toEqual(["Nachzahlung bezahlt am 15.03.2026"]);
    expect(buch(m25, "b-nach")).toMatchObject({ jahrNach: "abrechnung", zahlungInAnderemJahr: true });
    expect(abr(m26, "a-hg")).toBeUndefined();
    expect(buchungIds(m26)).not.toContain("b-nach");
  });

  it("Abrechnung ohne Zahlung: im Abrechnungsjahr ohne Vermerk", () => {
    const a = abr(m25, "a-nk")!;
    expect(a.ohneZahlung).toBe(false);
    expect(abrechnungVermerke(a, "angefallen", 2025)).toEqual([]);
  });

  it("Buchung ohne Beleg: im Jahr der Zahlung, gekennzeichnet „nach Zahlungsdatum“", () => {
    const b = buch(m25, "b-ohne")!;
    expect(buchungVermerke(b, "angefallen").map((v) => v.text)).toEqual(["nach Zahlungsdatum"]);
    expect(uebersichtZeilen(m25, () => "").find((z) => z.titel === "Kleinmaterial")!.hinweis).toBe("ohne Beleg; nach Zahlungsdatum");
  });

  it("Dokument ohne Belegdatum: im Jahr des Hochladens, gekennzeichnet", () => {
    expect(dok(m26, "d-notiz")).toMatchObject({ ohneBelegdatum: true });
    expect(dokIds(m25)).not.toContain("d-notiz");
  });

  it("Beleg mit zwei Buchungen in verschiedenen Jahren: Beleg und beide Buchungen im Jahr des Belegs", () => {
    expect(dok(m25, "r-dach")!.belegZu.sort()).toEqual(["b-dach1", "b-dach2"]);
    expect(dokIds(m26)).not.toContain("r-dach");
    expect(buch(m25, "b-dach2")).toMatchObject({ zahlungInAnderemJahr: true });
  });

  it("jeder Eintrag steht in genau einem Jahr", () => {
    const jahre = [2024, 2025, 2026, 2027].map((j) => mappe(j, "angefallen"));
    const ids = jahre.flatMap((m) => [...buchungIds(m), ...dokIds(m), ...alle(m).filter((e) => e.typ === "abrechnung").map((e) => e.id)]);
    expect(ids.length).toBe(new Set(ids).size);
    expect(new Set(ids).size).toBe(roh.buchungen.length + roh.dokumente.length + roh.abrechnungen.length);
  });
});

describe("Summen ohne Doppelzählung", () => {
  const gesamt = roh.buchungen.reduce((s, b) => s + (b.art === "AUSGABE" ? b.betragCent : 0), 0);
  for (const sicht of ["steuerlich", "angefallen"] as const) {
    it(`${sicht}: jede Buchung zählt in genau einem Jahr; Summe über die Jahre = Summe aller Buchungen`, () => {
      const jahre = [2024, 2025, 2026, 2027].map((j) => mappe(j, sicht));
      expect(jahre.reduce((s, m) => s + m.summen.ausgabenCent, 0)).toBe(gesamt);
      expect(jahre.reduce((s, m) => s + m.summen.anzahlBuchungen, 0)).toBe(roh.buchungen.length);
      expect(jahre.reduce((s, m) => s + m.summen.p35aAbrechnungBetragCent, 0)).toBe(30_000);
    });
  }

  it("Summen je Jahr je Sicht", () => {
    expect(mappe(2025, "steuerlich").summen.ausgabenCent).toBe(5_000 + 100_000);
    expect(mappe(2026, "steuerlich").summen.ausgabenCent).toBe(23_850 + 41_200 + 50_000);
    expect(mappe(2025, "angefallen").summen.ausgabenCent).toBe(23_850 + 41_200 + 5_000 + 100_000 + 50_000);
    expect(mappe(2026, "angefallen").summen.ausgabenCent).toBe(0);
  });
});
