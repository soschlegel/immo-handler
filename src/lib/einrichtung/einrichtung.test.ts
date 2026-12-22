// Paket „einstieg“: reine Regeln der Liste „Was noch fehlt“ (Prüfungen, Auswertung, Karte, erster Tag).

import { describe, expect, it } from "vitest";
import { fortschrittText, karteZeigen, werteAus } from "./auswertung";
import { ersteSchritte } from "./erste-schritte";
import { BEREICHE, findeAlles, geltendePruefungen, PRUEFUNGEN } from "./pruefungen";
import type { EEinheit, EinrichtungsDaten, EMietverhaeltnis } from "./typen";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const HEUTE = tag("2026-12-22");

function einheit(p: Partial<EEinheit> = {}): EEinheit {
  return { id: "w1", bezeichnung: "WE 1", art: "WOHNUNG", wohnobjektId: "o1", objektName: "Haus", objektWeg: true, wohnflaeche: true, energieausweis: false, zaehler: 1, ohneAbschreibung: false, version: 1, anteile: [10_000], selbstnutzungen: [], ...p };
}
function mv(p: Partial<EMietverhaeltnis> = {}): EMietverhaeltnis {
  return { id: "m1", wohnungId: "w1", beginn: tag("2020-01-01"), ende: null, kautionCent: 0, personen: 2, mieter: [{ name: "Anna", email: true }], kontoAb: null, rueckstandSeit: null, ...p };
}
function daten(p: Partial<EinrichtungsDaten> = {}): EinrichtungsDaten {
  return {
    heute: HEUTE,
    verwalten: true,
    objekte: [{ id: "o1", name: "Haus", bundesland: "BE", baujahr: 1990, weg: true, einheitenGesamt: 1, arten: ["WOHNUNG"], energieausweis: true, personenUmlage: false }],
    einheiten: [einheit()],
    mietverhaeltnisse: [mv()],
    zaehler: [],
    mietbuchungenOhneMv: [],
    abschreibungen: [{ id: "a1", bezeichnung: "Kauf", bemessungCent: 1, satzBp: 200, beginn: tag("2020-01-01"), ende: null, wohnungId: "w1", wohnobjektId: null }],
    hausgeldVorjahr: new Map(),
    hausgeldAngaben: [],
    betreiber: { vorhanden: true },
    automatik: { texterkennung: true, ki: true, gmail: true },
    mitteilungen: { geraete: 1, eingeschaltet: true },
    ...p,
  };
}
const ids = (d: EinrichtungsDaten, pruefung: string) => (findeAlles(d).get(pruefung) ?? []).map((f) => f.eintrag.id);

describe("Prüfungen", () => {
  it("vollständige Angaben: kein Fund", () => {
    const alle = findeAlles(daten());
    expect([...alle].filter(([, f]) => f.length > 0).map(([id]) => id)).toEqual([]);
  });

  it("jede Prüfung hat einen bekannten Bereich, eine eindeutige Id und einen Nutzen-Satz", () => {
    const bereiche = new Set<string>(BEREICHE.map((b) => b.id));
    expect(new Set(PRUEFUNGEN.map((p) => p.id)).size).toBe(PRUEFUNGEN.length);
    for (const p of PRUEFUNGEN) {
      expect(bereiche.has(p.bereich), p.id).toBe(true);
      expect(p.nutzen.endsWith("."), p.id).toBe(true);
    }
  });

  it("Mietkonto: Rückstand seit mehr als zwölf Monaten nur ohne „Konto geführt ab“", () => {
    expect(ids(daten({ mietverhaeltnisse: [mv({ rueckstandSeit: tag("2025-12-21") })] }), "mietkonto-alt")).toEqual(["m1"]);
    expect(ids(daten({ mietverhaeltnisse: [mv({ rueckstandSeit: tag("2025-12-23") })] }), "mietkonto-alt")).toEqual([]);
    expect(ids(daten({ mietverhaeltnisse: [mv({ rueckstandSeit: tag("2019-03-04"), kontoAb: tag("2026-01-01") })] }), "mietkonto-alt")).toEqual([]);
  });

  it("Mietbuchungen ohne Mietverhältnis zählen nur in der Laufzeit (wie „Zuordnen“)", () => {
    const b = (datum: string) => ({ wohnungId: "w1", datum: tag(datum) });
    const d = daten({ mietverhaeltnisse: [mv({ beginn: tag("2021-01-01"), ende: tag("2022-12-31") })], mietbuchungenOhneMv: [b("2020-12-31"), b("2021-05-01"), b("2023-01-01")] });
    const f = findeAlles(d).get("mietbuchungen-ohne-mv")!;
    expect(f.map((x) => [x.eintrag.id, x.eintrag.zusatz])).toEqual([["m1", "1 Buchung zuordnen"]]);
  });

  it("laufend: beendete Mietverhältnisse brauchen keine Kaution, E-Mail oder Personenzahl", () => {
    const alt = mv({ ende: tag("2024-12-31"), kautionCent: null, mieter: [{ name: "X", email: false }], personen: null });
    const d = daten({ mietverhaeltnisse: [alt], objekte: [{ ...daten().objekte[0], personenUmlage: true }] });
    for (const p of ["kaution", "mieter-email", "personen"]) expect(ids(d, p), p).toEqual([]);
    const jetzt = daten({ mietverhaeltnisse: [{ ...alt, ende: null }], objekte: [{ ...daten().objekte[0], personenUmlage: true }] });
    for (const p of ["kaution", "mieter-email", "personen"]) expect(ids(jetzt, p), p).toEqual(["m1"]);
  });

  it("Abschreibung und Rücklage über die Regel des Steuer-Reports", () => {
    expect(ids(daten({ abschreibungen: [] }), "abschreibung")).toEqual(["w1"]);
    expect(ids(daten({ abschreibungen: [], einheiten: [einheit({ ohneAbschreibung: true })] }), "abschreibung")).toEqual([]);
    // Reihe am Objekt gilt für die Einheit
    expect(ids(daten({ abschreibungen: [{ ...daten().abschreibungen[0], wohnungId: null, wohnobjektId: "o1" }] }), "abschreibung")).toEqual([]);
    const hausgeld = new Map([["w1", 30_000]]);
    expect(ids(daten({ hausgeldVorjahr: hausgeld }), "ruecklage")).toEqual(["w1"]);
    const plan = { wohnungId: "w1", abrechnungId: null, zufuehrungCent: null, entnahmeCent: null, planId: "p", planCent: 100 };
    expect(ids(daten({ hausgeldVorjahr: hausgeld, hausgeldAngaben: [plan] }), "ruecklage")).toEqual([]);
  });

  it("nur Administratoren: Betreiber, Eigentum, Automatik", () => {
    const ohne = daten({ verwalten: false, betreiber: null, automatik: null, einheiten: [einheit({ anteile: [] })] });
    expect(geltendePruefungen(false).map((p) => p.id)).not.toEqual(expect.arrayContaining(["betreiber"]));
    const f = findeAlles(ohne);
    for (const id of ["betreiber", "eigentum", "texterkennung", "ki", "gmail"]) expect(f.has(id), id).toBe(false);
    expect(ids(daten({ einheiten: [einheit({ anteile: [] })] }), "eigentum")).toEqual(["w1"]);
  });
});

describe("Auswertung", () => {
  it("Fortschritt über nötige, nicht ausgeblendete Prüfungen; Ausgeblendetes zählt nicht", () => {
    const d = daten({ einheiten: [einheit({ wohnflaeche: false })], abschreibungen: [] });
    const voll = werteAus(findeAlles(d), true, new Set());
    const noetig = PRUEFUNGEN.filter((p) => p.wichtigkeit === "noetig").length;
    expect(voll.fortschritt).toEqual({ erledigt: noetig - 2, gesamt: noetig });
    const aus = werteAus(findeAlles(d), true, new Set(["wohnflaeche"]));
    expect(aus.fortschritt).toEqual({ erledigt: noetig - 2, gesamt: noetig - 1 });
    expect(aus.ausgeblendet.map((p) => p.id)).toEqual(["wohnflaeche"]);
    expect(aus.offeneNoetige.map((f) => f.schluessel)).toEqual(["abschreibung:w1"]);
    expect(fortschrittText({ erledigt: 7, gesamt: 10 })).toBe("7 von 10 nötigen Punkten erledigt");
  });

  it("Karte: nur mit nötigen Funden; weggeklickt zurück erst mit einem neuen", () => {
    const f = [{ schluessel: "a:1" }, { schluessel: "b:2" }];
    expect(karteZeigen([], null)).toBe(false);
    expect(karteZeigen(f, null)).toBe(true);
    expect(karteZeigen(f, ["a:1", "b:2"])).toBe(false);
    expect(karteZeigen([f[0]], ["a:1", "b:2"])).toBe(false);
    expect(karteZeigen([...f, { schluessel: "c:3" }], ["a:1", "b:2"])).toBe(true);
  });
});

describe("Erster Tag", () => {
  it("nächster Schritt mit Link zur passenden Stelle; nur selbst genutzt lässt zwei Schritte entfallen", () => {
    expect(ersteSchritte({ objektId: null, wohnungId: null, selbstnutzung: false, mietverhaeltnisId: null, mietzahlung: false }).naechster).toMatchObject({ id: "objekt", href: "/wohnobjekte" });
    expect(ersteSchritte({ objektId: "o", wohnungId: "w", selbstnutzung: false, mietverhaeltnisId: null, mietzahlung: false }).naechster).toMatchObject({
      id: "nutzung",
      href: "/wohnungen/w?reiter=mietverhaeltnisse",
    });
    expect(ersteSchritte({ objektId: "o", wohnungId: "w", selbstnutzung: false, mietverhaeltnisId: "m", mietzahlung: false }).naechster).toMatchObject({
      id: "mietzahlung",
      href: "/mietverhaeltnisse/m#mietkonto-titel",
    });
    const selbst = ersteSchritte({ objektId: "o", wohnungId: "w", selbstnutzung: true, mietverhaeltnisId: null, mietzahlung: false });
    expect(selbst.fertig).toBe(true);
    expect(selbst.schritte.map((s) => s.stand)).toEqual(["erledigt", "erledigt", "erledigt", "entfaellt", "entfaellt"]);
  });
});
