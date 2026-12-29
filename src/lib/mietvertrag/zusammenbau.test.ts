import { describe, expect, it } from "vitest";
import type { Angaben } from "./angaben";
import { HEUTE, MODELL, vollstaendig, werte } from "./test-daten";
import { fehlerJeFeld, pruefeAngaben } from "./pruefung";
import { leseAngaben, werteAus } from "./angaben";
import { MELDUNG_EMAIL } from "@/lib/email-form";
import { vorbelegung } from "./vorbelegung";
import { BAUSTEINE } from "./vorlage";
import { nummeriere, verweis, type Paragraph } from "./vertrag";
import { setzeVertrag } from "./zusammenbau";

const vertrag = (a: Angaben) => setzeVertrag(werte(a));
const ids = (a: Angaben) => vertrag(a).paragraphen.map((p) => p.id);
const text = (p: Paragraph | undefined) =>
  p ? p.absaetze.map((a) => [a.text, ...(a.liste ?? []), ...(a.tabelle?.zeilen.flat() ?? [])].join("\n")).join("\n").replace(/\u00a0/g, " ") : "";
const paragraph = (a: Angaben, id: string) => vertrag(a).paragraphen.find((p) => p.id === id);

/** Alle Wahlmöglichkeiten, die die Paragraphen verändern. */
const VARIANTEN: [string, (a: Angaben) => void][] = [
  ["Standard", () => {}],
  ["Eigentumswohnung, Miteigentum", (a) => ((a.mietsache.art = "EIGENTUMSWOHNUNG"), (a.betriebskosten.schluessel = "MITEIGENTUM"))],
  ["andere Mietsache", (a) => ((a.mietsache.art = "ANDERES"), (a.mietsache.artText = "das Apartment"))],
  ["Kündigungsverzicht", (a) => ((a.mietzeit.verzicht = true), (a.mietzeit.verzichtBis = "2029-01-31"))],
  [
    "Zeitmietvertrag",
    (a) => Object.assign(a.mietzeit, { art: "ZEITMIETVERTRAG", ende: "2029-01-31", grund: "EIGENNUTZUNG", grundText: "Tochter zieht ein." }),
  ],
  ["Staffelmiete", (a) => ((a.miete.erhoehung = "STAFFEL"), (a.miete.staffeln = [{ ab: "2028-02-01", betrag: "820" }]))],
  ["Indexmiete", (a) => (a.miete.erhoehung = "INDEX")],
  ["Vormiete", (a) => ((a.miete.bremse = "VORMIETE"), (a.miete.vormiete = "790"))],
  ["Ausnahme Neubau", (a) => ((a.miete.bremse = "AUSNAHME"), (a.miete.ausnahme = "NEUBAU"))],
  ["Pauschale", (a) => (a.betriebskosten.art = "PAUSCHALE")],
  ["Pauschale, Heizung getrennt", (a) => Object.assign(a.betriebskosten, { art: "PAUSCHALE", heizung: "GETRENNT", heizBetrag: "60" })],
  ["Heizung beim Mieter", (a) => (a.betriebskosten.heizung = "MIETER_DIREKT")],
  ["Lastschrift", (a) => (a.zahlung.lastschrift = true)],
  ["Sparbuch", (a) => (a.kaution.art = "SPARBUCH")],
  ["Bürgschaft", (a) => (a.kaution.art = "BUERGSCHAFT")],
  ["ohne Kaution", (a) => (a.kaution.betrag = "")],
  ["renoviert, Mieter renoviert", (a) => ((a.zustand.art = "RENOVIERT"), (a.schoenheitsreparaturen = "MIETER"))],
  ["Zustand beschrieben, ohne Protokoll", (a) => Object.assign(a.zustand, { art: "BESCHREIBUNG", beschreibung: "Bad neu", protokoll: false })],
  ["Kleinreparaturen", (a) => (a.kleinreparaturen.aktiv = true)],
  ["ein Mieter", (a) => (a.mieter = a.mieter.slice(0, 1))],
  ["Anlagen", (a) => Object.assign(a.anlagen, { hausordnung: true, energieausweis: true, energieausweisDatum: "2024-05-01", datenschutz: true, weitere: "Grundriss" })],
  ["Sondervereinbarungen", (a) => (a.sondervereinbarungen = "Der Mieter darf den Garten nutzen.\n\nEin Fahrradstellplatz wird gestellt.")],
  ["Mietbeginn zur Monatsmitte", (a) => (a.mietzeit.beginn = "2027-02-15")],
  ["Haus ohne Regelungen", (a) => (a.mietsache.art = "HAUS")],
  [
    "Haus, Teil des Grundstücks, alles beim Mieter",
    (a) => {
      a.mietsache.art = "HAUS";
      Object.assign(a.haus, { grundstueck: "TEIL", grundstueckText: "Garten hinter dem Haus.", grundstueckFlaeche: "420", garten: "MIETER", wege: "MIETER", wartung: "MIETER" });
    },
  ],
  ["Haus, alles beim Vermieter", (a) => ((a.mietsache.art = "HAUS"), Object.assign(a.haus, { garten: "VERMIETER", wege: "VERMIETER", wartung: "VERMIETER" }))],
];

describe("Zusammenbau des Vertrags", () => {
  it.each(VARIANTEN)("%s: fortlaufend nummeriert, ohne Lücken, Verweise aufgelöst, keine leeren Werte", (_, aendern) => {
    const a = vollstaendig(aendern);
    expect(fehlerJeFeld(pruefeAngaben(werteAus(a), { heute: HEUTE, vollstaendig: true }))).toEqual({});
    const v = vertrag(a);
    expect(v.luecken).toEqual([]);
    expect(v.paragraphen.map((p) => p.nummer)).toEqual(v.paragraphen.map((_, i) => i + 1));
    const alles = v.paragraphen.map(text).join("\n") + v.parteien.vermieter.join() + v.parteien.mieter.flat().join();
    expect(alles).not.toMatch(/\{\{|undefined|null|NaN|\[fehlt/);
  });

  it("Standard: Paragraphen in fester Reihenfolge, wahlweise Paragraphen entfallen", () => {
    expect(ids(vollstaendig())).toEqual([
      "mietsache",
      "mietzeit",
      "miete",
      "betriebskosten",
      "zahlung",
      "kaution",
      "zustand",
      "schoenheit",
      "erhaltung",
      "nutzung",
      "betreten",
      "rueckgabe",
      "mehrereMieter",
      "schluss",
    ]);
  });

  it("Nummern rücken auf und Querverweise folgen", () => {
    const standard = vertrag(vollstaendig());
    expect(text(standard.paragraphen.find((p) => p.id === "zahlung"))).toContain("nach § 3 und § 4");
    const mitStaffel = vertrag(vollstaendig((a) => ((a.miete.erhoehung = "STAFFEL"), (a.miete.staffeln = [{ ab: "2028-02-01", betrag: "820" }]))));
    expect(mitStaffel.paragraphen.find((p) => p.id === "staffel")?.nummer).toBe(4);
    expect(text(mitStaffel.paragraphen.find((p) => p.id === "miete"))).toContain("nach § 4");
    expect(text(mitStaffel.paragraphen.find((p) => p.id === "zahlung"))).toContain("nach § 3 und § 5");
    expect(mitStaffel.paragraphen.find((p) => p.id === "schluss")?.nummer).toBe(standard.paragraphen.length + 1);
    // Rückgabe verweist auf die Schönheitsreparaturen, auch wenn davor Paragraphen entfallen
    const ohneKaution = vertrag(vollstaendig((a) => (a.kaution.betrag = "")));
    const sr = ohneKaution.paragraphen.find((p) => p.id === "schoenheit")!.nummer;
    expect(text(ohneKaution.paragraphen.find((p) => p.id === "rueckgabe"))).toContain(`nach § ${sr}.`);
  });

  it("Verweis auf einen entfallenen Paragraphen ist ein Fehler der Vorlage", () => {
    expect(() => nummeriere([{ id: "a", titel: "A", absaetze: [{ text: `siehe ${verweis("fehlt")}` }] }])).toThrow(/fehlt/);
  });

  it("jede Wahlmöglichkeit erzeugt den erwarteten Baustein", () => {
    const p = (aendern: (a: Angaben) => void, id: string) => text(paragraph(vollstaendig(aendern), id));
    expect(p(() => {}, "mietzeit")).toContain("auf unbestimmte Zeit");
    expect(p(() => {}, "mietzeit")).not.toContain("verzichten");
    // Ab Vorlage 1.3: gesetzliche Fristen als Wiedergabe des Gesetzes, auch mit Kündigungsverzicht, nie beim Zeitmietvertrag
    for (const i of [0, 3]) {
      expect(p(VARIANTEN[i][1], "mietzeit")).toContain("spätestens am dritten Werktag eines Kalendermonats zum Ablauf des übernächsten Monats");
      expect(p(VARIANTEN[i][1], "mietzeit")).toContain("auf sechs und dann auf neun Monate; für den Mieter bleibt es bei der Grundfrist");
      expect(p(VARIANTEN[i][1], "mietzeit")).toContain("treffen keine eigene Regelung");
    }
    expect(p(VARIANTEN[4][1], "mietzeit")).not.toMatch(/dritten Werktag|573c/);
    expect(p(VARIANTEN[3][1], "mietzeit")).toContain("verzichten bis zum 31.01.2029");
    const zeit = p(VARIANTEN[4][1], "mietzeit");
    expect(zeit).toContain("endet am 31.01.2029");
    expect(zeit).toContain("§ 575 Abs. 1 Satz 1 Nr. 1 BGB");
    expect(zeit).toContain("Tochter zieht ein.");
    expect(p(VARIANTEN[5][1], "staffel")).toContain("820,00 €");
    expect(p(VARIANTEN[6][1], "index")).toContain("Verbraucherpreisindex");
    expect(p(VARIANTEN[7][1], "miete")).toContain("790,00 €");
    expect(p(VARIANTEN[8][1], "miete")).toContain("§ 556f Satz 1 BGB");
    expect(p(() => {}, "miete")).toContain("§§ 558 bis 560 BGB");
    expect(p(() => {}, "miete")).toContain("950,00 €");
    expect(p(VARIANTEN[9][1], "betriebskosten")).toContain("Pauschale von 150,00 €");
    expect(p(VARIANTEN[9][1], "betriebskosten")).not.toContain("§ 556a");
    expect(p(VARIANTEN[10][1], "betriebskosten")).toContain("gesonderte monatliche Vorauszahlung von 60,00 €");
    expect(p(VARIANTEN[10][1], "miete")).toContain("1.010,00 €");
    expect(p(() => {}, "betriebskosten")).toContain("Vorauszahlung von 150,00 €");
    expect(p(() => {}, "betriebskosten")).toContain("Heizkostenverordnung");
    expect(p(VARIANTEN[11][1], "betriebskosten")).not.toContain("Heizkostenverordnung");
    expect(p(VARIANTEN[1][1], "betriebskosten")).toContain("Miteigentumsanteile");
    expect(p(VARIANTEN[1][1], "mietsache")).toContain("Sondereigentum");
    expect(p(VARIANTEN[2][1], "mietsache")).toContain("das Apartment");
    expect(p(() => {}, "zahlung")).toContain("DE89 3704 0044 0532 0130 00");
    expect(p(VARIANTEN[12][1], "zahlung")).toContain("SEPA-Lastschriftverfahren");
    expect(p(() => {}, "kaution")).toContain("drei gleichen monatlichen Teilzahlungen");
    expect(p(() => {}, "kaution")).toContain("§ 551 Abs. 3 BGB");
    expect(p(VARIANTEN[13][1], "kaution")).toContain("Sparkonto");
    expect(p(VARIANTEN[14][1], "kaution")).toContain("Bürgschaft");
    expect(p(VARIANTEN[14][1], "kaution")).not.toContain("Teilzahlungen");
    expect(ids(vollstaendig(VARIANTEN[15][1]))).not.toContain("kaution");
    expect(p(() => {}, "schoenheit")).toContain("gesetzliche Regelung");
    expect(p(VARIANTEN[16][1], "schoenheit")).toContain("Feste Fristen gelten nicht");
    expect(p(VARIANTEN[16][1], "zustand")).toContain("renoviert");
    expect(p(VARIANTEN[17][1], "zustand")).toContain("Bad neu");
    expect(p(VARIANTEN[17][1], "zustand")).not.toContain("Übergabeprotokoll");
    expect(p(() => {}, "zustand")).toContain("Übergabeprotokoll");
    expect(p(VARIANTEN[18][1], "kleinreparaturen")).toContain("100,00 €");
    expect(p(VARIANTEN[18][1], "kleinreparaturen")).toContain("570,00 €");
    expect(ids(vollstaendig(VARIANTEN[19][1]))).not.toContain("mehrereMieter");
    expect(p(VARIANTEN[20][1], "weiteres")).toContain("Energieausweis vom 01.05.2024");
    expect(vertrag(vollstaendig(VARIANTEN[20][1])).anlagen).toEqual(["Übergabeprotokoll (bei Übergabe der Wohnung)", "Hausordnung", "Datenschutzhinweise", "Grundriss"]);
    expect(paragraph(vollstaendig(VARIANTEN[21][1]), "sonder")?.absaetze).toHaveLength(2);
    expect(p(VARIANTEN[22][1], "zahlung")).toContain("anteilig");
    expect(p(() => {}, "zahlung")).not.toContain("anteilig");
  });

  it("Haus (Vorlage 1.1): Mietsache mit Grundstück, „das Haus“ statt „die Wohnung“, Paragraph nur mit Regelungen", () => {
    const ohne = vollstaendig((a) => (a.mietsache.art = "HAUS"));
    expect(ids(ohne)).not.toContain("haus");
    const ms = text(paragraph(ohne, "mietsache"));
    expect(ms).toContain("Vermietet wird zu Wohnzwecken das Haus „WE 3“ (2. OG links) auf dem Grundstück Seeweg 1, 12345 Berlin.");
    expect(ms).toContain("Mitvermietet ist das Grundstück mit Garten, Zugängen und Zufahrt zur alleinigen Nutzung.");
    expect(ms).toContain("Das Haus hat 2,5 Zimmer.");
    expect(ms).not.toContain("im Haus Seeweg");
    const nurHaus = vollstaendig((a) => ((a.mietsache.art = "HAUS"), (a.mietsache.bezeichnung = "Haus"), (a.mietsache.lage = "")));
    expect(text(paragraph(nurHaus, "mietsache"))).toContain("Vermietet wird zu Wohnzwecken das Haus auf dem Grundstück Seeweg 1");
    expect(text(paragraph(ohne, "zustand"))).toContain("übergibt das Haus unrenoviert");
    expect(text(paragraph(ohne, "erhaltung"))).toContain("Das Haus ist mit Rauchwarnmeldern");
    expect(vertrag(ohne).anlagen[0]).toBe("Übergabeprotokoll (bei Übergabe des Hauses)");
    const alles = vertrag(ohne).paragraphen.map(text).join("\n");
    expect(alles).not.toMatch(/[Dd]ie Wohnung/);

    const mieter = vollstaendig(VARIANTEN[24][1]);
    expect(text(paragraph(mieter, "mietsache"))).toContain("nur folgender Teil mitvermietet: Garten hinter dem Haus. Den übrigen Teil");
    expect(text(paragraph(mieter, "mietsache"))).toContain("etwa 420 m² groß");
    const haus = text(paragraph(mieter, "haus"));
    expect(haus).toContain("Rasen mähen");
    expect(haus).toContain("örtlichen Satzung");
    expect(haus).toContain("beauftragt die vorgeschriebenen Messungen");
    expect(haus.match(/keine Kosten als Betriebskosten/g)).toHaveLength(2);
    expect(paragraph(mieter, "haus")?.nummer).toBe(ids(mieter).indexOf("erhaltung") + 2);
    const hinweise = pruefeAngaben(werteAus(mieter), { heute: HEUTE, vollstaendig: true });
    expect(hinweise.filter((h) => h.stufe === "warnung").map((h) => h.feld)).toContain("haus.wartung");

    const vermieter = text(paragraph(vollstaendig(VARIANTEN[25][1]), "haus"));
    expect(vermieter).toContain("§ 2 Nr. 10 BetrKV, § 4");
    expect(vermieter).toMatch(/den Zugang \(§ \d+\)/);
  });

  it("Haus: Teil des Grundstücks braucht eine Beschreibung; Wohnungstext bleibt wie in Vorlage 1.0", () => {
    const a = vollstaendig((x) => ((x.mietsache.art = "HAUS"), (x.haus.grundstueck = "TEIL")));
    expect(fehlerJeFeld(pruefeAngaben(werteAus(a), { heute: HEUTE, vollstaendig: true }))).toHaveProperty("haus.grundstueckText");
    const wohnung = vollstaendig();
    expect(text(paragraph(wohnung, "mietsache"))).toContain("„WE 3“ (2. OG links) im Haus Seeweg 1, 12345 Berlin.");
    expect(text(paragraph(wohnung, "mietsache"))).toContain("Die Wohnung hat 2,5 Zimmer.");
    expect(text(paragraph(wohnung, "zustand"))).toContain("übergibt die Wohnung unrenoviert in dem Zustand, in dem der Mieter sie besichtigt hat.");
  });

  it("Parteien, Unterschriften und Abschluss", () => {
    const v = vertrag(vollstaendig((a) => (a.mieter[0].geburtsdatum = "1990-03-04")));
    expect(v.parteien.vermieter[0]).toBe("Max Mustermann");
    expect(v.parteien.mieter[0]).toEqual(["Anna Müller", "geboren am 04.03.1990"]);
    expect(v.unterschriften.map((u) => u.beschriftung)).toEqual(["Vermieter", "Mieter 1", "Mieter 2"]);
    expect(v.abschluss).toEqual({ ort: "Berlin", datum: "20.12.2026" });
  });

  it("Kontakt der Mieter (Paket „mieterkontakt“): je eine Zeile nach der Anschrift, leere Felder erscheinen nicht", () => {
    const voll = { geburtsdatum: "1990-03-04", anschrift: "Altweg 2\n10115 Berlin", email: " anna@example.com ", telefon: "0170 1234567" };
    const v = vertrag(vollstaendig((a) => (Object.assign(a.mieter[0], voll), (a.mieter[1].telefon = "030 7654321"))));
    expect(v.parteien.mieter).toEqual([
      ["Anna Müller", "geboren am 04.03.1990", "bisherige Anschrift: Altweg 2, 10115 Berlin", "E-Mail: anna@example.com", "Telefon: 0170 1234567"],
      ["Jörg Weiß", "Telefon: 030 7654321"],
    ]);
    expect(v.paragraphen).toEqual(vertrag(vollstaendig()).paragraphen);
  });

  it("Kontakt der Mieter: vorbelegt, in alten Entwürfen leer, ungültige E-Mail als Fehler am Feld", () => {
    const a = vorbelegung({ ...MODELL, mieter: [{ name: "Anna Müller", email: "anna@example.com", telefon: "0170 1234567" }, { name: "Jörg Weiß", email: null, telefon: null }] });
    expect(a.mieter).toEqual([
      { name: "Anna Müller", geburtsdatum: "", anschrift: "", email: "anna@example.com", telefon: "0170 1234567" },
      { name: "Jörg Weiß", geburtsdatum: "", anschrift: "", email: "", telefon: "" },
    ]);
    const alt = leseAngaben({ mieter: [{ name: "Anna Müller", geburtsdatum: "", anschrift: "" }] });
    expect(alt.mieter[0]).toMatchObject({ email: "", telefon: "" });
    expect(vertrag(alt).parteien.mieter).toEqual([["Anna Müller"]]);
    expect(werteAus(vollstaendig((x) => (x.mieter[1].email = "joerg@example"))).fehler).toEqual({ "mieter.1.email": MELDUNG_EMAIL });
    expect(werteAus(a).fehler).toEqual({});
  });

  it("Vorschau mit fehlenden Angaben zeigt Lücken statt leerer Werte", () => {
    const v = vertrag(vollstaendig((a) => ((a.miete.grundmiete = ""), (a.vermieter.name = ""))));
    expect(v.luecken).toEqual(expect.arrayContaining(["Grundmiete", "Name des Vermieters"]));
    expect(text(v.paragraphen.find((p) => p.id === "miete"))).toContain("[fehlt: Grundmiete]");
  });

  it("die Vorlage hat jeden Baustein genau einmal", () => {
    expect(new Set(BAUSTEINE).size).toBe(BAUSTEINE.length);
  });
});
