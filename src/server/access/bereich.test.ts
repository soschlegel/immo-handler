import { describe, expect, it } from "vitest";
import { baueBereich, ortErlaubt, wohnobjektErlaubt, type BereichEingabe } from "./bereich";

const eingabe = (teil: Partial<BereichEingabe> = {}): BereichEingabe => ({
  darfSchreiben: true,
  sitzung: true,
  eigentuemerIds: ["e1"],
  // eigen: Einheit w1 im Objekt o1 (nur Hülle), ganzes Objekt o2 mit Einheit w2
  eigen: { wohnobjektIds: ["o1", "o2"], objektEintraegeIds: ["o2"], wohnungIds: ["w1", "w2"] },
  freigaben: [
    { wohnobjektId: "o3", recht: "LESEN" },
    { wohnobjektId: "o4", recht: "BEARBEITEN" },
  ],
  einheitenDerFreigaben: [
    { id: "w3", wohnobjektId: "o3" },
    { id: "w4", wohnobjektId: "o4" },
  ],
  ...teil,
});

describe("baueBereich", () => {
  it("eigen: lesen, ändern und Zusatzrechte; Hülle nur lesen", () => {
    const b = baueBereich(eingabe());
    expect(ortErlaubt(b, { art: "wohnung", id: "w1" }, "zusatz")).toBe(true);
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o2" }, "zusatz")).toBe(true);
    // o1 ist nur Hülle: Stammdaten lesbar, Einträge am Objekt nicht
    expect(wohnobjektErlaubt(b, "o1", "lesen")).toBe(true);
    expect(wohnobjektErlaubt(b, "o1", "aendern")).toBe(false);
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o1" }, "lesen")).toBe(false);
  });

  it("freigegeben-lesen nur lesen, freigegeben-bearbeiten ändern, aber nie Zusatzrechte", () => {
    const b = baueBereich(eingabe());
    expect(ortErlaubt(b, { art: "wohnung", id: "w3" }, "lesen")).toBe(true);
    expect(ortErlaubt(b, { art: "wohnung", id: "w3" }, "aendern")).toBe(false);
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o3" }, "lesen")).toBe(true);
    expect(ortErlaubt(b, { art: "wohnung", id: "w4" }, "aendern")).toBe(true);
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o4" }, "aendern")).toBe(true);
    expect(ortErlaubt(b, { art: "wohnung", id: "w4" }, "zusatz")).toBe(false);
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o4" }, "zusatz")).toBe(false);
    expect(wohnobjektErlaubt(b, "o4", "aendern")).toBe(true);
  });

  it("Betrachter: nur lesen; Key: keine Zusatzrechte", () => {
    const betrachter = baueBereich(eingabe({ darfSchreiben: false }));
    expect(betrachter.wohnungen.aendern.size + betrachter.objekte.aendern.size + betrachter.wohnungen.zusatz.size).toBe(0);
    expect(ortErlaubt(betrachter, { art: "wohnung", id: "w1" }, "lesen")).toBe(true);
    const key = baueBereich(eingabe({ sitzung: false }));
    expect(ortErlaubt(key, { art: "wohnung", id: "w1" }, "aendern")).toBe(true);
    expect(key.wohnungen.zusatz.size + key.objekte.zusatz.size).toBe(0);
  });

  it("Fremdes und Orte ohne Bezug sind nie erlaubt", () => {
    const b = baueBereich(eingabe());
    expect(ortErlaubt(b, { art: "wohnung", id: "fremd" }, "lesen")).toBe(false);
    expect(ortErlaubt(b, { art: "keiner" }, "lesen")).toBe(false);
    expect(wohnobjektErlaubt(b, "fremd", "lesen")).toBe(false);
    // Einheiten fremder Freigabe-Objekte zählen nur mit Freigabe
    const ohne = baueBereich(eingabe({ freigaben: [] }));
    expect(ortErlaubt(ohne, { art: "wohnung", id: "w3" }, "lesen")).toBe(false);
  });

  it("gemischtes Eigentum (Paket „sicher“): Einträge am Objekt nur lesen; mit Freigabe „bearbeiten“ änderbar", () => {
    const b = baueBereich(eingabe({ eigen: { wohnobjektIds: ["o1", "o2"], objektEintraegeIds: ["o1", "o2"], objektEintraegeNurLesen: ["o1"], wohnungIds: ["w1", "w2"] } }));
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o1" }, "lesen")).toBe(true);
    for (const r of ["aendern", "zusatz", "ki"] as const) expect(ortErlaubt(b, { art: "wohnobjekt", id: "o1" }, r)).toBe(false);
    expect(wohnobjektErlaubt(b, "o1", "aendern")).toBe(false);
    // die eigene Einheit darin bleibt voll nutzbar, das andere Objekt „eigen“
    expect(ortErlaubt(b, { art: "wohnung", id: "w1" }, "zusatz")).toBe(true);
    expect(ortErlaubt(b, { art: "wohnobjekt", id: "o2" }, "aendern")).toBe(true);
    const mitFreigabe = baueBereich(
      eingabe({
        eigen: { wohnobjektIds: ["o1"], objektEintraegeIds: ["o1"], objektEintraegeNurLesen: ["o1"], wohnungIds: ["w1"] },
        freigaben: [{ wohnobjektId: "o1", recht: "BEARBEITEN" }],
        einheitenDerFreigaben: [{ id: "w1", wohnobjektId: "o1" }],
      }),
    );
    expect(ortErlaubt(mitFreigabe, { art: "wohnobjekt", id: "o1" }, "aendern")).toBe(true);
    expect(ortErlaubt(mitFreigabe, { art: "wohnobjekt", id: "o1" }, "zusatz")).toBe(false);
  });

  it("ohne Eigentümer und Freigaben ist der Bereich leer", () => {
    const b = baueBereich(eingabe({ eigentuemerIds: [], eigen: { wohnobjektIds: [], objektEintraegeIds: [], wohnungIds: [] }, freigaben: [], einheitenDerFreigaben: [] }));
    expect(b.huellen.size + b.wohnungen.lesen.size + b.objekte.lesen.size).toBe(0);
  });
});
