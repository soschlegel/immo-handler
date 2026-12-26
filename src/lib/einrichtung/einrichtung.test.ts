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

  it("Fernablesung: offen bei vermieteter Wohnung oder umgelegten Heizkosten, geschlossen bei ja und nicht nötig", () => {
    const o = (p: Partial<EinrichtungsDaten["objekte"][number]>) => [{ ...daten().objekte[0], ...p }];
    const funde = (p: Partial<EinrichtungsDaten>) => (findeAlles(daten(p)).get("fernablesung") ?? []).map((f) => f.eintrag);
    for (const a of [null, "NEIN", "UNBEKANNT"] as const) expect(funde({ objekte: o({ fernablesbar: a }) }).map((e) => e.id)).toEqual(["o1"]);
    for (const a of ["JA", "NICHT_NOETIG"] as const) expect(funde({ objekte: o({ fernablesbar: a }) })).toEqual([]);
    const [e] = funde({ objekte: o({ fernablesbar: "NEIN" }) });
    expect(e).toMatchObject({ href: "/wohnobjekte/o1?reiter=geld#verbrauchserfassung", zusatz: "nicht fernablesbar – Frist bis 31.12.2026, Hausverwaltung oder Messdienst fragen" });
    // nicht vermietet bzw. nur ein Haus: erst mit umgelegten Heizkosten
    expect(funde({ objekte: o({ fernablesbar: null }), mietverhaeltnisse: [] })).toEqual([]);
    expect(funde({ objekte: o({ fernablesbar: null }), einheiten: [einheit({ art: "HAUS" })] })).toEqual([]);
    expect(funde({ objekte: o({ fernablesbar: null, heizkosten: true }), einheiten: [einheit({ art: "HAUS" })] })).toHaveLength(1);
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
      href: "/mietverhaeltnisse/m?reiter=geld#mietkonto",
    });
    const selbst = ersteSchritte({ objektId: "o", wohnungId: "w", selbstnutzung: true, mietverhaeltnisId: null, mietzahlung: false });
    expect(selbst.fertig).toBe(true);
    expect(selbst.schritte.map((s) => s.stand)).toEqual(["erledigt", "erledigt", "erledigt", "entfaellt", "entfaellt"]);
  });
});

// Paket „einstieg2“: Wohnobjekt ohne Eigentümer, Vermieter ohne Bankverbindung, eingeschränkter Zugang ohne Zuordnung.
describe("Prüfungen (Paket „einstieg2“)", () => {
  const bankDa = { hinterlegt: true, quelle: "eigentuemer" as const, eigentuemer: [{ id: "e1", name: "Anna" }] };
  const objekt = (p: Partial<EinrichtungsDaten["objekte"][number]> = {}) => ({ ...daten().objekte[0], eigeneAnteile: false, ...p });

  it("vollständige Angaben (mit den neuen Feldern): kein Fund", () => {
    const d = daten({ objekte: [objekt({ eigeneAnteile: true })], einheiten: [einheit({ bank: bankDa })], zugaenge: [{ id: "z1", email: "a@example.com", eigentuemer: 1, freigaben: 0 }] });
    expect([...findeAlles(d)].filter(([, f]) => f.length > 0).map(([id]) => id)).toEqual([]);
  });

  it("Wohnobjekt ohne Eigentümer: weder am Objekt noch an einer Einheit; Anteil an einer Einheit genügt", () => {
    expect(ids(daten({ objekte: [objekt()], einheiten: [einheit({ anteile: [] })] }), "objekt-eigentuemer")).toEqual(["o1"]);
    expect(ids(daten({ objekte: [objekt()], einheiten: [] }), "objekt-eigentuemer")).toEqual(["o1"]);
    expect(ids(daten({ objekte: [objekt()], einheiten: [einheit({ anteile: [5_000] })] }), "objekt-eigentuemer")).toEqual([]);
    expect(ids(daten({ objekte: [objekt({ eigeneAnteile: true })], einheiten: [einheit({ anteile: [] })] }), "objekt-eigentuemer")).toEqual([]);
    // nicht geladen (keine Administratoren): kein Fund
    expect(ids(daten({ objekte: [objekt({ eigeneAnteile: undefined })], einheiten: [einheit({ anteile: [] })] }), "objekt-eigentuemer")).toEqual([]);
  });

  it("Bankverbindung: ein Fund je Eigentümer ohne IBAN bzw. einmal für den Betreiber, nur bei vermieteten Einheiten", () => {
    const ohne = { hinterlegt: false, quelle: "eigentuemer" as const, eigentuemer: [{ id: "e1", name: "Anna" }, { id: "e2", name: "Bert" }] };
    const zwei = daten({
      einheiten: [einheit({ bank: ohne }), einheit({ id: "w2", bank: ohne }), einheit({ id: "w3", bank: { hinterlegt: false, quelle: "betreiber", eigentuemer: [] } })],
      mietverhaeltnisse: [mv(), mv({ id: "m2", wohnungId: "w2" }), mv({ id: "m3", wohnungId: "w3", beginn: tag("2027-02-01") })],
    });
    const f = findeAlles(zwei).get("bankverbindung")!;
    expect(f.map((x) => [x.eintrag.art, x.eintrag.id, x.eintrag.href, x.eintrag.zusatz])).toEqual([
      ["eigentuemer", "e1", "/eigentuemer/e1", "keine IBAN – betrifft 2 vermietete Einheiten"],
      ["eigentuemer", "e2", "/eigentuemer/e2", "keine IBAN – betrifft 2 vermietete Einheiten"],
      ["einstellung", "betreiber-bank", "/einstellungen#vermieter", "keine IBAN – gilt für 1 vermietete Einheit ohne Eigentümer"],
    ]);
    // beendet vermietet oder leer: kein Fund; IBAN da: kein Fund
    expect(ids(daten({ einheiten: [einheit({ bank: ohne })], mietverhaeltnisse: [mv({ ende: tag("2026-06-30") })] }), "bankverbindung")).toEqual([]);
    expect(ids(daten({ einheiten: [einheit({ bank: ohne })], mietverhaeltnisse: [] }), "bankverbindung")).toEqual([]);
    expect(ids(daten({ einheiten: [einheit({ bank: bankDa })] }), "bankverbindung")).toEqual([]);
    // Mietende in der Zukunft (gekündigt) zählt noch
    expect(ids(daten({ einheiten: [einheit({ bank: ohne })], mietverhaeltnisse: [mv({ ende: tag("2027-03-31") })] }), "bankverbindung")).toEqual(["e1", "e2"]);
    const keine = findeAlles(daten({ einheiten: [einheit({ bank: { hinterlegt: false, quelle: "keine", eigentuemer: [] } })] })).get("bankverbindung")!;
    expect(keine[0].eintrag.zusatz).toBe("Betreiber-Angaben fehlen – gilt für 1 vermietete Einheit ohne Eigentümer");
  });

  it("eingeschränkter Zugang ohne Zuordnung ist nötig; mit Eigentümer oder Freigabe kein Fund", () => {
    const z = (eigentuemer: number, freigaben: number) => ({ id: `z${eigentuemer}${freigaben}`, email: "x@example.com", eigentuemer, freigaben });
    expect(ids(daten({ zugaenge: [z(0, 0), z(1, 0), z(0, 2)] }), "zugang-ohne-zuordnung")).toEqual(["zugang-z00"]);
    expect(PRUEFUNGEN.find((p) => p.id === "zugang-ohne-zuordnung")?.wichtigkeit).toBe("noetig");
  });

  it("nur Administratoren", () => {
    const f = findeAlles(daten({ verwalten: false, objekte: [objekt()], einheiten: [einheit({ anteile: [] })], zugaenge: [{ id: "z", email: "x@example.com", eigentuemer: 0, freigaben: 0 }] }));
    for (const id of ["objekt-eigentuemer", "bankverbindung", "zugang-ohne-zuordnung"]) expect(f.has(id), id).toBe(false);
  });
});
