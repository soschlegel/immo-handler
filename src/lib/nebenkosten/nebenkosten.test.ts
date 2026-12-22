import { describe, expect, it } from "vitest";
import { teileCent } from "@/lib/eigentum";
import { aufstellung, aufstellungsZeile, zeitText } from "./aufstellung";
import { abrechnungsFrist, neueVorauszahlung, vorauszahlungNach, vorauszahlungVorgabe, zeitraumZuLang } from "./ergebnis";
import { verteileHausposten, type HausEinheit, type HausPosten } from "./haus";
import { aufteilungVorgabe, kostenartAusBuchung, kostenartAusText, kostenartText, rueckfallOhneZaehler } from "./kostenarten";
import { anteilText, bruchProzentText, flaecheHundertstel, leseMiteigentum } from "./schluessel";
import { anteilCent, teileNachGewichten } from "./teilen";
import { standAm, verbrauchIm, zaehlerGewichte, type ZaehlerMitStaenden } from "./verbrauch";
import { teileAufZeitraeume } from "./verteilung";
import { GRADTAG_EINHEITEN_JAHR, GRADTAG_EINHEITEN_JE_PROMILLE, gradtagEinheiten, perioden, schnitt, tage } from "./zeit";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);
const jahr2025 = { von: d("2025-01-01"), bis: d("2025-12-31") };

describe("Teilen ohne Rundungsverlust", () => {
  it("Beispiel im Dateikopf", () => {
    expect(teileNachGewichten(10000, [90, 275])).toEqual([2466, 7534]);
    expect(anteilCent(10000, 90, 365)).toBe(2466);
  });

  it("entspricht teileCent bei kleinen Gewichten", () => {
    for (const [betrag, g] of [
      [100, [1, 1, 1]],
      [99999, [3, 7, 11, 13]],
      [-12345, [5, 5]],
      [1, [1, 1]],
    ] as [number, number[]][]) {
      expect(teileNachGewichten(betrag, g)).toEqual(teileCent(betrag, g.map((b, i) => ({ eigentuemerId: String(i), basispunkte: b }))));
    }
  });

  it("große Gewichte (Gradtag-Einheiten) über BigInt, Summe genau", () => {
    const g = [GRADTAG_EINHEITEN_JAHR - 1, 1, 123_456_789];
    const teile = teileNachGewichten(987_654_321, g);
    expect(teile.reduce((s, x) => s + x, 0)).toBe(987_654_321);
  });

  it("alle Gewichte 0 → alle Teile 0; negative Gewichte verboten", () => {
    expect(teileNachGewichten(500, [0, 0])).toEqual([0, 0]);
    expect(() => teileNachGewichten(500, [-1, 2])).toThrow();
  });

  it("anteilCent rundet kaufmännisch, auch negativ", () => {
    expect(anteilCent(5, 1, 2)).toBe(3);
    expect(anteilCent(-5, 1, 2)).toBe(-3);
    expect(anteilCent(4, 1, 3)).toBe(1);
  });
});

describe("Zeitanteile", () => {
  it("Tage einschließlich Beginn und Ende", () => {
    expect(tage({ von: d("2025-01-01"), bis: d("2025-03-31") })).toBe(90);
    expect(tage(jahr2025)).toBe(365);
    expect(tage({ von: d("2025-02-01"), bis: d("2025-01-31") })).toBe(0);
  });

  it("Schnitt mit offenem Ende", () => {
    const z = schnitt(jahr2025, { beginn: d("2025-04-01"), ende: null })!;
    expect([iso(z.von), iso(z.bis)]).toEqual(["2025-04-01", "2025-12-31"]);
    expect(schnitt(jahr2025, { beginn: d("2026-01-01"), ende: null })).toBeNull();
  });

  it("Gradtage: ein Jahr ergibt genau 1000 Promille, auch im Schaltjahr", () => {
    expect(gradtagEinheiten(jahr2025)).toBe(GRADTAG_EINHEITEN_JAHR);
    expect(gradtagEinheiten({ von: d("2024-01-01"), bis: d("2024-12-31") })).toBe(GRADTAG_EINHEITEN_JAHR);
  });

  it("Gradtage: Beispiel im Dateikopf (Januar bis März 450, Rest 550)", () => {
    expect(gradtagEinheiten({ von: d("2025-01-01"), bis: d("2025-03-31") })).toBe(450 * GRADTAG_EINHEITEN_JE_PROMILLE);
    expect(gradtagEinheiten({ von: d("2025-04-01"), bis: d("2025-12-31") })).toBe(550 * GRADTAG_EINHEITEN_JE_PROMILLE);
    // Sommer: 40/3 je Monat
    expect(gradtagEinheiten({ von: d("2025-06-01"), bis: d("2025-06-30") }) * 3).toBe(40 * GRADTAG_EINHEITEN_JE_PROMILLE);
    // halber Januar: 16/31 von 170
    expect(gradtagEinheiten({ von: d("2025-01-01"), bis: d("2025-01-16") })).toBe((170 * GRADTAG_EINHEITEN_JE_PROMILLE * 16) / 31);
  });

  it("Zeiträume einer Einheit mit Leerstand und Selbstnutzung", () => {
    const p = perioden(
      jahr2025,
      [
        { id: "a", beginn: d("2023-05-01"), ende: d("2025-02-28") },
        { id: "b", beginn: d("2025-05-01"), ende: null },
      ],
      [{ id: "s", beginn: d("2025-03-15"), ende: d("2025-03-31") }],
    );
    expect(p.map((x) => [x.art, x.mietverhaeltnisId, iso(x.von), iso(x.bis), x.tage])).toEqual([
      ["MIETE", "a", "2025-01-01", "2025-02-28", 59],
      ["LEER", null, "2025-03-01", "2025-03-14", 14],
      ["SELBST", null, "2025-03-15", "2025-03-31", 17],
      ["LEER", null, "2025-04-01", "2025-04-30", 30],
      ["MIETE", "b", "2025-05-01", "2025-12-31", 245],
    ]);
    expect(p.reduce((s, x) => s + x.tage, 0)).toBe(365);
  });

  it("ganz vermietet: ein Zeitraum", () => {
    const p = perioden(jahr2025, [{ id: "a", beginn: d("2020-01-01"), ende: null }]);
    expect(p).toHaveLength(1);
    expect(p[0].tage).toBe(365);
  });
});

const wasser = (staende: [string, string][], nummer = "W1", art = "WASSER_KALT"): ZaehlerMitStaenden => ({
  id: nummer,
  art,
  nummer,
  eingebautAm: null,
  ausgebautAm: null,
  staende: staende.map(([datum, stand]) => ({ datum: d(datum), stand })),
});

describe("Verbrauch aus Zählerständen", () => {
  const z = wasser([
    ["2025-01-01", "100.000"],
    ["2025-03-31", "112.500"],
    ["2025-12-31", "160.000"],
  ]);

  it("Stand am Stichtag, sonst nächstgelegener in 14 Tagen", () => {
    expect(standAm(z.staende, d("2025-04-01"))).toMatchObject({ tausendstel: 112500, abstand: 1 });
    expect(standAm(z.staende, d("2025-06-01"))).toBeNull();
  });

  it("Beispiel im Dateikopf", () => {
    const a = verbrauchIm([z], ["WASSER_KALT"], { von: d("2025-01-01"), bis: d("2025-03-31") });
    expect(a).toEqual({ ok: true, verbrauch: { tausendstel: 12500, vermerke: [] } });
    const b = verbrauchIm([z], ["WASSER_KALT"], { von: d("2025-04-01"), bis: d("2025-12-31") });
    expect(b.ok && b.verbrauch.tausendstel).toBe(47500);
    expect(b.ok && b.verbrauch.vermerke[0]).toContain("31.03.2025");
  });

  it("fehlender Stand → Grund", () => {
    const r = verbrauchIm([wasser([["2025-01-01", "1"]])], ["WASSER_KALT"], jahr2025);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.grund).toContain("31.12.2025");
    expect(verbrauchIm([], ["WASSER_KALT"], jahr2025).ok).toBe(false);
  });

  it("Gewichte: Mieter nach Verbrauch, Leerstand bekommt den Rest", () => {
    const p = perioden(jahr2025, [
      { id: "a", beginn: d("2024-01-01"), ende: d("2025-03-31") },
      { id: "b", beginn: d("2025-04-01"), ende: null },
    ]);
    const g = zaehlerGewichte([z], ["WASSER_KALT"], jahr2025, p);
    expect(g.ok && g.gewichte).toEqual([12500, 47500]);
  });
});

describe("Aufteilung auf Zeiträume (Mieterwechsel)", () => {
  const p = perioden(jahr2025, [
    { id: "a", beginn: d("2024-01-01"), ende: d("2025-03-31") },
    { id: "b", beginn: d("2025-04-01"), ende: null },
  ]);

  it("feste Kosten nach Tagen (Beispiel im Dateikopf)", () => {
    const a = teileAufZeitraeume(36500, p, null, { zeitraum: jahr2025, kostenart: 1 });
    expect(a.art).toBe("TAGE");
    expect(a.teile.map((t) => t.betragCent)).toEqual([9000, 27500]);
  });

  it("Heizung ohne Zähler → Gradtage mit Vermerk", () => {
    const a = teileAufZeitraeume(100000, p, null, { zeitraum: jahr2025, kostenart: 4, zaehler: [] });
    expect(a.gewuenscht).toBe("ZAEHLER");
    expect(a.art).toBe("GRADTAGE");
    expect(a.teile.map((t) => t.betragCent)).toEqual([45000, 55000]);
    expect(a.vermerk).toContain("Gradtagen");
  });

  it("Wasser mit Zwischenablesung nach Zählern", () => {
    const z = wasser([
      ["2025-01-01", "100"],
      ["2025-03-31", "112.5"],
      ["2025-12-31", "160"],
    ]);
    const a = teileAufZeitraeume(30000, p, null, { zeitraum: jahr2025, kostenart: 2, zaehler: [z] });
    expect(a.art).toBe("ZAEHLER");
    expect(a.teile.map((t) => t.betragCent)).toEqual([6250, 23750]);
  });

  it("Wasser ohne Zwischenablesung → Tage", () => {
    const a = teileAufZeitraeume(36500, p, null, { zeitraum: jahr2025, kostenart: 2, zaehler: [] });
    expect(a.art).toBe("TAGE");
    expect(a.vermerk).toContain("nach Tagen");
  });

  it("ein einziger Zeitraum und „ganz“ teilen nicht", () => {
    const eins = perioden(jahr2025, [{ id: "a", beginn: d("2020-01-01"), ende: null }]);
    expect(teileAufZeitraeume(12345, eins, "ZAEHLER", { zeitraum: jahr2025, kostenart: 2 }).teile[0].betragCent).toBe(12345);
    expect(teileAufZeitraeume(12345, p, "GANZ", { zeitraum: jahr2025, kostenart: 2 }).teile.every((t) => t.betragCent === 12345)).toBe(true);
  });
});

describe("Hauskosten verteilen (Mehrparteienhaus)", () => {
  const einheit = (id: string, qm: number | null, mv: { id: string; beginn: string; ende: string | null; personen?: number | null }[], art: HausEinheit["art"] = "WOHNUNG"): HausEinheit => ({
    id,
    bezeichnung: id,
    art,
    flaecheHundertstel: qm === null ? null : qm * 100,
    miteigentumsanteil: null,
    zaehler: [],
    perioden: perioden(jahr2025, mv.map((m) => ({ id: m.id, beginn: d(m.beginn), ende: m.ende ? d(m.ende) : null }))).map((x) => ({
      ...x,
      personen: mv.find((m) => m.id === x.mietverhaeltnisId)?.personen ?? null,
    })),
  });
  const haus = [
    einheit("EG", 80, [{ id: "m1", beginn: "2020-01-01", ende: null, personen: 2 }]),
    einheit("OG", 60, [{ id: "m2", beginn: "2025-04-01", ende: null, personen: 1 }]),
    einheit("DG", 60, [{ id: "m3", beginn: "2019-01-01", ende: null, personen: 3 }]),
    einheit("Garage", null, [{ id: "m4", beginn: "2021-01-01", ende: null }], "STELLPLATZ"),
  ];
  const posten = (p: Partial<HausPosten>): HausPosten => ({
    id: "p",
    kostenart: 8,
    bezeichnung: "Müllabfuhr",
    betragCent: 120000,
    schluessel: "WOHNFLAECHE",
    zaehlerArt: null,
    einzelbetraege: null,
    einheitIds: [],
    ...p,
  });

  it("Beispiel im Dateikopf: Wohnfläche, Leerstand als eigene Zeile", () => {
    const v = verteileHausposten(posten({}), haus, jahr2025);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.zeilen.map((z) => [z.einheitId, z.periode.art, z.betragCent])).toEqual([
      ["EG", "MIETE", 48000],
      ["OG", "LEER", 8877],
      ["OG", "MIETE", 27123],
      ["DG", "MIETE", 36000],
    ]);
    expect(v.zeilen.reduce((s, z) => s + z.betragCent, 0)).toBe(120000);
  });

  it("Stellplatz nur, wenn gewählt", () => {
    const v = verteileHausposten(posten({ schluessel: "EINHEITEN", einheitIds: ["Garage"], betragCent: 5000, kostenart: 11 }), haus, jahr2025);
    expect(v.ok && v.zeilen.map((z) => [z.einheitId, z.betragCent])).toEqual([["Garage", 5000]]);
  });

  it("fehlende Wohnfläche → nicht verteilt, Lücke genannt", () => {
    const v = verteileHausposten(posten({ einheitIds: ["EG", "Garage"] }), haus, jahr2025);
    expect(v.ok).toBe(false);
    expect(!v.ok && v.fehler).toContain("Garage");
  });

  it("Personen: Personentage, Leerstand mit einer Person", () => {
    const v = verteileHausposten(posten({ schluessel: "PERSONEN", betragCent: 100000 }), haus, jahr2025);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.zeilen.reduce((s, z) => s + z.betragCent, 0)).toBe(100000);
    const og = v.zeilen.filter((z) => z.einheitId === "OG");
    // OG: 90 Leertage × 1 + 275 × 1 = 365 Personentage; gesamt 730 + 365 + 1095 = 2190
    expect(og[0].anteil).toEqual({ zaehler: 365, nenner: 2190 });
  });

  it("Heizkosten nur direkt (Messdienst)", () => {
    expect(verteileHausposten(posten({ kostenart: 4 }), haus, jahr2025).ok).toBe(false);
    const v = verteileHausposten(
      posten({ kostenart: 4, schluessel: "DIREKT", betragCent: 300000, einzelbetraege: { EG: 120000, OG: 80000, DG: 100000 } }),
      haus,
      jahr2025,
    );
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const og = v.zeilen.filter((z) => z.einheitId === "OG");
    // OG ohne Zähler: Gradtage, Leerstand Januar–März = 450 ‰
    expect(og.map((z) => z.betragCent)).toEqual([36000, 44000]);
    expect(og[0].aufteilung).toBe("GRADTAGE");
  });

  it("direkt: Summe der Einzelbeträge muss stimmen", () => {
    const v = verteileHausposten(posten({ schluessel: "DIREKT", einzelbetraege: { EG: 1, OG: 1, DG: 1 } }), haus, jahr2025);
    expect(v.ok).toBe(false);
  });

  it("Miteigentum auf gemeinsamen Nenner", () => {
    const h = haus.slice(0, 2).map((e, i) => ({ ...e, miteigentumsanteil: i === 0 ? "1/4" : "3/8" }));
    const v = verteileHausposten(posten({ schluessel: "MITEIGENTUM", betragCent: 50000 }), h, jahr2025);
    expect(v.ok && v.zeilen[0].anteil).toEqual({ zaehler: 2, nenner: 5 });
  });
});

describe("Ergebnis, Vorauszahlungen, Frist", () => {
  it("neue Vorauszahlung: Beispiel im Dateikopf", () => {
    expect(neueVorauszahlung(187340, 275, 2025)).toEqual({ monatCent: 20700, jahrCent: 248651, tage: 275, jahrestage: 365 });
    expect(neueVorauszahlung(0, 275, 2025)).toBeNull();
    expect(neueVorauszahlung(120000, 365, 2025)!.monatCent).toBe(10000);
  });

  it("Vorgabe gezahlt nur mit geführtem Konto und Zahlungen", () => {
    const basis = { sollCent: 150000, gezahltCent: 140000, kontoAb: null, mietzeitVon: d("2025-01-01"), zahlungen: 12 };
    expect(vorauszahlungVorgabe(basis).grundlage).toBe("GEZAHLT");
    expect(vorauszahlungVorgabe({ ...basis, zahlungen: 0 }).grundlage).toBe("SOLL");
    expect(vorauszahlungVorgabe({ ...basis, kontoAb: d("2025-06-01") }).grundlage).toBe("SOLL");
    expect(vorauszahlungNach("GEZAHLT", basis, null)).toBe(140000);
    expect(vorauszahlungNach("EIGEN", basis, 99)).toBe(99);
  });

  it("Frist: Ende + 12 Monate, Ampel", () => {
    expect(iso(abrechnungsFrist(d("2025-12-31"), d("2026-01-10")).frist)).toBe("2026-12-31");
    expect(abrechnungsFrist(d("2025-12-31"), d("2026-10-15"))).toMatchObject({ ampel: "gelb", tageBis: 77 });
    expect(abrechnungsFrist(d("2025-12-31"), d("2026-03-01")).ampel).toBe("gruen");
    expect(abrechnungsFrist(d("2025-12-31"), d("2027-01-01")).ampel).toBe("rot");
    expect(iso(abrechnungsFrist(d("2024-02-29"), d("2024-03-01")).frist)).toBe("2025-02-28");
  });

  it("Zeitraum länger als zwölf Monate", () => {
    expect(zeitraumZuLang(d("2025-01-01"), d("2025-12-31"))).toBe(false);
    expect(zeitraumZuLang(d("2025-01-01"), d("2026-01-01"))).toBe(true);
  });
});

describe("Kostenarten und Schlüssel", () => {
  it("Vorschlag aus Buchung", () => {
    expect(kostenartAusBuchung({ kategorie: "GRUNDSTEUER" })).toBe(1);
    expect(kostenartAusBuchung({ kategorie: "VERSICHERUNG" })).toBe(13);
    expect(kostenartAusBuchung({ kategorie: "SONSTIGE", beschreibung: "Abwassergebühr 2025" })).toBe(3);
    expect(kostenartAusBuchung({ kategorie: "SONSTIGE", beschreibung: "Frischwasser" })).toBe(2);
    expect(kostenartAusBuchung({ kategorie: "INSTANDHALTUNG", beschreibung: "Wasserhahn" })).toBeNull();
    expect(kostenartAusText("Schornsteinfeger")).toBe(12);
    expect(kostenartAusText("Warmwasserkosten")).toBe(5);
    expect(kostenartText(17)).toBe("Nr. 17 Sonstige Betriebskosten");
  });

  it("Vorgabe der Aufteilung", () => {
    expect(aufteilungVorgabe(2)).toBe("ZAEHLER");
    expect(aufteilungVorgabe(4)).toBe("ZAEHLER");
    expect(aufteilungVorgabe(13)).toBe("TAGE");
    expect(rueckfallOhneZaehler(4)).toBe("GRADTAGE");
    expect(rueckfallOhneZaehler(5)).toBe("TAGE");
  });

  it("Miteigentum, Fläche, Texte", () => {
    expect(leseMiteigentum("125/10.000")).toEqual({ zaehler: 125, nenner: 10000 });
    expect(leseMiteigentum("125 / 10000")).toEqual({ zaehler: 125, nenner: 10000 });
    expect(leseMiteigentum("abc")).toBeNull();
    expect(flaecheHundertstel("65.4")).toBe(6540);
    expect(flaecheHundertstel(null)).toBeNull();
    expect(anteilText("WOHNFLAECHE", { zaehler: 6540, nenner: 24500 })).toBe("65,40 m² von 245,00 m²");
    expect(bruchProzentText({ zaehler: 6540, nenner: 24500 })).toBe("26,69\u00a0%");
  });

  it("Aufstellung: So gerechnet", () => {
    const z = aufstellungsZeile({
      bezeichnung: "Müllabfuhr",
      betragCent: 27123,
      umlagefaehig: true,
      schluessel: null,
      kostenart: 8,
      umlageschluessel: "WOHNFLAECHE",
      gesamtbetragCent: 120000,
      anteil: { zaehler: 6000, nenner: 20000 },
      aufteilung: "TAGE",
      zeit: { zaehler: 275, nenner: 365 },
      aufteilungVermerk: null,
    });
    expect(z.soGerechnet).toContain("60,00 m² von 200,00 m²");
    expect(z.soGerechnet).toContain("275/365 Tage");
    expect(z.soGerechnet).toMatch(/= 271,23\s€$/);
    expect(zeitText("GRADTAGE", { zaehler: 550 * GRADTAG_EINHEITEN_JE_PROMILLE, nenner: GRADTAG_EINHEITEN_JAHR })).toBe("Gradtage 550,0\u00a0‰ von 1.000,0\u00a0‰");
    expect(
      aufstellung([
        { ...{ bezeichnung: "x", betragCent: 1, umlagefaehig: false, schluessel: "direkt" }, kostenart: null, umlageschluessel: null, gesamtbetragCent: null, anteil: null, aufteilung: null, zeit: null, aufteilungVermerk: null },
      ]),
    ).toEqual([]);
  });
});

describe("Posten aus einer Kostenquelle", () => {
  it("Beispiel im Dateikopf: Versicherung ab Einzug 01.04.", async () => {
    const { postenFuerMieter } = await import("./posten");
    const p = perioden(jahr2025, [{ id: "mv", beginn: d("2025-04-01"), ende: null }]);
    const r = postenFuerMieter(
      { bezeichnung: "Gebäudeversicherung", kostenart: 13, betragEinheitCent: 48000, gesamtbetragCent: null, anteil: null, umlageschluessel: "DIREKT", aufteilung: null },
      p,
      "mv",
      { zeitraum: jahr2025, kostenart: 13 },
    );
    expect(r).toMatchObject({ betragCent: 36164, gesamtbetragCent: 48000, aufteilung: "TAGE", zeit: { zaehler: 275, nenner: 365 }, schluessel: "direkt zugeordnet" });
    expect(postenFuerMieter({ bezeichnung: "x", kostenart: 13, betragEinheitCent: 1, gesamtbetragCent: null, anteil: null, umlageschluessel: "DIREKT", aufteilung: null }, p, "anderes", { zeitraum: jahr2025, kostenart: 13 })).toBeNull();
  });
});
