// Datenbank-Tests der Abrechnungen: Regeln, Summen-Vorschlag, Status, Rechte, KI-Vorschlag übernehmen.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { kiVorschlaegeFuerAbrechnung, uebernimmKiVorschlag } from "./abrechnung-ki";
import {
  aendereAbrechnung,
  holeAbrechnung,
  legeAbrechnungAn,
  listeAbrechnungen,
  listeOffeneAbrechnungen,
  loescheAbrechnung,
  setzeAbrechnungsStatus,
} from "./abrechnungen";
import { legeDokumentAn } from "./dokumente";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { testPdf } from "./test-pdf";
import { admin, adminKey, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

async function bestand() {
  const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const andere = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 2" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, {
    beginn: "2025-04-01",
    kaltmiete: "800",
    nebenkostenVorauszahlung: "150",
    mieter: mieterEingabe,
  });
  const mvAndere = await legeMietverhaeltnisAn(editor, andere.id, { beginn: "2020-01-01", kaltmiete: "700", mieter: mieterEingabe });
  return { objekt, wohnung, andere, mv, mvAndere };
}

const dreiPosten = [
  { bezeichnung: "Grundsteuer", betrag: "300,00", umlagefaehig: "on", schluessel: "MEA" },
  { bezeichnung: "Verwaltung", betrag: "420,50", schluessel: "Einheiten" },
  { bezeichnung: "Wasser", betrag: "1.279,50", umlagefaehig: "on" },
];

describe.skipIf(!hatTestDatenbank)("Abrechnungen (Datenbank)", () => {
  mitLeererDatenbank();

  it("Hausgeld mit drei Posten: Summen und Ergebnis werden vorgeschlagen", async () => {
    const { wohnung } = await bestand();
    const a = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025", vorauszahlungen: "1.800", posten: dreiPosten });
    expect(a).toMatchObject({
      status: "ENTWURF",
      gesamtCent: 200000,
      umlagefaehigCent: 157950,
      nichtUmlagefaehigCent: 42050,
      vorauszahlungenCent: 180000,
      ergebnisCent: 20000,
    });
    expect(a.zeitraumVon.toISOString().slice(0, 10)).toBe("2025-01-01");
    expect(a.zeitraumBis.toISOString().slice(0, 10)).toBe("2025-12-31");
    const voll = await holeAbrechnung(viewer, a.id);
    expect(voll.posten.map((p) => [p.bezeichnung, p.reihenfolge, p.umlagefaehig])).toEqual([
      ["Grundsteuer", 0, true],
      ["Verwaltung", 1, false],
      ["Wasser", 2, true],
    ]);
    expect(await db.auditLog.count({ where: { objektArt: "Abrechnung", aktion: "anlegen" } })).toBe(1);
  });

  it("eingegebene Summen überschreiben den Vorschlag", async () => {
    const { wohnung } = await bestand();
    const a = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025", gesamt: "1.000", ergebnis: "-50", posten: dreiPosten });
    expect(a).toMatchObject({ gesamtCent: 100000, umlagefaehigCent: 157950, ergebnisCent: -5000 });
  });

  it("eine HAUSGELD-Abrechnung je Wohnung und Jahr, eine NEBENKOSTEN je Mietverhältnis und Jahr", async () => {
    const { wohnung, andere, mv } = await bestand();
    await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025" });
    const e = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025" }).catch((x) => x);
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(e.feldFehler.jahr).toMatch(/schon eine Hausgeld/);
    await legeAbrechnungAn(editor, andere.id, { art: "HAUSGELD", jahr: "2025" });
    await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2024" });
    await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mv.id });
    await expect(legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mv.id })).rejects.toBeInstanceOf(
      EingabeFehler,
    );
    expect(await listeAbrechnungen(viewer, { art: "HAUSGELD" })).toHaveLength(3);
  });

  it("NEBENKOSTEN braucht ein Mietverhältnis derselben Wohnung; Vorauszahlungen aus dem Mietverhältnis", async () => {
    const { wohnung, mv, mvAndere } = await bestand();
    const e1 = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2025" }).catch((x) => x);
    expect(e1.feldFehler.mietverhaeltnisId).toMatch(/braucht ein Mietverhältnis/);
    const e2 = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mvAndere.id }).catch((x) => x);
    expect(e2.feldFehler.mietverhaeltnisId).toMatch(/nicht zu dieser Wohnung/);
    const e3 = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025", mietverhaeltnisId: mv.id }).catch((x) => x);
    expect(e3).toBeInstanceOf(EingabeFehler);
    const nk = await legeAbrechnungAn(editor, wohnung.id, {
      art: "NEBENKOSTEN",
      jahr: "2025",
      mietverhaeltnisId: mv.id,
      posten: [{ bezeichnung: "Wasser", betrag: "1.500", umlagefaehig: "on" }],
    });
    // April bis Dezember: 9 × 150 € = 1.350 €; Nachzahlung 150 €
    expect(nk).toMatchObject({ vorauszahlungenCent: 135000, umlagefaehigCent: 150000, ergebnisCent: 15000 });
  });

  it("NEBENKOSTEN nur für einen Zeitraum, in dem das Mietverhältnis lief (Jahr bzw. Zeitraum am Feld)", async () => {
    const { wohnung, mv } = await bestand();
    const vorher = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2024", mietverhaeltnisId: mv.id }).catch((x) => x);
    expect(vorher).toBeInstanceOf(EingabeFehler);
    expect(vorher.feldFehler.jahr).toMatch(/an keinem Tag \(Laufzeit ab 01\.04\.2025\)/);
    const zeitraum = await legeAbrechnungAn(editor, wohnung.id, {
      art: "NEBENKOSTEN",
      jahr: "2025",
      mietverhaeltnisId: mv.id,
      zeitraumVon: "2025-01-01",
      zeitraumBis: "2025-03-31",
    }).catch((x) => x);
    expect(zeitraum.feldFehler.zeitraumVon).toMatch(/an keinem Tag/);
    // ein Tag Überschneidung genügt
    const einTag = await legeAbrechnungAn(editor, wohnung.id, {
      art: "NEBENKOSTEN",
      jahr: "2025",
      mietverhaeltnisId: mv.id,
      zeitraumVon: "2025-01-01",
      zeitraumBis: "2025-04-01",
    });
    // Paket „mietkonto“: Vorauszahlungen taggenau aus den Stufen – 1 von 30 Tagen im April (vorher der ganze Monat).
    expect(einTag.vorauszahlungenCent).toBe(500);
    expect(await db.abrechnung.count({ where: { mietverhaeltnisId: mv.id } })).toBe(1);
  });

  it("Grundlage nur HAUSGELD derselben Wohnung", async () => {
    const { wohnung, andere, mv } = await bestand();
    const hg = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025" });
    const hgAndere = await legeAbrechnungAn(editor, andere.id, { art: "HAUSGELD", jahr: "2025" });
    const e = await legeAbrechnungAn(editor, wohnung.id, {
      art: "NEBENKOSTEN",
      jahr: "2025",
      mietverhaeltnisId: mv.id,
      grundlageId: hgAndere.id,
    }).catch((x) => x);
    expect(e.feldFehler.grundlageId).toMatch(/derselben Wohnung/);
    const nk = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mv.id, grundlageId: hg.id });
    expect(nk.grundlageId).toBe(hg.id);
    const e2 = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2024", mietverhaeltnisId: mv.id, grundlageId: nk.id }).catch(
      (x) => x,
    );
    expect(e2).toBeInstanceOf(EingabeFehler);
    await expect(aendereAbrechnung(editor, hg.id, 1, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mv.id })).rejects.toBeInstanceOf(
      RegelFehler,
    );
  });

  it("Ändern ersetzt Posten, prüft Version; Status als eigene Aktion", async () => {
    const { wohnung } = await bestand();
    const a = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025", posten: dreiPosten });
    const neu = await aendereAbrechnung(editor, a.id, 1, { art: "HAUSGELD", jahr: "2025", posten: [{ bezeichnung: "Nur", betrag: "10" }] });
    expect(neu).toMatchObject({ version: 2, gesamtCent: 1000, status: "ENTWURF" });
    expect((await holeAbrechnung(viewer, a.id)).posten).toHaveLength(1);
    await expect(aendereAbrechnung(editor, a.id, 1, { art: "HAUSGELD", jahr: "2025" })).rejects.toBeInstanceOf(KonfliktFehler);
    const s = await setzeAbrechnungsStatus(editor, a.id, 2, { status: "ERHALTEN" });
    expect(s).toMatchObject({ status: "ERHALTEN", version: 3 });
    await expect(setzeAbrechnungsStatus(editor, a.id, 3, { status: "GIBTSNICHT" })).rejects.toBeInstanceOf(EingabeFehler);
    expect((await listeOffeneAbrechnungen(viewer)).gesamt).toBe(1);
    await setzeAbrechnungsStatus(editor, a.id, 3, { status: "ERLEDIGT" });
    expect((await listeOffeneAbrechnungen(viewer)).gesamt).toBe(0);
  });

  it("Rechte: VIEWER schreibt nicht, Löschen nur ADMIN über Sitzung und nur ohne Dokumente", async () => {
    const { wohnung } = await bestand();
    await expect(legeAbrechnungAn(viewer, wohnung.id, { art: "HAUSGELD", jahr: "2025" })).rejects.toBeInstanceOf(VerbotenFehler);
    const a = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025" });
    await expect(setzeAbrechnungsStatus(viewer, a.id, 1, { status: "ERHALTEN" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheAbrechnung(editor, a.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheAbrechnung(adminKey, a.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheAbrechnung(admin, a.id);
    expect(await db.abrechnung.count()).toBe(0);
  });

  describe("mit Dateiablage", () => {
    let ablage: string;
    beforeAll(async () => {
      ablage = await mkdtemp(join(tmpdir(), "immo-ablage-"));
      process.env.DATA_DIR = ablage;
    });
    afterAll(async () => {
      await rm(ablage, { recursive: true, force: true });
    });

    it("Löschsperre bei Dokumenten; KI-Vorschlag übernehmen nur nach Bestätigung", async () => {
      const { wohnung } = await bestand();
      const a = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025", posten: dreiPosten });
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", abrechnungId: a.id }, { name: "hg.pdf", inhalt: testPdf("HG") });
      await expect(loescheAbrechnung(admin, a.id)).rejects.toBeInstanceOf(RegelFehler);

      await expect(uebernimmKiVorschlag(editor, a.id, 1, { dokumentId: dok.id })).rejects.toThrow(/kein KI-Ergebnis/);
      await db.dokument.update({
        where: { id: dok.id },
        data: {
          kiStatus: "FERTIG",
          kiErgebnis: {
            art: "HAUSGELD",
            titel: null,
            jahr: 2025,
            zeitraumVon: "2025-01-01",
            zeitraumBis: "2025-12-31",
            absender: null,
            gesamtbetrag: 2500,
            umlagefaehig: 1500,
            nichtUmlagefaehig: 1000,
            vorauszahlungen: 2400,
            ergebnis: 100,
            posten: [
              { bezeichnung: "Heizung", betrag: 1500, umlagefaehig: true, schluessel: "Verbrauch" },
              { bezeichnung: "Instandhaltung", betrag: 1000, umlagefaehig: false, schluessel: null },
            ],
            hinweise: null,
            zusammenfassung: "Nachzahlung 100 €.",
          },
        },
      });
      const vorschlaege = await kiVorschlaegeFuerAbrechnung(viewer, a.id);
      expect(vorschlaege[0].vorschlag).toMatchObject({ gesamtCent: 250000, posten: [{ betragCent: 150000 }, { betragCent: 100000 }] });

      await expect(uebernimmKiVorschlag(viewer, a.id, 1, { dokumentId: dok.id })).rejects.toBeInstanceOf(VerbotenFehler);
      // Von Hand angelegte Posten bleiben stehen; die Posten des Dokuments kommen dazu (ohne Rückfrage).
      const neu = await uebernimmKiVorschlag(editor, a.id, 1, { dokumentId: dok.id });
      expect(neu).toMatchObject({ version: 2, gesamtCent: 450000, vorauszahlungenCent: 240000, ergebnisCent: 210000 });
      expect((await holeAbrechnung(viewer, a.id)).posten.map((p) => p.bezeichnung)).toEqual([
        "Grundsteuer",
        "Verwaltung",
        "Wasser",
        "Heizung",
        "Instandhaltung",
      ]);
      // Zweites Übernehmen ersetzt die eigenen Posten erst nach Bestätigung.
      const ohne = await uebernimmKiVorschlag(editor, a.id, 2, { dokumentId: dok.id }).catch((x) => x);
      expect(ohne).toBeInstanceOf(RegelFehler);
      expect(ohne.message).toMatch(/2 Posten/);
      await uebernimmKiVorschlag(editor, a.id, 2, { dokumentId: dok.id, postenErsetzen: "on" });
      expect((await holeAbrechnung(viewer, a.id)).posten).toHaveLength(5);
    });
  });
});
