// Paket „bedingungen“: Vertragsbedingungen, Umlageschlüssel je Kostenart, Klausel für neue Betriebskosten, Haushaltsstrom. Alle Angaben erfunden.

import { describe, expect, it } from "vitest";
import { angabenSchema, leseAngaben, werteAus, type Angaben, type Umlage } from "./angaben";
import { abweichungen, ausLetztemVertrag, BEDINGUNGEN, mitBedingungen, nurBedingungen } from "./bedingungen";
import { fehlerJeFeld, pruefeAngaben } from "./pruefung";
import { HEUTE, MODELL, vollstaendig, werte } from "./test-daten";
import { schluesselAbweichungen, sonstigeVorschlag, umlageVorschlag } from "./umlage";
import { vorbelegung } from "./vorbelegung";
import { setzeVertrag } from "./zusammenbau";

const bkText = (a: Angaben) =>
  setzeVertrag(werte(a))
    .paragraphen.find((p) => p.id === "betriebskosten")!
    .absaetze.map((x) => [x.text, ...(x.tabelle?.zeilen.map((z) => z.join(" | ")) ?? [])].join("\n"))
    .join("\n")
    .replace(/\u00a0/g, " ");
const mit = (aendern: (b: Angaben["betriebskosten"]) => void, art: Angaben["mietsache"]["art"] = "WOHNUNG") => vollstaendig((a) => ((a.mietsache.art = art), aendern(a.betriebskosten)));

describe("Vertragsbedingungen", () => {
  const vorbelegt = vorbelegung(MODELL);
  const gewaehlt = () => {
    const a = structuredClone(vorbelegt);
    a.zustand.art = "RENOVIERT";
    a.schoenheitsreparaturen = "MIETER";
    a.kleinreparaturen = { aktiv: true, einzel: "90,00", jahr: "500,00" };
    a.mietsache.schluessel = [{ art: "Haustür", anzahl: "3" }];
    a.betriebskosten.sonstige = "Dachrinnenreinigung";
    return a;
  };

  it("enthalten nie Personen, Anschrift, Beträge des Angebots oder ein bloß vorbelegtes Konto; nach dem Lesen steht alles wieder da", () => {
    const b = nurBedingungen(gewaehlt(), vorbelegt);
    expect(JSON.stringify(b)).not.toMatch(/Mustermann|Müller|Seeweg|800,00|150,00|2\.400|DE89|2027-02-01/);
    expect(b).toMatchObject({ zustand: { art: "RENOVIERT" }, zahlung: { iban: "" }, mietzeit: { beginn: "" } });
    expect(mitBedingungen(vorbelegt, leseAngaben(JSON.parse(JSON.stringify(b))))).toEqual(gewaehlt());
    // Jeder Pfad existiert im Schema.
    for (const { pfad } of BEDINGUNGEN) expect(pfad.split(".").reduce<unknown>((o, t) => (o as Record<string, unknown>)?.[t], vorbelegt), pfad).toBeDefined();
  });

  it("ohne Bedingungen bleibt die Vorbelegung unverändert; neues Angebot und neues Konto schlagen durch", () => {
    expect(mitBedingungen(vorbelegt, null)).toEqual(vorbelegt);
    const b = nurBedingungen(gewaehlt(), vorbelegt);
    const neu = vorbelegung({ ...MODELL, konto: { iban: "DE02120300000000202051", inhaber: "Erika Beispiel", bank: "" }, mietverhaeltnis: { ...MODELL.mietverhaeltnis, kaltmieteCent: 90_000 } });
    expect(mitBedingungen(neu, b)).toMatchObject({ miete: { grundmiete: "900,00" }, zahlung: { inhaber: "Erika Beispiel" }, zustand: { art: "RENOVIERT" } });
  });

  it("eigener Beginn und eigenes Konto werden gespeichert; am Mietverhältnis geht der tatsächliche Beginn vor", () => {
    const a = gewaehlt();
    a.mietzeit.beginn = "2027-03-15";
    a.zahlung = { iban: "DE02 1203 0000 0000 2020 51", inhaber: "Erika Beispiel", bank: "", lastschrift: false };
    const b = nurBedingungen(a, vorbelegt);
    expect(mitBedingungen(vorbelegt, b)).toMatchObject({ mietzeit: { beginn: "2027-03-15" }, zahlung: { inhaber: "Erika Beispiel" } });
    expect(mitBedingungen(vorbelegt, b, { beginnFest: true }).mietzeit.beginn).toBe("2027-02-01");
  });

  it("dieselbe Prüfung wie im Vertrag: Schönheitsreparaturen beim Mieter nur bei renovierter Übergabe", () => {
    const a = gewaehlt();
    a.zustand.art = "UNRENOVIERT";
    expect(fehlerJeFeld(pruefeAngaben(werteAus(a), { heute: HEUTE }))).toHaveProperty("schoenheitsreparaturen");
    expect(fehlerJeFeld(pruefeAngaben(werteAus(gewaehlt()), { heute: HEUTE }))).toEqual({});
  });

  it("nennt Abweichungen des Vertrags; Leerzeichen in der IBAN und Grenzen ohne Klausel zählen nicht", () => {
    const soll = mitBedingungen(vorbelegt, nurBedingungen(gewaehlt(), vorbelegt));
    const ist = structuredClone(soll);
    ist.zahlung.iban = "DE89370400440532013000";
    ist.miete.grundmiete = "1";
    expect(abweichungen(ist, soll)).toEqual([]);
    ist.zustand.art = "UNRENOVIERT";
    ist.mietsache.schluessel[0].anzahl = "2";
    ist.kleinreparaturen = { aktiv: false, einzel: "1", jahr: "1" };
    expect(abweichungen(ist, soll).map((x) => x.text)).toEqual(["Schlüssel", "Zustand bei Übergabe", "Kleinreparaturen"]);
  });

  it("aus dem letzten Vertrag kommt nur, was an der Einheit hängt", () => {
    const alt = gewaehlt();
    alt.sondervereinbarungen = "Herr Beispiel darf den Garten nutzen.";
    alt.mietzeit = { ...alt.mietzeit, verzicht: true, verzichtBis: "2028-01-01" };
    const neu = ausLetztemVertrag(vorbelegt, alt);
    expect(neu).toMatchObject({ zustand: { art: "" }, schoenheitsreparaturen: "GESETZLICH", sondervereinbarungen: "", mietzeit: { verzicht: false }, betriebskosten: { sonstige: "Dachrinnenreinigung" }, kleinreparaturen: { aktiv: true, einzel: "90,00", jahr: "570,00" } });
    expect(neu.mietsache.schluessel).toEqual([{ art: "Haustür", anzahl: "3" }]);
  });
});

describe("Betriebskosten im Vertragstext (Vorlage 1.4)", () => {
  const ALT_FLAECHE =
    "Die Betriebskosten werden nach dem Anteil der Wohnfläche (§ 556a Abs. 1 BGB) umgelegt, soweit sie nicht nach erfasstem Verbrauch oder erfasster Verursachung abgerechnet werden. Die Kosten von Heizung und Warmwasser werden nach der Heizkostenverordnung verteilt, also zu mindestens 50 und höchstens 70 Prozent nach dem erfassten Verbrauch und im Übrigen nach der Wohnfläche.";

  it("ohne die neuen Angaben wortgleich zu 1.3, auch für ältere Entwürfe ohne diese Felder", () => {
    expect(bkText(vollstaendig()).endsWith(ALT_FLAECHE)).toBe(true);
    const roh = JSON.parse(JSON.stringify(vollstaendig()));
    delete roh.betriebskosten.jeKostenart;
    delete roh.betriebskosten.neueKosten;
    expect(bkText(leseAngaben(roh))).toBe(bkText(vollstaendig()));
    expect(bkText(mit((b) => (b.schluessel = "MITEIGENTUM"), "EIGENTUMSWOHNUNG"))).toContain("nach dem Verhältnis der Miteigentumsanteile, wie es für die Wohnungseigentümergemeinschaft gilt (§ 556a Abs. 3 BGB) umgelegt, soweit");
  });

  it("WEG: jeweils geltender Maßstab mit Rückfall auf die Wohnfläche, Grundsteuer direkt, Heizkosten nach HeizkostenV", () => {
    const t = bkText(mit((b) => Object.assign(b, { schluessel: "WEG", jeKostenart: [{ nr: 1, schluessel: "DIREKT" }], sonstige: "Wartung Rauchwarnmelder" }), "EIGENTUMSWOHNUNG"));
    expect(t).toContain("17 | Sonstige Betriebskosten: Wartung Rauchwarnmelder");
    expect(t).toContain("1 | Grundsteuer | in der Höhe, in der die Kosten für die Mietsache selbst erhoben werden");
    expect(t).toContain("Alle übrigen Betriebskosten werden nach dem Maßstab umgelegt, der für die Verteilung zwischen den Wohnungseigentümern jeweils gilt; ändert die Gemeinschaft ihn, gilt der geänderte Maßstab.");
    expect(t).toContain("Widerspricht er billigem Ermessen, ist der Anteil der Wohnfläche maßgeblich (§ 556a Abs. 3 BGB).");
    expect(t).toContain("mindestens 50 und höchstens 70 Prozent");
    // Der Maßstab der Gemeinschaft geht auch dem Verbrauch vor.
    expect(t).not.toContain("werden danach verteilt");
    expect(bkText(mit((b) => (b.schluessel = "WEG"), "EIGENTUMSWOHNUNG"))).toContain("Die Betriebskosten werden nach dem Maßstab umgelegt");
  });

  it("Haus ohne WEG: je Kostenart ein Schlüssel in der Reihenfolge der Nummern, Auffangregel für den Rest", () => {
    const t = bkText(mit((b) => (b.jeKostenart = [{ nr: 8, schluessel: "EINHEITEN" }, { nr: 2, schluessel: "VERBRAUCH" }, { nr: 17, schluessel: "PERSONEN" }])));
    expect(t.indexOf("2 | Wasserversorgung | nach dem erfassten Verbrauch; soweit er nicht erfasst ist, nach dem Anteil der Wohnfläche")).toBeGreaterThan(0);
    expect(t.indexOf("8 | Straßenreinigung und Müll | zu gleichen Teilen je Wohneinheit")).toBeGreaterThan(t.indexOf("2 | Wasserversorgung | nach"));
    // Nr. 17 ist im Vertrag gar nicht vereinbart, also auch kein Schlüssel dafür.
    expect(t).not.toContain("Bewohner");
    expect(t).toContain("Alle übrigen Betriebskosten werden nach dem Anteil der Wohnfläche umgelegt. Kosten, die von einem erfassten Verbrauch oder einer erfassten Verursachung abhängen, werden danach verteilt.");
  });

  it("Heizung und Warmwasser lassen sich nicht wählen; doppelte Kostenart ist ein Fehler; WEG-Schlüssel an einer Mietwohnung warnt", () => {
    expect(angabenSchema.parse({ betriebskosten: { jeKostenart: [{ nr: 4, schluessel: "PERSONEN" }] } }).betriebskosten.jeKostenart).toEqual([]);
    const pruefe = (a: Angaben) => pruefeAngaben(werteAus(a), { heute: HEUTE });
    expect(fehlerJeFeld(pruefe(mit((b) => (b.jeKostenart = [{ nr: 8, schluessel: "EINHEITEN" }, { nr: 8, schluessel: "PERSONEN" }]))))).toHaveProperty(["betriebskosten.jeKostenart"]);
    expect(pruefe(mit((b) => (b.schluessel = "WEG"))).some((h) => h.feld === "betriebskosten.schluessel" && h.stufe === "warnung")).toBe(true);
    expect(pruefe(mit((b) => (b.schluessel = "WEG"), "EIGENTUMSWOHNUNG"))).toEqual([]);
  });

  it("Klausel für neue Betriebskosten: Standard aus, nur bei Vorauszahlung, ohne nicht genannte sonstige", () => {
    expect(leseAngaben({}).betriebskosten.neueKosten).toBe(false);
    expect(bkText(vollstaendig())).not.toContain("erstmals");
    const an = bkText(mit((b) => (b.neueKosten = true)));
    expect(an).toContain("Entstehen während der Mietzeit Kosten einer der oben genannten Kostenarten erstmals");
    expect(an).toContain("die in diesem Vertrag nicht genannt sind, fallen nicht darunter");
    expect(bkText(mit((b) => Object.assign(b, { neueKosten: true, art: "PAUSCHALE" })))).not.toContain("erstmals");
  });
});

describe("Haushaltsstrom", () => {
  const mv = (o: Partial<(typeof MODELL)["mietverhaeltnis"]>) => vorbelegung({ ...MODELL, mietverhaeltnis: { ...MODELL.mietverhaeltnis, ...o } }).betriebskosten;
  it("steckt nie in der Vorauszahlung auf Betriebskosten", () => {
    expect(mv({ nebenkostenVorauszahlungCent: 24_000, heizkostenCent: 8_000, haushaltsstromCent: 4_000 })).toMatchObject({ betrag: "120,00", heizung: "GETRENNT", heizBetrag: "80,00" });
    expect(mv({ nebenkostenVorauszahlungCent: 16_000, haushaltsstromCent: 4_000 }).betrag).toBe("120,00");
    expect(mv({ nebenkostenVorauszahlungCent: 4_000, haushaltsstromCent: 4_000 }).betrag).toBe("");
  });
});

describe("Kleinreparaturen: Richtwerte", () => {
  it("über 100 € umstritten, über 120 € ohne Beleg", () => {
    const text = (einzel: string) => pruefeAngaben(werteAus(vollstaendig((a) => (a.kleinreparaturen = { aktiv: true, einzel, jahr: "570" }))), { heute: HEUTE }).find((h) => h.feld === "kleinreparaturen.einzel")?.text;
    expect(text("100")).toBeUndefined();
    expect(text("120")).toContain("urteilen Amtsgerichte verschieden");
    expect(text("121")).toContain("keine Entscheidung belegt");
  });
});

describe("Umlageschlüssel: Vorschlag und Vergleich", () => {
  const p = (kostenart: number | null, umlageschluessel: string | null) => ({ kostenart, umlageschluessel });
  it("Vorschlag: WEG wie in der Gemeinschaft mit direkten Ausnahmen; Haus je Kostenart, Unklares wird gemeldet", () => {
    expect(umlageVorschlag(true, [p(1, "DIREKT"), p(2, "HAUSVERWALTUNG"), p(8, "MITEIGENTUM"), p(4, "HAUSVERWALTUNG")])).toEqual({ umlage: { schluessel: "WEG", jeKostenart: [{ nr: 1, schluessel: "DIREKT" }] }, unklar: [] });
    expect(umlageVorschlag(false, [p(13, "WOHNFLAECHE"), p(8, "EINHEITEN"), p(8, "EINHEITEN"), p(2, "VERBRAUCH"), p(9, "ANTEIL"), p(10, "PERSONEN"), p(10, "EINHEITEN"), p(6, "VERBRAUCH"), p(null, "PERSONEN")])).toEqual({
      umlage: { schluessel: "WOHNFLAECHE", jeKostenart: [{ nr: 2, schluessel: "VERBRAUCH" }, { nr: 8, schluessel: "EINHEITEN" }] },
      unklar: [9, 10],
    });
  });

  it("Vergleich: meldet nur echte Abweichungen", () => {
    const posten = (kostenart: number | null, umlageschluessel: string | null, umlagefaehig = true) => ({ kostenart, umlageschluessel, umlagefaehig, bezeichnung: `P${kostenart}` });
    const alle = [posten(13, "HAUSVERWALTUNG"), posten(8, "PERSONEN"), posten(2, "VERBRAUCH"), posten(1, "DIREKT"), posten(4, "HAUSVERWALTUNG"), posten(9, "WOHNFLAECHE"), posten(10, "PERSONEN", false), posten(null, "PERSONEN"), posten(11, null)];
    const namen = (u: Umlage) => schluesselAbweichungen(u, alle).map((x) => x.posten.bezeichnung);
    expect(namen({ schluessel: "WOHNFLAECHE", jeKostenart: [] })).toEqual(["P13", "P8"]);
    expect(namen({ schluessel: "WOHNFLAECHE", jeKostenart: [{ nr: 8, schluessel: "PERSONEN" }, { nr: 9, schluessel: "VERBRAUCH" }] })).toEqual(["P13"]);
    expect(namen({ schluessel: "MITEIGENTUM", jeKostenart: [] })).toEqual(["P8", "P9"]);
    expect(namen({ schluessel: "WEG", jeKostenart: [] })).toEqual([]);
  });

  it("Vorschlag sonstiger Betriebskosten: nur Nr. 17, ohne Haushaltsstrom, Heizung, Beträge, Jahre und Doppelte", () => {
    const x = (bezeichnung: string, gruppe: "KALT" | "HEIZUNG" | "STROM" = "KALT", kostenart = 17, umlagefaehig = true) => ({ bezeichnung, gruppe, kostenart, umlagefaehig });
    expect(sonstigeVorschlag([x("Wartung Rauchwarnmelder 2025"), x("Strom Wohnungszähler", "STROM"), x("Dachrinnenreinigung"), x("dachrinnenreinigung (2025)"), x("Müll", "KALT", 8), x("Wärmedienst", "HEIZUNG"), x("Verwaltung", "KALT", 17, false), x("Sonstige Betriebskosten")])).toBe("Wartung Rauchwarnmelder, Dachrinnenreinigung");
    expect(sonstigeVorschlag([])).toBe("");
  });
});
