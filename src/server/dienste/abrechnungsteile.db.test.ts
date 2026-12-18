// Datenbank-Tests Paket „Abrechnungsteile“: Rolle der Dokumente, CO2-Felder, Posten-Abgleich mit Herkunft,
// Übernehmen je Dokument, Rechte und Sicht der Mieter.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { kiVorschlaegeFuerAbrechnung, uebernimmKiVorschlag } from "./abrechnung-ki";
import { aendereAbrechnung, holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { aendereDokument, holeDokument, legeDokumentAn } from "./dokumente";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { holeMeineAbrechnung } from "./mieterportal";
import { hatTestDatenbank } from "./test-hilfe";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

const datei = (name: string) => ({ name: `${name}.txt`, inhalt: new TextEncoder().encode(name) });

const KI_HAUSGELD = {
  art: "HAUSGELD",
  dokumentArt: "HAUSGELDABRECHNUNG",
  titel: "Hausgeld 2024",
  jahr: 2024,
  zeitraumVon: "2024-01-01",
  zeitraumBis: "2024-12-31",
  absender: "HV",
  gesamtbetrag: 3000,
  umlagefaehig: 2000,
  nichtUmlagefaehig: 1000,
  vorauszahlungen: 2800,
  ergebnis: 200,
  messdienst: null,
  co2KostenGesamt: null,
  co2AnteilVermieterProzent: null,
  co2AnteilVermieterBetrag: null,
  posten: [
    { bezeichnung: "Grundsteuer", betrag: 2000, umlagefaehig: true, schluessel: null },
    { bezeichnung: "Verwaltung", betrag: 1000, umlagefaehig: false, schluessel: null },
  ],
  hinweise: null,
  zusammenfassung: "Hausgeld.",
};

const KI_HEIZKOSTEN = {
  ...KI_HAUSGELD,
  art: "NEBENKOSTEN",
  dokumentArt: "HEIZKOSTENABRECHNUNG",
  titel: "Heizkosten 2024",
  zeitraumVon: "2023-10-01",
  zeitraumBis: "2024-09-30",
  gesamtbetrag: 900,
  umlagefaehig: 900,
  nichtUmlagefaehig: 0,
  vorauszahlungen: null,
  ergebnis: null,
  messdienst: "Metrona",
  co2KostenGesamt: 120,
  co2AnteilVermieterProzent: 40,
  co2AnteilVermieterBetrag: null,
  posten: [
    { bezeichnung: "Heizung", betrag: 700, umlagefaehig: true, schluessel: "Verbrauch" },
    { bezeichnung: "Warmwasser", betrag: 200, umlagefaehig: true, schluessel: "Verbrauch" },
  ],
};

async function setzeKi(dokumentId: string, ergebnis: object) {
  await db.dokument.update({ where: { id: dokumentId }, data: { kiStatus: "FERTIG", kiErgebnis: ergebnis } });
}

describe.skipIf(!hatTestDatenbank)("Abrechnungsteile (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-teile-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Nebenkostenabrechnung (Vorauszahlungen 150 €/Monat → 1.800 €) mit zwei Dokumenten. */
  async function bestand() {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const nk = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id });
    const hg = await legeDokumentAn(ed, { kategorie: "ABRECHNUNG", abrechnungId: nk.id, titel: "HG", abrechnungsRolle: "HAUSGELDABRECHNUNG" }, datei("hg"));
    const hk = await legeDokumentAn(ed, { kategorie: "ABRECHNUNG", abrechnungId: nk.id, titel: "HK", abrechnungsRolle: "HEIZKOSTENABRECHNUNG" }, datei("hk"));
    await setzeKi(hg.id, KI_HAUSGELD);
    await setzeKi(hk.id, KI_HEIZKOSTEN);
    return { b, nk, hg, hk };
  }

  it("Rolle nur an Dokumenten einer Abrechnung; Umhängen entfernt sie und die Herkunft der Posten", async () => {
    const ed = n.editor.sitzung;
    const { b, nk, hk } = await bestand();
    expect(hk.abrechnungsRolle).toBe("HEIZKOSTENABRECHNUNG");

    const amMv = await fehlerVon(
      legeDokumentAn(ed, { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id, abrechnungsRolle: "BELEG" }, datei("x")),
    );
    expect(amMv).toBeInstanceOf(EingabeFehler);
    expect((amMv as EingabeFehler).feldFehler.abrechnungsRolle).toMatch(/nur für Dokumente an einer Abrechnung/);

    const frei = await legeDokumentAn(ed, { kategorie: "SONSTIGES", wohnungId: b.wohnungA.id }, datei("w"));
    const anWohnung = await fehlerVon(aendereDokument(ed, frei.id, 1, { titel: "w", kategorie: "SONSTIGES", abrechnungsRolle: "BELEG" }));
    expect(anWohnung).toBeInstanceOf(EingabeFehler);
    // Auch die Datenbank lässt keine Rolle ohne Abrechnung zu.
    await expect(db.dokument.update({ where: { id: frei.id }, data: { abrechnungsRolle: "BELEG" } })).rejects.toThrow();

    await uebernimmKiVorschlag(ed, nk.id, 1, { dokumentId: hk.id });
    expect(await db.abrechnungsposten.count({ where: { dokumentId: hk.id } })).toBe(2);
    // Umhängen an die Wohnung (Formular schickt die Rolle noch mit): Rolle weg, Posten verlieren die Herkunft.
    const umgehaengt = await aendereDokument(ed, hk.id, hk.version, {
      titel: "HK",
      kategorie: "ABRECHNUNG",
      ort: `wohnung:${b.wohnungA.id}`,
      abrechnungsRolle: "HEIZKOSTENABRECHNUNG",
    });
    expect(umgehaengt.abrechnungsRolle).toBeNull();
    expect(await db.abrechnungsposten.count({ where: { dokumentId: hk.id } })).toBe(0);
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: nk.id } })).toBe(2);

    // Rolle setzen ab EDITOR; VIEWER nicht.
    const hgNeu = await legeDokumentAn(ed, { kategorie: "ABRECHNUNG", abrechnungId: nk.id }, datei("neu"));
    await expect(
      aendereDokument(n.viewer.sitzung, hgNeu.id, 1, { titel: "neu", kategorie: "ABRECHNUNG", abrechnungsRolle: "BELEG" }),
    ).rejects.toBeInstanceOf(VerbotenFehler);
    const gesetzt = await aendereDokument(ed, hgNeu.id, 1, { titel: "neu", kategorie: "ABRECHNUNG", abrechnungsRolle: "BELEG" });
    expect(gesetzt.abrechnungsRolle).toBe("BELEG");
    const ohneAngabe = await aendereDokument(ed, hgNeu.id, 2, { titel: "neu 2", kategorie: "ABRECHNUNG" });
    expect(ohneAngabe.abrechnungsRolle).toBe("BELEG");
    const entfernt = await aendereDokument(ed, hgNeu.id, 3, { titel: "neu 2", kategorie: "ABRECHNUNG", abrechnungsRolle: "" });
    expect(entfernt.abrechnungsRolle).toBeNull();
  });

  it("CO2-Felder: Vorschlag aus Prozent, Abzug bei NEBENKOSTEN, Grenzen als Feldfehler, HAUSGELD nur Angabe", async () => {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const posten = [{ bezeichnung: "Heizung", betrag: "1.000", umlagefaehig: "ja" }];
    const nk = await legeAbrechnungAn(ed, b.wohnungA.id, {
      art: "NEBENKOSTEN",
      jahr: 2024,
      mietverhaeltnisId: b.mvA.id,
      posten,
      messdienst: "Ista",
      co2Kosten: "120,00",
      co2AnteilProzent: "40",
    });
    expect(nk).toMatchObject({ co2KostenCent: 12000, co2AnteilVermieterCent: 4800, vorauszahlungenCent: 180000, messdienst: "Ista" });
    expect(nk.co2AnteilVermieterProzent?.toString()).toBe("40");
    expect(nk.ergebnisCent).toBe(100000 - 4800 - 180000);

    const basis = { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id, posten };
    const ueberKosten = await fehlerVon(aendereAbrechnung(ed, nk.id, 1, { ...basis, co2Kosten: "100", co2Anteil: "100,01" }));
    expect((ueberKosten as EingabeFehler).feldFehler.co2Anteil).toMatch(/CO2-Kosten/);
    const ueberUmlage = await fehlerVon(aendereAbrechnung(ed, nk.id, 1, { ...basis, co2Anteil: "1.000,01" }));
    expect((ueberUmlage as EingabeFehler).feldFehler.co2Anteil).toMatch(/umlagefähigen/);
    const prozent = await fehlerVon(aendereAbrechnung(ed, nk.id, 1, { ...basis, co2AnteilProzent: "100,5" }));
    expect((prozent as EingabeFehler).feldFehler.co2AnteilProzent).toBeTruthy();
    // Eingegebener Betrag hat Vorrang.
    const eingegeben = await aendereAbrechnung(ed, nk.id, 1, { ...basis, co2Kosten: "120", co2AnteilProzent: "40", co2Anteil: "50" });
    expect(eingegeben).toMatchObject({ co2AnteilVermieterCent: 5000, ergebnisCent: 100000 - 5000 - 180000 });
    // Ohne CO2 wie bisher.
    const ohne = await aendereAbrechnung(ed, nk.id, 2, basis);
    expect(ohne).toMatchObject({ co2AnteilVermieterCent: null, ergebnisCent: 100000 - 180000 });

    const hg = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "HAUSGELD", jahr: 2024, posten, vorauszahlungen: "900", co2Kosten: "120", co2Anteil: "48" });
    expect(hg).toMatchObject({ co2AnteilVermieterCent: 4800, ergebnisCent: 10000 });
  });

  it("Posten behalten beim Ändern Id und Herkunft; fremde Herkunft und fremde Posten werden abgelehnt", async () => {
    const ed = n.editor.sitzung;
    const { b, nk, hg } = await bestand();
    await uebernimmKiVorschlag(ed, nk.id, 1, { dokumentId: hg.id });
    const vorher = (await holeAbrechnung(ed, nk.id)).posten;
    expect(vorher.map((p) => p.dokumentId)).toEqual([hg.id, hg.id]);

    const andere = await legeAbrechnungAn(ed, b.wohnungB.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvB.id, posten: [{ bezeichnung: "Fremd", betrag: "1" }] });
    const fremdDok = await legeDokumentAn(ed, { kategorie: "ABRECHNUNG", abrechnungId: andere.id }, datei("fremd"));
    const fremderPosten = (await holeAbrechnung(ed, andere.id)).posten[0];

    const basis = { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id };
    const formular = (extra: Record<string, unknown>[] = []) => [
      { id: vorher[0].id, bezeichnung: "Grundsteuer neu", betrag: "2.000", umlagefaehig: "ja" },
      ...extra,
    ];
    const mitFremderHerkunft = await fehlerVon(
      aendereAbrechnung(ed, nk.id, 2, { ...basis, posten: formular([{ bezeichnung: "X", betrag: "1", dokumentId: fremdDok.id }]) }),
    );
    expect(mitFremderHerkunft).toBeInstanceOf(EingabeFehler);
    expect(Object.values((mitFremderHerkunft as EingabeFehler).feldFehler)[0]).toMatch(/Dokument dieser Abrechnung/);
    const mitFremdemPosten = await fehlerVon(
      aendereAbrechnung(ed, nk.id, 2, { ...basis, posten: formular([{ id: fremderPosten.id, bezeichnung: "X", betrag: "1" }]) }),
    );
    expect(mitFremdemPosten).toBeInstanceOf(RegelFehler);
    expect((await holeAbrechnung(ed, andere.id)).posten[0]).toMatchObject({ id: fremderPosten.id, bezeichnung: "Fremd" });

    // Ändern: erster Posten bleibt (Id, Herkunft), zweiter entfällt, ein neuer kommt ohne Herkunft dazu.
    await aendereAbrechnung(ed, nk.id, 2, { ...basis, posten: formular([{ bezeichnung: "Von Hand", betrag: "10" }]) });
    const nachher = (await holeAbrechnung(ed, nk.id)).posten;
    expect(nachher).toHaveLength(2);
    expect(nachher[0]).toMatchObject({ id: vorher[0].id, bezeichnung: "Grundsteuer neu", dokumentId: hg.id, version: 2 });
    expect(nachher[1]).toMatchObject({ bezeichnung: "Von Hand", dokumentId: null });
    expect(await db.abrechnungsposten.count({ where: { id: vorher[1].id } })).toBe(0);
  });

  it("Übernehmen je Dokument: Posten beider Dokumente nebeneinander, CO2 gefüllt, zweites Übernehmen ersetzt nur eigene", async () => {
    const ed = n.editor.sitzung;
    const { nk, hg, hk } = await bestand();

    const vorschlaege = await kiVorschlaegeFuerAbrechnung(n.viewer.sitzung, nk.id);
    expect(vorschlaege.map((v) => v.dokumentId)).toEqual([hg.id, hk.id]);
    expect(vorschlaege[1].plan.aenderungen.map((a) => a.feld)).toEqual(
      expect.arrayContaining(["messdienst", "co2KostenCent", "co2AnteilVermieterProzent", "co2AnteilVermieterCent"]),
    );
    expect(vorschlaege[1].plan.aenderungen.map((a) => a.feld)).not.toContain("zeitraumVon");

    await uebernimmKiVorschlag(ed, nk.id, 1, { dokumentId: hg.id });
    await uebernimmKiVorschlag(ed, nk.id, 2, { dokumentId: hk.id });
    let a = await holeAbrechnung(ed, nk.id);
    expect(a.posten.map((p) => [p.bezeichnung, p.dokument?.titel])).toEqual([
      ["Grundsteuer", "HG"],
      ["Verwaltung", "HG"],
      ["Heizung", "HK"],
      ["Warmwasser", "HK"],
    ]);
    expect(a).toMatchObject({
      messdienst: "Metrona",
      co2KostenCent: 12000,
      co2AnteilVermieterCent: 4800,
      gesamtCent: 390000,
      umlagefaehigCent: 290000,
      vorauszahlungenCent: 180000,
      ergebnisCent: 290000 - 4800 - 180000,
    });
    // Zeitraum stammt aus der Hausgeldabrechnung, nicht aus der Heizkostenabrechnung.
    expect(a.zeitraumVon.toISOString().slice(0, 10)).toBe("2024-01-01");

    const hgIds = a.posten.filter((p) => p.dokumentId === hg.id).map((p) => p.id);
    const rueckfrage = await fehlerVon(uebernimmKiVorschlag(ed, nk.id, 3, { dokumentId: hk.id }));
    expect(rueckfrage).toBeInstanceOf(RegelFehler);
    expect((rueckfrage as RegelFehler).message).toMatch(/schon 2 Posten/);
    await setzeKi(hk.id, { ...KI_HEIZKOSTEN, posten: [{ bezeichnung: "Heizung gesamt", betrag: 950, umlagefaehig: true, schluessel: null }] });
    await uebernimmKiVorschlag(ed, nk.id, 3, { dokumentId: hk.id, postenErsetzen: "on" });
    a = await holeAbrechnung(ed, nk.id);
    expect(a.posten.map((p) => p.bezeichnung)).toEqual(["Grundsteuer", "Verwaltung", "Heizung gesamt"]);
    expect(a.posten.filter((p) => p.dokumentId === hg.id).map((p) => p.id)).toEqual(hgIds);
    expect(a.ergebnisCent).toBe(295000 - 4800 - 180000);

    // VIEWER übernimmt nicht; Dokument einer anderen Abrechnung wird abgelehnt.
    await expect(uebernimmKiVorschlag(n.viewer.sitzung, nk.id, 4, { dokumentId: hg.id })).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("erkannte Rolle wird nur vorgeschlagen und erst auf Wunsch gesetzt", async () => {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const nk = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id });
    const dok = await legeDokumentAn(ed, { kategorie: "ABRECHNUNG", abrechnungId: nk.id }, datei("ohne"));
    await setzeKi(dok.id, KI_HEIZKOSTEN);
    const [v] = await kiVorschlaegeFuerAbrechnung(ed, nk.id);
    expect(v).toMatchObject({ rolle: null, erkannteRolle: "HEIZKOSTENABRECHNUNG" });
    expect(v.plan.art).toBe("HEIZKOSTEN");
    expect((await holeDokument(ed, dok.id)).abrechnungsRolle).toBeNull();
    await uebernimmKiVorschlag(ed, nk.id, 1, { dokumentId: dok.id });
    expect((await holeDokument(ed, dok.id)).abrechnungsRolle).toBeNull();
    await uebernimmKiVorschlag(ed, nk.id, 2, { dokumentId: dok.id, postenErsetzen: "ja", rolleSetzen: "ja" });
    expect((await holeDokument(ed, dok.id)).abrechnungsRolle).toBe("HEIZKOSTENABRECHNUNG");
  });

  it("Mieter: Rolle setzen und Übernehmen abgelehnt; Sicht zeigt CO2-Zeile, aber keine internen Felder", async () => {
    const ed = n.editor.sitzung;
    const { b, nk, hg, hk } = await bestand();
    await uebernimmKiVorschlag(ed, nk.id, 1, { dokumentId: hg.id });
    await uebernimmKiVorschlag(ed, nk.id, 2, { dokumentId: hk.id });
    await aendereDokument(ed, hg.id, hg.version, { titel: "HG", kategorie: "ABRECHNUNG", fuerMieter: "ja" });
    await setzeAbrechnungsStatus(ed, nk.id, 3, { status: "VERSENDET" });
    const { akteur: m } = await zugangFuer(n.admin.sitzung, b.mieterA.id);

    await expect(aendereDokument(m, hg.id, 2, { titel: "x", kategorie: "ABRECHNUNG", abrechnungsRolle: "BELEG" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(uebernimmKiVorschlag(m, nk.id, 4, { dokumentId: hk.id, postenErsetzen: "ja" })).rejects.toBeInstanceOf(VerbotenFehler);

    const sicht = await holeMeineAbrechnung(m, b.mvA.id, nk.id);
    expect(sicht).toMatchObject({ co2KostenCent: 12000, co2AnteilVermieterCent: 4800, ergebnisCent: 290000 - 4800 - 180000 });
    const json = JSON.stringify(sicht);
    expect(json).not.toContain("dokumentId");
    expect(json).not.toContain("Metrona");
    expect(json).not.toContain('"HK"');
    expect(json).not.toContain("notiz");
    expect(json).not.toContain("kiErgebnis");
    expect(sicht.dokumente.map((d) => d.titel)).toEqual(["HG"]);
  });
});
