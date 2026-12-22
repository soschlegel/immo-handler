import { describe, expect, it } from "vitest";
import { leseGedaechtnis, listenAbdruck, MAX_NICHT_PASSEND, merkeNichtPassend, merkeUebersprungen, setzeListe, suchBasis } from "./gedaechtnis";
import { GoogleAbgelehntFehler, GoogleNichtErreichbarFehler, grundEinzelnerAblehnung } from "./http";

const TAG = 24 * 60 * 60 * 1000;

describe("Gedächtnis des Gmail-Abrufs", () => {
  it("liest nur Gültiges, Abgelaufenes fällt weg", () => {
    const jetzt = 1_000 * TAG;
    const g = leseGedaechtnis(
      {
        uebersprungen: { a: jetzt + TAG, b: jetzt - 1, "x y": jetzt + TAG, c: "kaputt" },
        nichtPassend: [1, 2],
        liste: 5,
        fortsetzung: { k: { suche: "q", seite: "7", seit: 1, am: jetzt - TAG }, alt: { suche: "q", seite: "7", seit: 1, am: jetzt - 8 * TAG }, kaputt: { suche: 1 } },
      },
      jetzt,
    );
    expect(g).toEqual({ uebersprungen: { a: jetzt + TAG }, nichtPassend: {}, liste: null, fortsetzung: { k: { suche: "q", seite: "7", seit: 1, am: jetzt - TAG } } });
    expect(leseGedaechtnis(null, jetzt)).toEqual({ uebersprungen: {}, nichtPassend: {}, liste: null, fortsetzung: {} });
  });

  it("Mengen sind begrenzt (älteste fallen weg); neue Adressliste leert die nicht passenden", () => {
    const g = leseGedaechtnis(null, 0);
    for (let i = 0; i <= MAX_NICHT_PASSEND; i++) merkeNichtPassend(g, `id${i}`, i);
    expect(Object.keys(g.nichtPassend)).toHaveLength(MAX_NICHT_PASSEND);
    expect(g.nichtPassend.id0).toBeUndefined();
    merkeUebersprungen(g, "u", 0);
    setzeListe(g, listenAbdruck(["a@b.de", "@c.de"]));
    expect(Object.keys(g.nichtPassend)).toHaveLength(0);
    merkeNichtPassend(g, "n", 0);
    setzeListe(g, listenAbdruck(["@c.de", "a@b.de", "a@b.de"]));
    expect(Object.keys(g.nichtPassend)).toEqual(["n"]);
    expect(Object.keys(g.uebersprungen)).toEqual(["u"]);
  });

  it("Schlüssel der Fortsetzung: Suche ohne Zeitraum", () => {
    expect(suchBasis('(from:"a@b.de") after:1700000000')).toBe('(from:"a@b.de")');
    expect(suchBasis('(from:"a@b.de")')).toBe('(from:"a@b.de")');
  });

  it("nur Ablehnungen einzelner Nachrichten werden übersprungen", () => {
    expect(grundEinzelnerAblehnung(new GoogleAbgelehntFehler("x", 404))).toBe("nicht mehr vorhanden");
    expect(grundEinzelnerAblehnung(new GoogleAbgelehntFehler("x", 200, "zu-gross"))).toBe("zu groß");
    expect(grundEinzelnerAblehnung(new GoogleAbgelehntFehler("x", 403, "scope-fehlt"))).toBeNull();
    expect(grundEinzelnerAblehnung(new GoogleAbgelehntFehler("x", 403, "tageslimit"))).toBeNull();
    expect(grundEinzelnerAblehnung(new GoogleAbgelehntFehler("x", 302))).toBeNull();
    expect(grundEinzelnerAblehnung(new GoogleNichtErreichbarFehler("x"))).toBeNull();
  });
});
