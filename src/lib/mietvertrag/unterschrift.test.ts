import { describe, expect, it } from "vitest";
import {
  exemplarTitel, zeigtVertragsLeerzustand,
  geltenderVertrag,
  massgeblicherVertrag,
  MELDUNG_DATUM_ZUKUNFT,
  pruefeUnterschriftDatum,
  unterschriftErinnerung,
  unterzeichnerText,
  vertragsZustand,
  vorDemErzeugen,
  type ErinnerungsMietverhaeltnis,
} from "./unterschrift";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const beide = { dokumentId: "d1", vermieterUnterschrieben: true, mieterUnterschrieben: true };

describe("vertragsZustand", () => {
  it("Entwurf bleibt Entwurf, auch mit Angabe", () => {
    expect(vertragsZustand("ENTWURF", beide).zustand).toBe("entwurf");
  });
  it("erzeugt ohne Exemplar", () => {
    expect(vertragsZustand("ERZEUGT", null)).toEqual({ zustand: "erzeugt", dokumentGeloescht: false });
  });
  it("beide Seiten mit Dokument → unterschrieben", () => {
    expect(vertragsZustand("ERZEUGT", beide).zustand).toBe("unterschrieben");
    expect(vertragsZustand(null, beide).zustand).toBe("unterschrieben");
  });
  it("nur eine Seite → teilweise", () => {
    expect(vertragsZustand("ERZEUGT", { ...beide, vermieterUnterschrieben: false }).zustand).toBe("teilweise");
    expect(vertragsZustand("ERZEUGT", { ...beide, mieterUnterschrieben: false }).zustand).toBe("teilweise");
  });
  it("Dokument gelöscht → zurück auf erzeugt, sichtbar markiert", () => {
    expect(vertragsZustand("ERZEUGT", { ...beide, dokumentId: null })).toEqual({ zustand: "erzeugt", dokumentGeloescht: true });
  });
});

describe("pruefeUnterschriftDatum", () => {
  it("heute und früher sind erlaubt", () => {
    expect(pruefeUnterschriftDatum(tag("2026-12-23"), tag("2026-12-23"))).toBeNull();
    expect(pruefeUnterschriftDatum(tag("2019-03-01"), tag("2026-12-23"))).toBeNull();
  });
  it("morgen ist nicht erlaubt", () => {
    expect(pruefeUnterschriftDatum(tag("2026-12-24"), tag("2026-12-23"))).toBe(MELDUNG_DATUM_ZUKUNFT);
  });
});

describe("vorDemErzeugen", () => {
  it("Tag des Erzeugens in Berlin zählt (kurz vor Mitternacht UTC ist schon der nächste Tag)", () => {
    const erzeugt = new Date("2026-12-01T23:30:00Z"); // 02.12. in Berlin
    expect(vorDemErzeugen(tag("2026-12-01"), erzeugt)).toBe(true);
    expect(vorDemErzeugen(tag("2026-12-02"), erzeugt)).toBe(false);
    expect(vorDemErzeugen(tag("2026-12-01"), null)).toBe(false);
  });
});

describe("unterzeichnerText", () => {
  const namen = { vermieter: ["Anna Eigen"], mieter: ["Max Muster", "Mia Muster"] };
  it("beide", () => {
    expect(unterzeichnerText({ vermieterUnterschrieben: true, mieterUnterschrieben: true }, namen)).toBe("Vermieter (Anna Eigen) und Mieter (Max Muster, Mia Muster)");
  });
  it("nur eine Seite, ohne Namen", () => {
    expect(unterzeichnerText({ vermieterUnterschrieben: false, mieterUnterschrieben: true })).toBe("nur Mieter");
    expect(unterzeichnerText({ vermieterUnterschrieben: true, mieterUnterschrieben: false }, namen)).toBe("nur Vermieter (Anna Eigen)");
  });
});

describe("unterschriftErinnerung", () => {
  const erzeugtAm = new Date("2026-12-01T10:00:00Z");
  const mv = (teil: Partial<ErinnerungsMietverhaeltnis> = {}): ErinnerungsMietverhaeltnis => ({
    ende: null,
    vertraege: [{ id: "v1", erzeugtAm, dokumentId: "pdf", abgeschaltet: false, exemplar: null }],
    externUnterschrieben: false,
    mietvertragsDokumente: [],
    ...teil,
  });

  it("erst ab dem 14. Tag nach dem Erzeugen", () => {
    expect(unterschriftErinnerung(mv(), tag("2026-12-14"))).toBeNull();
    expect(unterschriftErinnerung(mv(), tag("2026-12-15"))).toEqual({ art: "fehlt", vertragId: "v1", stichtag: tag("2026-12-15") });
  });
  it("teilweise unterschrieben erinnert weiter, vollständig nicht", () => {
    const teil = mv({ vertraege: [{ id: "v1", erzeugtAm, dokumentId: "pdf", abgeschaltet: false, exemplar: { ...beide, mieterUnterschrieben: false } }] });
    expect(unterschriftErinnerung(teil, tag("2026-12-20"))?.art).toBe("fehlt");
    const voll = mv({ vertraege: [{ id: "v1", erzeugtAm, dokumentId: "pdf", abgeschaltet: false, exemplar: beide }] });
    expect(unterschriftErinnerung(voll, tag("2026-12-20"))).toBeNull();
  });
  it("gelöschtes Exemplar erinnert wieder", () => {
    const weg = mv({ vertraege: [{ id: "v1", erzeugtAm, dokumentId: "pdf", abgeschaltet: false, exemplar: { ...beide, dokumentId: null } }] });
    expect(unterschriftErinnerung(weg, tag("2026-12-20"))?.art).toBe("fehlt");
  });
  it("abgeschaltet, beendet oder anderer Vertrag gilt → nichts", () => {
    expect(unterschriftErinnerung(mv({ vertraege: [{ id: "v1", erzeugtAm, dokumentId: "pdf", abgeschaltet: true, exemplar: null }] }), tag("2026-12-20"))).toBeNull();
    expect(unterschriftErinnerung(mv({ ende: tag("2026-12-19") }), tag("2026-12-20"))).toBeNull();
    expect(unterschriftErinnerung(mv({ externUnterschrieben: true }), tag("2026-12-20"))).toBeNull();
  });
  it("Teil-Mietzeit: endet das Mietverhältnis erst nach heute, erinnert es noch", () => {
    expect(unterschriftErinnerung(mv({ ende: tag("2026-12-31") }), tag("2026-12-20"))?.art).toBe("fehlt");
    expect(unterschriftErinnerung(mv({ ende: tag("2026-12-20") }), tag("2026-12-20"))?.art).toBe("fehlt");
  });
  it("ohne erzeugten Vertrag nichts", () => {
    expect(unterschriftErinnerung(mv({ vertraege: [] }), tag("2026-12-20"))).toBeNull();
  });
  it("Mietvertrags-Dokument nach dem Erzeugen → milder Hinweis mit dem neuesten als Vorschlag", () => {
    const docs = [
      { id: "alt", erstelltAm: new Date("2026-11-01T00:00:00Z") },
      { id: "scan1", erstelltAm: new Date("2026-12-05T00:00:00Z") },
      { id: "scan2", erstelltAm: new Date("2026-12-08T00:00:00Z") },
      { id: "pdf", erstelltAm: new Date("2026-12-09T00:00:00Z") },
    ];
    expect(unterschriftErinnerung(mv({ mietvertragsDokumente: docs }), tag("2026-12-20"))).toEqual({
      art: "verknuepfen",
      vertragId: "v1",
      stichtag: tag("2026-12-15"),
      dokumentId: "scan2",
    });
  });
  it("Dokument vor dem Erzeugen zählt nicht", () => {
    expect(unterschriftErinnerung(mv({ mietvertragsDokumente: [{ id: "alt", erstelltAm: new Date("2026-11-01T00:00:00Z") }] }), tag("2026-12-20"))?.art).toBe("fehlt");
  });
  it("maßgeblich ist der zuletzt erzeugte Vertrag", () => {
    const zwei = mv({
      vertraege: [
        { id: "alt", erzeugtAm: new Date("2026-10-01T10:00:00Z"), dokumentId: "p1", abgeschaltet: false, exemplar: null },
        { id: "neu", erzeugtAm: new Date("2026-12-10T10:00:00Z"), dokumentId: "p2", abgeschaltet: false, exemplar: beide },
      ],
    });
    expect(unterschriftErinnerung(zwei, tag("2026-12-30"))).toBeNull();
    expect(massgeblicherVertrag(zwei.vertraege)?.id).toBe("neu");
  });
});

describe("geltenderVertrag", () => {
  const e = (id: string, am: string, teil: object = {}) => ({
    id,
    art: "VERTRAG" as const,
    dokumentId: `d-${id}`,
    vermieterUnterschrieben: true,
    mieterUnterschrieben: true,
    unterschriebenAm: tag(am),
    erstelltAm: tag(am),
    ...teil,
  });
  it("spätestes vollständiges Exemplar", () => {
    expect(geltenderVertrag([e("a", "2019-03-01"), e("b", "2024-05-01")])?.id).toBe("b");
  });
  it("teilweise, gelöscht und Nachträge zählen nicht", () => {
    expect(geltenderVertrag([e("a", "2019-03-01"), e("b", "2024-05-01", { mieterUnterschrieben: false })])?.id).toBe("a");
    expect(geltenderVertrag([e("a", "2019-03-01", { dokumentId: null })])).toBeNull();
    expect(geltenderVertrag([e("n", "2025-01-01", { art: "NACHTRAG" })])).toBeNull();
  });
});

describe("exemplarTitel", () => {
  it("Vertrag und Nachtrag", () => {
    expect(exemplarTitel("VERTRAG", null)).toBe("Mietvertrag (unterschrieben)");
    expect(exemplarTitel("NACHTRAG", "Mieterhöhung 2027")).toBe("Nachtrag: Mieterhöhung 2027");
  });
});

describe("zeigtVertragsLeerzustand (Paket „ansicht“)", () => {
  const ohne = { eintraege: 0, extern: false, geltend: false };
  it("nur ohne jeden Vertrag", () => {
    expect(zeigtVertragsLeerzustand(ohne)).toBe(true);
    expect(zeigtVertragsLeerzustand({ ...ohne, eintraege: 1 })).toBe(false);
  });
  it("entfällt mit einem extern erstellten Vertrag, auch wenn er erst teilweise unterschrieben ist und noch nicht gilt", () => {
    expect(zeigtVertragsLeerzustand({ ...ohne, extern: true })).toBe(false);
    expect(zeigtVertragsLeerzustand({ ...ohne, extern: true, geltend: true })).toBe(false);
    expect(zeigtVertragsLeerzustand({ ...ohne, geltend: true })).toBe(false);
  });
});
