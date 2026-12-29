import { describe, expect, it } from "vitest";
import { doppelteAufgaben, offenePunkte, type PunkteDaten } from "./offene-punkte";

const D = (s: string) => new Date(`${s}T00:00:00Z`);
const heute = D("2026-12-20");
const ruhig: PunkteDaten = {
  id: "m",
  ende: null,
  konto: { rueckstandCent: 0, rueckstandSeit: null },
  mahnungen: [],
  kuendigungen: [],
  kaution: { rueckstand: null, nochAbzurechnen: false, verjaehrungBis: null },
  frist: null,
  erhoehungen: [],
  vertrag: null,
  wohnungsgeberFrist: null,
};
const schluessel = (d: Partial<PunkteDaten>) => offenePunkte({ ...ruhig, ...d }, heute).map((p) => p.schluessel);

describe("Was steht an am Mietverhältnis", () => {
  it("nichts offen: leer; Erledigtes und Zurückgenommenes zählt nicht, ein vergangenes Ende auch nicht", () => {
    expect(schluessel({})).toEqual([]);
    expect(schluessel({ konto: null, ende: D("2026-12-19"), kuendigungen: [{ von: "MIETER", status: "ZURUECKGENOMMEN", mietende: null }], mahnungen: [{ art: "MAHNUNG", datum: D("2026-11-01"), fristBis: D("2026-11-10"), erledigtAm: D("2026-11-09") }] })).toEqual([]);
  });

  it("Dringendes zuerst, jede Zeile führt an ihre Stelle", () => {
    const p = offenePunkte(
      {
        ...ruhig,
        ende: D("2026-12-20"),
        konto: { rueckstandCent: 50_000, rueckstandSeit: D("2026-12-03") },
        kuendigungen: [{ von: "MIETER", status: "ERFASST", mietende: D("2027-03-31") }],
        mahnungen: [{ art: "MAHNUNG", datum: D("2026-12-15"), fristBis: D("2026-12-20"), erledigtAm: null }],
        frist: { jahr: 2025, frist: D("2026-12-31"), ampel: "rot", abrechnungId: "a" },
        wohnungsgeberFrist: D("2026-12-19"),
      },
      heute,
    );
    expect(p.map((x) => [x.schluessel, x.ton, x.href.replace("/mietverhaeltnisse/m?reiter=", "")])).toEqual([
      ["rueckstand", "fehler", "geld#mietkonto"],
      ["nebenkosten", "fehler", "abrechnungen#abrechnungen"],
      ["wohnungsgeber", "fehler", "vertrag#wohnungsgeber"],
      ["mahnung", "warnung", "geld#mahnungen"],
      ["kuendigung-MIETER", "warnung", "vertrag#kuendigung"],
      ["ende", "neutral", "vertrag#kuendigung"],
    ]);
    expect(p[1].text).toBe("Frist 31.12.2026 · Entwurf besteht");
  });

  it("nur das neueste offene Schreiben; nach der Frist dringend", () => {
    const m = (datum: string, fristBis: string, erledigtAm: Date | null = null) => ({ art: "ERINNERUNG" as const, datum: D(datum), fristBis: D(fristBis), erledigtAm });
    const [p, ...rest] = offenePunkte({ ...ruhig, mahnungen: [m("2026-12-01", "2026-12-11"), m("2026-10-01", "2026-10-11")] }, heute);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ titel: "Zahlungserinnerung vom 01.12.2026", ton: "fehler", marke: "Frist abgelaufen" });
  });

  it("Aufgaben mit demselben Anlass wie eine Frist sind doppelt, ohne die Frist nicht", () => {
    expect(doppelteAufgaben(ruhig)).toEqual([]);
    expect(
      doppelteAufgaben({ wohnungsgeberFrist: D("2026-12-15"), kaution: { rueckstand: null, nochAbzurechnen: true, verjaehrungBis: null }, frist: { jahr: 2025, frist: D("2026-12-31"), ampel: "gelb", abrechnungId: null } }),
    ).toEqual([{ einzugSchritt: "WOHNUNGSGEBERBESTAETIGUNG" }, { auszugSchritt: "KAUTION" }, { auszugSchritt: "NEBENKOSTEN", faelligAm: D("2026-12-31") }]);
  });
});
