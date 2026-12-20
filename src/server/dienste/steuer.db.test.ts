// Datenbank-Tests des Pakets „steuer“: § 35a an Buchungen (Kennzeichen, Lohnanteil, Prüfungen, CHECK) und
// Buchungen am Wohnobjekt mit genau einer Einheit im Steuer-Report (anteilig, § 35a-Teil).

import { describe, expect, it } from "vitest";
import { EingabeFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { aendereBuchung, legeBuchungAn, MELDUNG_35A_OBJEKT } from "./buchungen";
import { legeGrundsteuerAn } from "./grundsteuer";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { legeSelbstnutzungAn } from "./selbstnutzungen";
import { ladeSteuerReport } from "./steuer-report";
import { editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeHausAn, legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const anschrift = { strasse: "Sonnenweg 8", plz: "12345", ort: "Musterstadt" };
const pv = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "12000", datum: "2025-09-15", beschreibung: "PV-Anlage Montage" };

describe.skipIf(!hatTestDatenbank)("Paket „steuer“ (Datenbank)", () => {
  mitLeererDatenbank();

  it("§ 35a an Buchungen: Kennzeichen und Lohnanteil speichern, ändern, entfernen; unabhängig von „steuerrelevant“", async () => {
    const { wohnung } = await legeHausAn(editor, { name: "Haus Sonnenweg", ...anschrift, selbstGenutztAb: "2020-01-01" });
    const b = await legeBuchungAn(editor, {
      ...pv,
      wohnungId: wohnung.id,
      steuerrelevant: "nein",
      steuerermaessigung: "HANDWERKERLEISTUNG",
      lohnanteil: "3.000",
    });
    expect(b).toMatchObject({ steuerrelevant: false, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteilCent: 300000 });
    // Ohne Kennzeichen verfällt ein mitgeschickter Lohnanteil nicht still, sondern wird abgelehnt
    const ohne = await aendereBuchung(editor, b.id, 1, { ...pv, steuerermaessigung: "", lohnanteil: "10" }).catch((e) => e);
    expect(ohne).toBeInstanceOf(EingabeFehler);
    expect(ohne.feldFehler.lohnanteil).toMatch(/nur mit Kennzeichen/);
    const weg = await aendereBuchung(editor, b.id, 1, { ...pv });
    expect(weg).toMatchObject({ steuerermaessigung: null, lohnanteilCent: null, version: 2 });
  });

  it("§ 35a: nur bei Ausgaben, Lohnanteil höchstens der Betrag, am Objekt nur mit genau einer Einheit; CHECK in der Datenbank", async () => {
    const { wohnobjekt, wohnung } = await legeHausAn(editor, { name: "Haus Sonnenweg", ...anschrift });
    const einnahme = await legeBuchungAn(editor, {
      wohnungId: wohnung.id,
      art: "EINNAHME",
      kategorie: "SONSTIGE",
      betrag: "100",
      datum: "2025-01-01",
      steuerermaessigung: "HANDWERKERLEISTUNG",
    }).catch((e) => e);
    expect(einnahme.feldFehler.steuerermaessigung).toMatch(/nur bei Ausgaben/);
    const zuGross = await legeBuchungAn(editor, { ...pv, wohnungId: wohnung.id, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteil: "12000,01" }).catch(
      (e) => e,
    );
    expect(zuGross.feldFehler.lohnanteil).toMatch(/nicht größer/);
    const unbekannt = await legeBuchungAn(editor, { ...pv, wohnungId: wohnung.id, steuerermaessigung: "PFLEGE" }).catch((e) => e);
    expect(unbekannt.feldFehler).toHaveProperty("steuerermaessigung");

    // Objekt mit einer Einheit: erlaubt
    const amObjekt = await legeBuchungAn(editor, { ...pv, wohnobjektId: wohnobjekt.id, steuerermaessigung: "HANDWERKERLEISTUNG" });
    expect(amObjekt.steuerermaessigung).toBe("HANDWERKERLEISTUNG");
    // Objekt mit zwei Einheiten: abgelehnt
    const weg = await legeWohnobjektAn(editor, { name: "WEG", ...anschrift });
    await legeWohnungAn(editor, weg.id, { bezeichnung: "WE 1" });
    await legeWohnungAn(editor, weg.id, { bezeichnung: "WE 2" });
    const zwei = await legeBuchungAn(editor, { ...pv, wohnobjektId: weg.id, steuerermaessigung: "HANDWERKERLEISTUNG" }).catch((e) => e);
    expect(zwei.feldFehler.steuerermaessigung).toBe(MELDUNG_35A_OBJEKT);

    // CHECK-Bedingungen greifen auch ohne Dienst
    await expect(db.buchung.update({ where: { id: amObjekt.id }, data: { lohnanteilCent: 1_300_000 } })).rejects.toThrow();
    await expect(db.buchung.update({ where: { id: amObjekt.id }, data: { steuerermaessigung: null, lohnanteilCent: 100 } })).rejects.toThrow();
    await expect(db.buchung.update({ where: { id: amObjekt.id }, data: { art: "EINNAHME", kategorie: "SONSTIGE" } })).rejects.toThrow();
  });

  it("Steuer-Report: Buchungen am selbstständigen Haus folgen dem Anteil der Einheit; § 35a-Buchungen im Teil „Selbst genutzt“", async () => {
    const { wohnobjekt, wohnung } = await legeHausAn(editor, { name: "Haus Sonnenweg", ...anschrift });
    await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2020-01-01", ende: "2025-06-30", kaltmiete: "1000", mieter: mieterEingabe });
    await legeSelbstnutzungAn(editor, wohnung.id, { beginn: "2025-07-01" });
    // am Objekt: Versicherung (steuerrelevant) und Grundsteuer als Buchung; erfasste Grundsteuer der Einheit zählt dann nicht
    await legeBuchungAn(editor, { wohnobjektId: wohnobjekt.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "365", datum: "2025-01-10" });
    await legeBuchungAn(editor, { wohnobjektId: wohnobjekt.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "730", datum: "2025-02-15" });
    await legeGrundsteuerAn(editor, { wohnungId: wohnung.id, jahr: "2025", betrag: "730" });
    // PV-Montage: § 35a, nicht steuerrelevant (Selbstnutzung)
    await legeBuchungAn(editor, { ...pv, wohnungId: wohnung.id, steuerrelevant: "nein", steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteil: "3000" });
    await legeBuchungAn(editor, {
      wohnobjektId: wohnobjekt.id,
      art: "AUSGABE",
      kategorie: "SONSTIGE",
      betrag: "480",
      datum: "2025-10-01",
      beschreibung: "Gartenpflege Herbst",
      steuerrelevant: "nein",
      steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG",
      lohnanteil: "400",
    });

    const r = await ladeSteuerReport(viewer, 2025);
    expect(r.objekte).toEqual([
      expect.objectContaining({
        id: wohnobjekt.id,
        einheitTitel: "Haus",
        selbstnutzung: { tage: 181, selbstTage: 184, jahrestage: 365 },
        // 36500 × 181/365 = 18100; 73000 × 181/365 = 36200
        ausgabenCent: 18100 + 36200,
      }),
    ]);
    expect(r.wohnungen).toEqual([expect.objectContaining({ grundsteuer: { betragCent: 73000, gezaehlt: false, anteiligCent: 36200 } })]);
    expect(r.gesamt.ausgabenCent).toBe(18100 + 36200);
    expect(r.buchungen.every((b) => b.kategorie !== "INSTANDHALTUNG")).toBe(true);

    const [teil] = r.selbstgenutzt;
    expect(teil.buchungen.map((b) => [b.beschreibung, b.amObjekt])).toEqual([
      ["PV-Anlage Montage", false],
      ["Gartenpflege Herbst", true],
    ]);
    expect(teil.summen).toEqual([
      { steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", betragCent: 48000, lohnanteilCent: 40000 },
      { steuerermaessigung: "HANDWERKERLEISTUNG", betragCent: 1_200_000, lohnanteilCent: 300000 },
    ]);
  });
});
