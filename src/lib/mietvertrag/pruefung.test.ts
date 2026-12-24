import { describe, expect, it } from "vitest";
import { leseIban } from "@/lib/iban";
import { leseAngaben, werteAus, type Angaben } from "./angaben";
import { fehlerJeFeld, pruefeAngaben } from "./pruefung";
import { HEUTE, MODELL, vollstaendig } from "./test-daten";
import { vorbelegung, vorgabeKleinreparaturJahr } from "./vorbelegung";
import { leseDatum, plusJahre } from "@/lib/datum";

const pruefe = (a: Angaben, vollstaendigPruefen = true) => pruefeAngaben(werteAus(a), { heute: HEUTE, vollstaendig: vollstaendigPruefen });
const an = (a: Angaben, feld: string) => pruefe(a).filter((h) => h.feld === feld);

describe("Vorbelegung", () => {
  it("übernimmt Vermieter, Mietsache, Mieter, Miete, Vorauszahlung, Kaution und Beginn aus dem Modell", () => {
    const a = vorbelegung(MODELL);
    expect(a.vermieter).toMatchObject({ name: "Max Mustermann", anschrift: "Am Markt 1, 10115 Berlin", email: "max@example.com" });
    expect(a.zahlung).toMatchObject({ iban: "DE89 3704 0044 0532 0130 00", inhaber: "Max Mustermann", bank: "Commerzbank" });
    expect(a.mieter.map((m) => m.name)).toEqual(["Anna Müller", "Jörg Weiß"]);
    expect(a.mietsache).toMatchObject({ art: "WOHNUNG", bezeichnung: "WE 3", lage: "2. OG links", strasse: "Seeweg 1", plz: "12345", ort: "Berlin", wohnflaeche: "65,5", zimmer: "2,5" });
    expect(a.mietzeit).toMatchObject({ beginn: "2027-02-01", art: "UNBEFRISTET", verzicht: false });
    expect(a.miete).toMatchObject({ grundmiete: "800,00", erhoehung: "GESETZLICH" });
    expect(a.betriebskosten).toMatchObject({ art: "VORAUSZAHLUNG", betrag: "150,00", heizung: "IN_BETRIEBSKOSTEN", schluessel: "WOHNFLAECHE" });
    expect(a.kaution).toEqual({ betrag: "2.400,00", art: "BAR" });
    expect(a.schoenheitsreparaturen).toBe("GESETZLICH");
    expect(a.kleinreparaturen).toEqual({ aktiv: false, einzel: "100,00", jahr: "570,00" });
    expect(a.abschluss.ort).toBe("Berlin");
  });

  it("erkennt eine Eigentumswohnung und kommt ohne Vermieter-Angaben aus", () => {
    const a = vorbelegung({ ...MODELL, vermieter: null, konto: { iban: "", inhaber: "", bank: "" }, wohnung: { ...MODELL.wohnung, wegNummer: "7" } });
    expect(a.mietsache.art).toBe("EIGENTUMSWOHNUNG");
    expect(a.vermieter.name).toBe("");
    expect(a.zahlung.iban).toBe("");
  });

  it("Jahresgrenze Kleinreparaturen: 6 % der Jahresgrundmiete, auf 10 € abgerundet", () => {
    expect(vorgabeKleinreparaturJahr(80_000)).toBe(57_000);
    expect(vorgabeKleinreparaturJahr(123_456)).toBe(88_000);
  });
});

describe("Prüfregeln", () => {
  it("vollständige Angaben haben keine Fehler", () => {
    expect(fehlerJeFeld(pruefe(vollstaendig()))).toEqual({});
  });

  it("meldet fehlende Pflichtangaben nur bei vollständiger Prüfung", () => {
    const a = vollstaendig((x) => {
      x.vermieter.name = "";
      x.miete.grundmiete = "";
      x.zustand.art = "";
    });
    expect(fehlerJeFeld(pruefe(a, false))).toEqual({});
    expect(Object.keys(fehlerJeFeld(pruefe(a)))).toEqual(expect.arrayContaining(["vermieter.name", "miete.grundmiete", "zustand.art"]));
  });

  it("meldet unlesbare Beträge, Daten und IBAN immer", () => {
    const a = vollstaendig((x) => {
      x.miete.grundmiete = "viel";
      x.mietzeit.beginn = "31.02.2027";
      x.zahlung.iban = "DE00 3704 0044 0532 0130 00";
    });
    const f = fehlerJeFeld(pruefe(a, false));
    expect(f["miete.grundmiete"]).toMatch(/Betrag/);
    expect(f["mietzeit.beginn"]).toMatch(/Datum/);
    expect(f["zahlung.iban"]).toMatch(/Prüfziffer/);
  });

  it("Kaution über drei Monatskaltmieten", () => {
    expect(an(vollstaendig((x) => (x.kaution.betrag = "2.400,00")), "kaution.betrag")).toEqual([]);
    const h = an(vollstaendig((x) => (x.kaution.betrag = "2.400,01")), "kaution.betrag");
    expect(h).toEqual([expect.objectContaining({ stufe: "fehler", text: expect.stringMatching(/2\.400,00\s€/) })]);
  });

  it("Kündigungsverzicht höchstens vier Jahre ab Vertragsschluss und nach dem Beginn", () => {
    const mit = (bis: string, datum = "2026-12-20") =>
      an(
        vollstaendig((x) => {
          x.mietzeit.verzicht = true;
          x.mietzeit.verzichtBis = bis;
          x.abschluss.datum = datum;
        }),
        "mietzeit.verzichtBis",
      );
    expect(mit("2030-12-20")).toEqual([]);
    expect(mit("2030-12-21")[0]).toMatchObject({ stufe: "fehler", text: expect.stringContaining("20.12.2030") });
    // ohne Datum des Vertragsschlusses gilt heute
    expect(mit("2030-12-20", "")[0].text).toContain("19.12.2030");
    expect(mit("2027-01-15")[0].text).toMatch(/nach dem Mietbeginn/);
    // Pflicht, wenn gewählt
    expect(mit("")[0].text).toBe("Bitte angeben.");
  });

  it("Staffelmiete: jede Stufe mindestens ein Jahr, erste frühestens ein Jahr nach Beginn", () => {
    const mit = (staffeln: [string, string][]) =>
      pruefe(
        vollstaendig((x) => {
          x.miete.erhoehung = "STAFFEL";
          x.miete.staffeln = staffeln.map(([ab, betrag]) => ({ ab, betrag }));
        }),
      );
    expect(fehlerJeFeld(mit([["2028-02-01", "820"], ["2029-02-01", "840"]]))).toEqual({});
    const f = fehlerJeFeld(mit([["2028-01-31", "820"], ["2029-01-30", "840"]]));
    expect(f["miete.staffeln.0.ab"]).toMatch(/erste Staffel/);
    expect(f["miete.staffeln.1.ab"]).toMatch(/mindestens ein Jahr/);
    const w = mit([["2028-02-01", "790"]]).find((h) => h.feld === "miete.staffeln.0.betrag");
    expect(w?.stufe).toBe("warnung");
    expect(fehlerJeFeld(mit([]))["miete.staffeln"]).toMatch(/mindestens eine Staffel/);
  });

  it("Zeitmietvertrag ohne Grund, ohne Beschreibung, Ende vor Beginn", () => {
    const f = fehlerJeFeld(
      pruefe(
        vollstaendig((x) => {
          x.mietzeit.art = "ZEITMIETVERTRAG";
          x.mietzeit.ende = "2027-01-01";
        }),
        false,
      ),
    );
    expect(f["mietzeit.grund"]).toMatch(/§ 575/);
    expect(f["mietzeit.grundText"]).toMatch(/konkret/);
    expect(f["mietzeit.ende"]).toMatch(/nach dem Beginn/);
  });

  it("Schönheitsreparaturen beim Mieter nur bei renovierter Übergabe", () => {
    expect(an(vollstaendig((x) => (x.schoenheitsreparaturen = "MIETER")), "schoenheitsreparaturen")[0].stufe).toBe("fehler");
    expect(
      an(
        vollstaendig((x) => {
          x.schoenheitsreparaturen = "MIETER";
          x.zustand.art = "RENOVIERT";
        }),
        "schoenheitsreparaturen",
      ),
    ).toEqual([]);
  });

  it("Kleinreparaturen: Warnung über den Richtwerten, Fehler ohne Beträge", () => {
    const mit = (einzel: string, jahr: string) =>
      pruefe(
        vollstaendig((x) => {
          x.kleinreparaturen = { aktiv: true, einzel, jahr };
        }),
      );
    expect(mit("100", "570").filter((h) => h.feld.startsWith("kleinreparaturen"))).toEqual([]);
    expect(mit("150", "570").find((h) => h.feld === "kleinreparaturen.einzel")?.stufe).toBe("warnung");
    expect(mit("100", "800").find((h) => h.feld === "kleinreparaturen.jahr")?.stufe).toBe("warnung");
    expect(fehlerJeFeld(mit("", "570"))["kleinreparaturen.einzel"]).toBe("Bitte angeben.");
  });

  it("warnt bei Pauschale mit Heizkosten und bei Miteigentumsanteilen ohne Eigentumswohnung", () => {
    const h = pruefe(
      vollstaendig((x) => {
        x.betriebskosten.art = "PAUSCHALE";
        x.betriebskosten.schluessel = "MITEIGENTUM";
      }),
    );
    expect(h.find((x) => x.feld === "betriebskosten.heizung")?.stufe).toBe("warnung");
    expect(h.find((x) => x.feld === "betriebskosten.schluessel")?.stufe).toBe("warnung");
  });

  it("IBAN nur ohne Lastschrift Pflicht; getrennte Heizkosten brauchen einen Betrag", () => {
    const ohne = vollstaendig((x) => {
      x.zahlung.iban = "";
      x.zahlung.inhaber = "";
      x.betriebskosten.heizung = "GETRENNT";
    });
    expect(Object.keys(fehlerJeFeld(pruefe(ohne))).sort()).toEqual(["betriebskosten.heizBetrag", "zahlung.iban", "zahlung.inhaber"]);
    ohne.zahlung.lastschrift = true;
    expect(Object.keys(fehlerJeFeld(pruefe(ohne)))).toEqual(["betriebskosten.heizBetrag"]);
  });

  it("plusJahre behandelt den 29. Februar", () => {
    expect(plusJahre(leseDatum("2028-02-29")!, 1).toISOString().slice(0, 10)).toBe("2029-02-28");
  });
});

describe("IBAN", () => {
  it("prüft Prüfziffer und Länge und formatiert ohne Leerzeichen", () => {
    expect(leseIban("de89 3704 0044 0532 0130 00")).toEqual({ ok: true, iban: "DE89370400440532013000" });
    expect(leseIban("GB82 WEST 1234 5698 7654 32")).toEqual({ ok: true, iban: "GB82WEST12345698765432" });
    expect(leseIban("DE89 3704 0044 0532 0130 01").ok).toBe(false);
    expect(leseIban("DE89 3704 0044 0532 0130").ok).toBe(false);
    expect(leseIban("1234").ok).toBe(false);
  });
});

describe("Vorbelegung Haus (Vorlage 1.1)", () => {
  it("Mietsache „Haus“ mit Grundstücksfläche, ohne Wohnungstür; Regelungen zu Garten, Wegen und Wartung offen", () => {
    const a = vorbelegung({ ...MODELL, wohnung: { ...MODELL.wohnung, art: "HAUS", grundstuecksflaecheQm: "420.5" } });
    expect(a.mietsache.art).toBe("HAUS");
    expect(a.mietsache.schluessel.map((s) => s.art)).toEqual(["Haustür", "Briefkasten"]);
    expect(a.haus).toEqual({
      grundstueck: "GANZ",
      grundstueckFlaeche: "420,5",
      grundstueckText: "",
      garten: "OFFEN",
      gartenText: "",
      wege: "OFFEN",
      wartung: "OFFEN",
    });
  });

  it("ältere Entwürfe ohne Angaben zum Haus lesen sich mit Vorgaben", () => {
    const alt = JSON.parse(JSON.stringify(vorbelegung(MODELL)));
    delete alt.haus;
    expect("haus" in alt).toBe(false);
    expect(leseAngaben(alt).haus).toMatchObject({ grundstueck: "GANZ", garten: "OFFEN", wege: "OFFEN", wartung: "OFFEN" });
  });
});
