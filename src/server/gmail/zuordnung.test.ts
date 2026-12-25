import { describe, expect, it } from "vitest";
import { massgeblicheAdressen, ordneZu, waehleMietverhaeltnis, type ZuordnungsDaten } from "./zuordnung";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

const daten: ZuordnungsDaten = {
  eigeneAdressen: ["ich@gmail.com"],
  regeln: [
    { muster: "chef@verwaltung.de", hausverwaltungId: null, wohnobjektId: null, wohnungId: "w-regel", mietverhaeltnisId: null },
    { muster: "@verwaltung.de", hausverwaltungId: null, wohnobjektId: "o-domain", wohnungId: null, mietverhaeltnisId: null },
    { muster: "@hv-regel.de", hausverwaltungId: "hv-1", wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null },
  ],
  mieter: [
    { email: "mieter@web.de", mietverhaeltnisId: "mv-alt", beginn: d("2020-01-01"), ende: d("2022-12-31") },
    { email: "mieter@web.de", mietverhaeltnisId: "mv-neu", beginn: d("2024-01-01"), ende: null },
    { email: "kontakt-und-mieter@web.de", mietverhaeltnisId: "mv-x", beginn: d("2020-01-01"), ende: null },
  ],
  kontakte: [
    { id: "k-1", email: "hausmeister@web.de", wohnobjektIds: ["o-k"], mietverhaeltnisId: null },
    { id: "k-2", email: "buerge@web.de", wohnobjektIds: [], mietverhaeltnisId: "mv-k" },
    { id: "k-3", email: "kontakt-und-mieter@web.de", wohnobjektIds: ["o-k"], mietverhaeltnisId: null },
    { id: "k-4", email: "info@hv-eins.de", wohnobjektIds: ["o-k"], mietverhaeltnisId: null },
    { id: "k-5", email: "elektro@web.de", wohnobjektIds: ["o-k", "o-1"], mietverhaeltnisId: null },
    { id: "k-6", email: "allgemein@web.de", wohnobjektIds: [], mietverhaeltnisId: null },
  ],
  hausverwaltungen: [
    { id: "hv-1", email: "info@hv-eins.de", wohnobjektIds: ["o-1"] },
    { id: "hv-2", email: "info@hv-zwei.de", wohnobjektIds: ["o-2", "o-3"] },
  ],
};

const mail = (von: string, an: string[] = ["ich@gmail.com"], datum = d("2025-06-01"), cc: string[] = []) => ({ vonAdresse: von, an, cc, datum });

describe("ordneZu", () => {
  it("1. Regel mit ganzer Adresse geht vor der Domain", () => {
    expect(ordneZu(mail("chef@verwaltung.de"), daten)).toMatchObject({ wohnungId: "w-regel", stufe: "regel-adresse" });
  });

  it("2. Regel mit Domain", () => {
    expect(ordneZu(mail("sachbearbeiter@verwaltung.de"), daten)).toMatchObject({ wohnobjektId: "o-domain", stufe: "regel-domain" });
  });

  it("Regel mit Hausverwaltung als Ziel: deren einziges Wohnobjekt", () => {
    expect(ordneZu(mail("x@hv-regel.de"), daten)).toMatchObject({ hausverwaltungId: "hv-1", wohnobjektId: "o-1", stufe: "regel-domain" });
  });

  it("3. Mieter: das zum Datum laufende Mietverhältnis", () => {
    expect(ordneZu(mail("mieter@web.de", undefined, d("2021-05-05")), daten)).toMatchObject({ mietverhaeltnisId: "mv-alt", stufe: "mieter" });
    expect(ordneZu(mail("mieter@web.de", undefined, d("2025-05-05")), daten)).toMatchObject({ mietverhaeltnisId: "mv-neu" });
  });

  it("3. Mieter: kein laufendes → das jüngste", () => {
    expect(ordneZu(mail("mieter@web.de", undefined, d("2023-06-01")), daten).mietverhaeltnisId).toBe("mv-neu");
    expect(ordneZu(mail("mieter@web.de", undefined, d("2019-06-01")), daten).mietverhaeltnisId).toBe("mv-neu");
  });

  it("Mieter geht vor Kontakt", () => {
    expect(ordneZu(mail("kontakt-und-mieter@web.de"), daten)).toMatchObject({ mietverhaeltnisId: "mv-x", kontaktId: null, stufe: "mieter" });
  });

  it("4. Kontakt → dessen Ort, mit Kontakt-Bezug", () => {
    expect(ordneZu(mail("hausmeister@web.de"), daten)).toMatchObject({ wohnobjektId: "o-k", kontaktId: "k-1", stufe: "kontakt" });
    expect(ordneZu(mail("buerge@web.de"), daten)).toMatchObject({ mietverhaeltnisId: "mv-k", wohnobjektId: null, kontaktId: "k-2" });
  });

  it("4. Kontakt an mehreren Objekten oder allgemein: nur der Kontakt, kein geratener Ort", () => {
    expect(ordneZu(mail("elektro@web.de"), daten)).toMatchObject({ wohnobjektId: null, mietverhaeltnisId: null, kontaktId: "k-5", stufe: "kontakt" });
    expect(ordneZu(mail("allgemein@web.de"), daten)).toMatchObject({ wohnobjektId: null, mietverhaeltnisId: null, kontaktId: "k-6", stufe: "kontakt" });
  });

  it("Kontakt geht vor Hausverwaltung", () => {
    expect(ordneZu(mail("info@hv-eins.de"), daten)).toMatchObject({ stufe: "kontakt", kontaktId: "k-4" });
  });

  it("5. Hausverwaltung: mit genau einem Wohnobjekt auch dieses, sonst nur die Hausverwaltung", () => {
    const ohneKontakt = { ...daten, kontakte: [] };
    expect(ordneZu(mail("info@hv-eins.de"), ohneKontakt)).toMatchObject({ hausverwaltungId: "hv-1", wohnobjektId: "o-1", stufe: "hausverwaltung" });
    expect(ordneZu(mail("INFO@hv-zwei.de"), ohneKontakt)).toMatchObject({ hausverwaltungId: "hv-2", wohnobjektId: null, stufe: "hausverwaltung" });
  });

  it("sonst nicht zugeordnet", () => {
    expect(ordneZu(mail("fremd@irgendwo.de"), daten)).toMatchObject({ stufe: "keine", wohnobjektId: null, hausverwaltungId: null });
  });

  it("eigene Mails: die Empfänger zählen (An und Kopie)", () => {
    expect(ordneZu(mail("ich@gmail.com", ["mieter@web.de"]), daten)).toMatchObject({ mietverhaeltnisId: "mv-neu" });
    expect(ordneZu(mail("ich@gmail.com", ["fremd@x.de"], d("2025-01-01"), ["hausmeister@web.de"]), daten)).toMatchObject({ kontaktId: "k-1" });
    expect(ordneZu(mail("Ich@Gmail.com", ["ich@gmail.com"]), daten).stufe).toBe("keine");
  });

  it("eigene Mails: Stufen gelten über alle Empfänger (Regel vor Mieter)", () => {
    expect(ordneZu(mail("ich@gmail.com", ["mieter@web.de", "chef@verwaltung.de"]), daten)).toMatchObject({ stufe: "regel-adresse" });
  });

  it("eingehende Mails: Empfänger zählen nicht", () => {
    expect(ordneZu(mail("fremd@x.de", ["mieter@web.de"]), daten).stufe).toBe("keine");
  });
});

describe("massgeblicheAdressen", () => {
  it("ohne Absender zählen die Empfänger ohne die eigene Adresse", () => {
    expect(massgeblicheAdressen(mail("", ["ich@gmail.com", "a@b.de"]), ["ich@gmail.com"])).toEqual(["a@b.de"]);
  });
});

describe("waehleMietverhaeltnis", () => {
  it("nimmt den Kalendertag in deutscher Zeit (Mail kurz nach Mitternacht)", () => {
    const k = [
      { mietverhaeltnisId: "bis-31", beginn: d("2020-01-01"), ende: d("2024-12-31") },
      { mietverhaeltnisId: "ab-01", beginn: d("2025-01-01"), ende: null },
    ];
    // 31.12.2024 23:30 UTC = 01.01.2025 00:30 in Berlin
    expect(waehleMietverhaeltnis(k, new Date("2024-12-31T23:30:00Z"))).toBe("ab-01");
    expect(waehleMietverhaeltnis(k, new Date("2024-12-31T12:00:00Z"))).toBe("bis-31");
    expect(waehleMietverhaeltnis([], new Date())).toBeNull();
  });
});
