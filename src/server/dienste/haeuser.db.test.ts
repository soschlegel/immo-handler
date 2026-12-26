// Datenbank-Tests des Pakets „Häuser“: Arten von Einheiten, WEG, Haus in einem Schritt, Selbstnutzung,
// Nutzung in Listen und Kennzahlen, Abrechnungsregeln, Steuer-Report mit Selbstnutzung, § 35a an Posten.

import { describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { aendereAbrechnung, holeAbrechnung, legeAbrechnungAn } from "./abrechnungen";
import { legeBuchungAn } from "./buchungen";
import { legeGrundsteuerAn } from "./grundsteuer";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { MELDUNG_STELLPLATZ } from "@/server/mietvertrag/bestand";
import { legeMietvertragsentwurfAn } from "./mietvertraege";
import {
  aendereSelbstnutzung,
  legeSelbstnutzungAn,
  listeSelbstnutzungen,
  loescheSelbstnutzung,
} from "./selbstnutzungen";
import { ladeSteuerReport } from "./steuer-report";
import { admin, adminKey, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { ladeKennzahlen } from "./uebersicht";
import { aendereWohnobjekt, holeWohnobjekt, legeHausAn, legeWohnobjektAn, listeWohnobjekte } from "./wohnobjekte";
import { aendereWohnung, holeWohnung, legeWohnungAn, listeWohnungen, listeWohnungenMitMietern, loescheWohnung } from "./wohnungen";

const anschrift = { strasse: "Waldweg 3", plz: "12345", ort: "Musterstadt" };

describe.skipIf(!hatTestDatenbank)("Paket „Häuser“ (Datenbank)", () => {
  mitLeererDatenbank();

  it("Wohnobjekt: WEG standardmäßig ja, änderbar; Einheit: Art Standard Wohnung, Haus mit Grundstücksfläche", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "WEG Lindenhof", ...anschrift });
    expect(objekt.weg).toBe(true);
    const ohne = await aendereWohnobjekt(editor, objekt.id, 1, { name: "WEG Lindenhof", ...anschrift, weg: "nein" });
    expect(ohne.weg).toBe(false);
    // Fehlt die Angabe beim Ändern, bleibt der Wert.
    expect((await aendereWohnobjekt(editor, objekt.id, 2, { name: "Lindenhof", ...anschrift })).weg).toBe(false);

    const w = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
    expect(w.art).toBe("WOHNUNG");
    const h = await legeWohnungAn(editor, objekt.id, { art: "HAUS", bezeichnung: "Haus 2", grundstuecksflaecheQm: "420,5" });
    expect(h).toMatchObject({ art: "HAUS" });
    expect(h.grundstuecksflaecheQm?.toString()).toBe("420.5");
    await expect(legeWohnungAn(editor, objekt.id, { art: "GEWERBE", bezeichnung: "X" })).rejects.toBeInstanceOf(EingabeFehler);
    const g = await aendereWohnung(editor, w.id, 1, { art: "STELLPLATZ" });
    expect(g).toMatchObject({ art: "STELLPLATZ", bezeichnung: "WE 1" });
  });

  it("selbstständiges Haus in einem Schritt: Wohnobjekt ohne WEG, eine Einheit Haus, optional selbst genutzt", async () => {
    const { wohnobjekt, wohnung } = await legeHausAn(editor, {
      name: "Haus am Waldrand",
      ...anschrift,
      wohnflaecheQm: "140",
      grundstuecksflaecheQm: "600",
      selbstGenutztAb: "2024-07-01",
    });
    expect(wohnobjekt.weg).toBe(false);
    expect(wohnung).toMatchObject({ art: "HAUS", bezeichnung: "Haus", wohnobjektId: wohnobjekt.id });
    const detail = await holeWohnung(viewer, wohnung.id);
    expect(detail.selbstnutzungen).toHaveLength(1);
    expect(detail.wohnobjekt.weg).toBe(false);
    const audit = await db.auditLog.findMany({ where: { objektId: { in: [wohnobjekt.id, wohnung.id] } } });
    expect(audit).toHaveLength(2);
    await expect(legeHausAn(viewer, { name: "X", ...anschrift })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeHausAn(editor, { name: "X", ...anschrift, plz: "1" })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("Selbstnutzung: keine Überschneidung mit Mietverhältnissen (beide Richtungen) oder anderer Selbstnutzung", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "Haus", ...anschrift });
    const w = await legeWohnungAn(editor, objekt.id, { art: "HAUS", bezeichnung: "Haus" });
    await legeMietverhaeltnisAn(editor, w.id, { beginn: "2020-01-01", ende: "2023-12-31", kaltmiete: "1000", mieter: mieterEingabe });

    const fehler = await legeSelbstnutzungAn(editor, w.id, { beginn: "2023-06-01" }).catch((e) => e);
    expect(fehler).toBeInstanceOf(RegelFehler);
    expect(fehler.message).toBe("Der Zeitraum überschneidet sich mit dem Mietverhältnis ab 01.01.2020 bis 31.12.2023.");

    const s = await legeSelbstnutzungAn(editor, w.id, { beginn: "2024-01-01" });
    const mvFehler = await legeMietverhaeltnisAn(editor, w.id, { beginn: "2025-01-01", kaltmiete: "1", mieter: mieterEingabe }).catch((e) => e);
    expect(mvFehler).toBeInstanceOf(RegelFehler);
    expect(mvFehler.message).toBe("Der Zeitraum überschneidet sich mit der Selbstnutzung ab 01.01.2024 ohne Ende.");
    await expect(legeSelbstnutzungAn(editor, w.id, { beginn: "2030-01-01" })).rejects.toThrow(/Selbstnutzung ab 01.01.2024/);

    // Selbstnutzung beenden, danach vermieten
    await aendereSelbstnutzung(editor, s.id, 1, { beginn: "2024-01-01", ende: "2024-12-31" });
    await legeMietverhaeltnisAn(editor, w.id, { beginn: "2025-01-01", kaltmiete: "1200", mieter: mieterEingabe });
    await expect(aendereSelbstnutzung(editor, s.id, 2, { beginn: "2024-01-01", ende: "2025-02-01" })).rejects.toBeInstanceOf(RegelFehler);
    await expect(legeSelbstnutzungAn(editor, w.id, { beginn: "2024-05-01", ende: "2024-04-01" })).rejects.toBeInstanceOf(EingabeFehler);

    expect(await listeSelbstnutzungen(viewer, { wohnungId: w.id })).toHaveLength(1);
    // Löschen: Unterangabe (ab EDITOR, nur Web-Sitzung); Löschsperre der Einheit
    await expect(loescheWohnung(admin, w.id)).rejects.toThrow(/1 Zeitraum der Selbstnutzung/);
    await expect(loescheSelbstnutzung(adminKey, s.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheSelbstnutzung(viewer, s.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheSelbstnutzung(editor, s.id);
    expect(await db.auditLog.count({ where: { objektArt: "Selbstnutzung" } })).toBe(3);
  });

  it("Stellplatz: vermietbar, aber kein Wohnraum-Mietvertrag aus dem Mustertext; Haus: Art „das Haus“", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "WEG", ...anschrift });
    const garage = await legeWohnungAn(editor, objekt.id, { art: "STELLPLATZ", bezeichnung: "Garage 1" });
    const mv = await legeMietverhaeltnisAn(editor, garage.id, { beginn: "2025-01-01", kaltmiete: "60", mieter: mieterEingabe });
    await expect(legeMietvertragsentwurfAn(editor, mv.id)).rejects.toThrow(MELDUNG_STELLPLATZ);
    const haus = await legeWohnungAn(editor, objekt.id, { art: "HAUS", bezeichnung: "Haus 2", miteigentumsanteil: "300/1000" });
    const mvHaus = await legeMietverhaeltnisAn(editor, haus.id, { beginn: "2025-01-01", kaltmiete: "1500", mieter: mieterEingabe });
    const e = await legeMietvertragsentwurfAn(editor, mvHaus.id);
    const angaben = (await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id: e.id } })).angaben as { mietsache: { art: string; artText: string } };
    expect(angaben.mietsache).toMatchObject({ art: "HAUS" }); // Vorlage 1.1 (Paket „steuer“)
  });

  it("Nutzung heute in Listen und Kennzahlen: vermietet, selbst genutzt, leer", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "WEG", ...anschrift });
    const vermietet = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
    const selbst = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 2" });
    await legeWohnungAn(editor, objekt.id, { art: "STELLPLATZ", bezeichnung: "Garage 1" });
    await legeMietverhaeltnisAn(editor, vermietet.id, { beginn: "2020-01-01", kaltmiete: "800", mieter: mieterEingabe });
    await legeSelbstnutzungAn(editor, selbst.id, { beginn: "2020-01-01" });

    expect(await ladeKennzahlen(viewer)).toMatchObject({ wohnungen: 3, vermietet: 1, selbstGenutzt: 1, leer: 1 });
    const zeilen = await listeWohnungenMitMietern(viewer);
    expect(zeilen.map((z) => [z.bezeichnung, z.art, z.nutzung])).toEqual([
      ["Garage 1", "STELLPLATZ", "leer"],
      ["WE 1", "WOHNUNG", "vermietet"],
      ["WE 2", "WOHNUNG", "selbst"],
    ]);
    expect((await listeWohnungen(viewer)).map((w) => w.nutzung)).toEqual(["leer", "vermietet", "selbst"]);
    expect((await listeWohnobjekte(viewer))[0]).toMatchObject({ anzahlWohnungen: 3, anzahlVermietet: 1, anzahlSelbstGenutzt: 1 });
    expect((await holeWohnobjekt(viewer, objekt.id)).wohnungen.map((w) => w.nutzung)).toEqual(["leer", "vermietet", "selbst"]);
  });

  it("Abrechnungen: Hausgeld nur mit WEG (vorhandene bleiben änderbar), Nebenkosten nur für vermietete Zeiträume", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "WEG", ...anschrift });
    const w = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
    // Hausgeld auch bei Selbstnutzung
    await legeSelbstnutzungAn(editor, w.id, { beginn: "2024-07-01" });
    const hg = await legeAbrechnungAn(editor, w.id, { art: "HAUSGELD", jahr: 2024 });
    const mv = await legeMietverhaeltnisAn(editor, w.id, {
      beginn: "2023-01-01",
      ende: "2024-06-30",
      kaltmiete: "800",
      mieter: mieterEingabe,
    });
    const fehler = await legeAbrechnungAn(editor, w.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: mv.id }).catch((e) => e);
    expect(fehler).toBeInstanceOf(EingabeFehler);
    expect(fehler.feldFehler.zeitraumVon).toMatch(/nur vermietete Zeiträume/);
    await legeAbrechnungAn(editor, w.id, {
      art: "NEBENKOSTEN",
      jahr: 2024,
      mietverhaeltnisId: mv.id,
      zeitraumVon: "2024-01-01",
      zeitraumBis: "2024-06-30",
    });

    await aendereWohnobjekt(editor, objekt.id, 1, { name: "WEG", ...anschrift, weg: false });
    const ohneWeg = await legeAbrechnungAn(editor, w.id, { art: "HAUSGELD", jahr: 2025 }).catch((e) => e);
    expect(ohneWeg).toBeInstanceOf(EingabeFehler);
    expect(ohneWeg.feldFehler.art).toMatch(/keine WEG/);
    await aendereAbrechnung(editor, hg.id, 1, { art: "HAUSGELD", jahr: 2024, notiz: "bleibt" });
  });

  it("§ 35a an Posten: Kennzeichen und Lohnanteil, bleiben beim Ändern ohne Angabe erhalten, Prüfungen", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "WEG", ...anschrift });
    const w = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
    const a = await legeAbrechnungAn(editor, w.id, {
      art: "HAUSGELD",
      jahr: 2025,
      posten: [
        { bezeichnung: "Gartenpflege", betrag: "300", umlagefaehig: true, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "240" },
        { bezeichnung: "Verwaltung", betrag: "200" },
      ],
    });
    let posten = (await holeAbrechnung(viewer, a.id)).posten;
    expect(posten.map((p) => [p.steuerermaessigung, p.lohnanteilCent])).toEqual([
      ["HAUSHALTSNAHE_DIENSTLEISTUNG", 24000],
      [null, null],
    ]);
    await aendereAbrechnung(editor, a.id, 1, {
      art: "HAUSGELD",
      jahr: 2025,
      posten: posten.map((p) => ({ id: p.id, bezeichnung: p.bezeichnung, betrag: String(p.betragCent / 100), umlagefaehig: p.umlagefaehig })),
    });
    posten = (await holeAbrechnung(viewer, a.id)).posten;
    expect(posten[0]).toMatchObject({ steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteilCent: 24000 });

    const zuGross = await legeAbrechnungAn(editor, w.id, {
      art: "HAUSGELD",
      jahr: 2024,
      posten: [{ bezeichnung: "Dach", betrag: "100", steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteil: "150" }],
    }).catch((e) => e);
    expect(zuGross.feldFehler["posten.0.lohnanteil"]).toMatch(/nicht größer/);
    const ohne = await legeAbrechnungAn(editor, w.id, {
      art: "HAUSGELD",
      jahr: 2024,
      posten: [{ bezeichnung: "Dach", betrag: "100", steuerermaessigung: "", lohnanteil: "50" }],
    }).catch((e) => e);
    expect(ohne.feldFehler["posten.0.lohnanteil"]).toMatch(/nur mit Kennzeichen/);
  });

  it("Steuer-Report: Wechsel der Nutzung mitten im Jahr zählt nur den Zeitraum ohne Selbstnutzung; § 35a-Teil", async () => {
    const { wohnung } = await legeHausAn(editor, { name: "Haus am Waldrand", ...anschrift });
    await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2020-01-01", ende: "2025-06-30", kaltmiete: "1000", mieter: mieterEingabe });
    await legeSelbstnutzungAn(editor, wohnung.id, { beginn: "2025-07-01" });
    await legeBuchungAn(editor, { wohnungId: wohnung.id, art: "EINNAHME", kategorie: "MIETE", betrag: "6000", datum: "2025-06-30" });
    await legeBuchungAn(editor, { wohnungId: wohnung.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "365", datum: "2025-01-10" });
    await legeGrundsteuerAn(editor, { wohnungId: wohnung.id, jahr: "2025", betrag: "730" });

    const objekt = await legeWohnobjektAn(editor, { name: "WEG Nord", ...anschrift });
    const we = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 5" });
    await legeSelbstnutzungAn(editor, we.id, { beginn: "2019-01-01" });
    await legeAbrechnungAn(editor, we.id, {
      art: "HAUSGELD",
      jahr: 2025,
      posten: [{ bezeichnung: "Hausmeister", betrag: "480", steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "400" }],
    });
    await legeBuchungAn(editor, { wohnungId: we.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "3000", datum: "2025-03-01" });

    const r = await ladeSteuerReport(viewer, 2025);
    expect(r.wohnungen).toHaveLength(1);
    expect(r.wohnungen[0]).toMatchObject({
      einnahmenCent: 600000,
      // 36500 × 181/365 = 18100; Grundsteuer 73000 × 181/365 = 36200
      ausgabenCent: 18100 + 36200,
      selbstnutzung: { tage: 181, selbstTage: 184, jahrestage: 365 },
    });
    expect(r.selbstgenutzt.map((s) => [s.titel, s.summen])).toEqual([
      ["Haus am Waldrand · Haus", []],
      ["WEG Nord · WE 5", [{ steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", betragCent: 48000, lohnanteilCent: 40000 }]],
    ]);
  });
});
