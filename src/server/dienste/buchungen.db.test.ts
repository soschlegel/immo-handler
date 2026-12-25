// Datenbank-Tests des Buchungs-Dienstes und des Steuer-Reports gegen DATABASE_URL_TEST (vor jedem Test geleert).

import { describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { leseBuchungFilter } from "./buchung-filter";
import {
  aendereBuchung,
  holeBuchung,
  legeBuchungAn,
  listeBuchungen,
  loescheBuchung,
  MELDUNG_MV_FREMD,
  MELDUNG_MV_OBJEKT,
} from "./buchungen";
import { MELDUNG_BELEG_FREMD } from "./finanz-ort";
import { finanzAuswahl } from "./finanz-auswahl";
import { finanzBestand, testDokument } from "./finanz-test-hilfe";
import { legeGrundsteuerAn } from "./grundsteuer";
import { legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { finanzJahre, ladeSteuerReport } from "./steuer-report";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { loescheWohnobjekt } from "./wohnobjekte";

const editorKey = akteur("EDITOR", "key");

describe.skipIf(!hatTestDatenbank)("Buchungs-Dienst (Datenbank)", () => {
  mitLeererDatenbank();

  it("legt an mit Vorgabe steuerrelevant, überschreibt sie, ändert mit Version; Konflikt → 409", async () => {
    const { wohnungA, mvA } = await finanzBestand(editor);
    const miete = await legeBuchungAn(editor, {
      ort: `wohnung:${wohnungA.id}`,
      art: "EINNAHME",
      kategorie: "MIETE",
      betrag: "850",
      datum: "2025-01-03",
      mietverhaeltnisId: mvA.id,
    });
    expect(miete).toMatchObject({ betragCent: 85000, steuerrelevant: true, mietverhaeltnisId: mvA.id, wohnobjektId: null, version: 1 });
    const tilgung = await legeBuchungAn(editorKey, { wohnungId: wohnungA.id, art: "AUSGABE", kategorie: "TILGUNG", betrag: "500", datum: "2025-01-30" });
    expect(tilgung.steuerrelevant).toBe(false);
    const nk = await legeBuchungAn(editor, {
      wohnungId: wohnungA.id,
      art: "EINNAHME",
      kategorie: "NEBENKOSTEN_VORAUSZAHLUNG",
      betrag: "150",
      datum: "2025-01-03",
    });
    // Vorgabe seit 0.2.42: Umlagen der Mieter sind Einnahmen aus Vermietung.
    expect(nk.steuerrelevant).toBe(true);
    const zinsen = await legeBuchungAn(editor, {
      wohnungId: wohnungA.id,
      art: "AUSGABE",
      kategorie: "DARLEHENSZINSEN",
      betrag: "300",
      datum: "2025-01-30",
      steuerrelevant: "nein",
    });
    expect(zinsen.steuerrelevant).toBe(false);

    const neu = await aendereBuchung(editor, miete.id, 1, {
      art: "EINNAHME",
      kategorie: "MIETE",
      betrag: "900",
      datum: "2025-01-04",
      beschreibung: "Januar",
      wohnobjektId: "anderer-ort",
    });
    expect(neu).toMatchObject({ version: 2, betragCent: 90000, beschreibung: "Januar", mietverhaeltnisId: null, wohnungId: wohnungA.id });
    await expect(aendereBuchung(editor, miete.id, 1, { art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2025-01-01" })).rejects.toBeInstanceOf(
      KonfliktFehler,
    );
    await expect(aendereBuchung(editor, "x", 1, { art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2025-01-01" })).rejects.toBeInstanceOf(
      NichtGefundenFehler,
    );
    const gelesen = await holeBuchung(viewer, miete.id);
    expect(gelesen.wohnung?.bezeichnung).toBe("WE 1");
  });

  it("Eingaben: Kategorie passt zur Art, Betrag > 0, genau ein Ort; CHECK in der Datenbank", async () => {
    const { objekt, wohnungA } = await finanzBestand(editor);
    const e = await legeBuchungAn(editor, { wohnungId: wohnungA.id, art: "AUSGABE", kategorie: "MIETE", betrag: "1", datum: "2025-01-01" }).catch((x) => x);
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(e.feldFehler).toEqual({ kategorie: "„Miete“ passt nicht zu „Ausgabe“." });
    const e2 = await legeBuchungAn(editor, { wohnungId: wohnungA.id, art: "GESCHENK", kategorie: "X", betrag: "-5", datum: "31.02.2025" }).catch((x) => x);
    expect(Object.keys(e2.feldFehler).sort()).toEqual(["art", "betrag", "datum", "kategorie"]);
    const e3 = await legeBuchungAn(editor, { wohnungId: wohnungA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "0", datum: "2025-01-01" }).catch((x) => x);
    expect(e3.feldFehler.betrag).toMatch(/größer 0/);
    const e4 = await legeBuchungAn(editor, { wohnungId: wohnungA.id, wohnobjektId: objekt.id, art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2025-01-01" }).catch(
      (x) => x,
    );
    expect(e4.feldFehler).toHaveProperty("ort");

    await expect(
      db.buchung.create({ data: { art: "EINNAHME", kategorie: "MIETE", betragCent: 1, datum: new Date(), steuerrelevant: true } }),
    ).rejects.toThrow(/Buchung_genau_ein_ort|check/i);
    await expect(
      db.buchung.create({ data: { art: "EINNAHME", kategorie: "MIETE", betragCent: -1, datum: new Date(), steuerrelevant: true, wohnungId: wohnungA.id } }),
    ).rejects.toThrow(/check|betrag/i);
    const mv = await db.mietverhaeltnis.findFirstOrThrow();
    await expect(
      db.buchung.create({
        data: { art: "EINNAHME", kategorie: "MIETE", betragCent: 1, datum: new Date(), steuerrelevant: true, wohnobjektId: objekt.id, mietverhaeltnisId: mv.id },
      }),
    ).rejects.toThrow(/Buchung_mietverhaeltnis_nur_an_wohnung|check/i);
    expect(await db.buchung.count()).toBe(0);
  });

  it("Mietverhältnis muss zur Wohnung gehören; Beleg muss zum Ort gehören (auch beim Ändern)", async () => {
    const { objekt, wohnungA, wohnungB, mvA } = await finanzBestand(editor);
    const mvB = await legeMietverhaeltnisAn(editor, wohnungB.id, { beginn: "2021-01-01", kaltmiete: "700", mieter: mieterEingabe });
    const basis = { art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2025-01-01" };

    let e = await legeBuchungAn(editor, { ...basis, wohnungId: wohnungA.id, mietverhaeltnisId: mvB.id }).catch((x) => x);
    expect(e.feldFehler).toEqual({ mietverhaeltnisId: MELDUNG_MV_FREMD });
    e = await legeBuchungAn(editor, { ...basis, wohnungId: wohnungA.id, mietverhaeltnisId: "gibt-es-nicht" }).catch((x) => x);
    expect(e.feldFehler).toEqual({ mietverhaeltnisId: MELDUNG_MV_FREMD });
    e = await legeBuchungAn(editor, { ...basis, wohnobjektId: objekt.id, mietverhaeltnisId: mvA.id }).catch((x) => x);
    expect(e.feldFehler).toEqual({ mietverhaeltnisId: MELDUNG_MV_OBJEKT });

    const belegA = await testDokument({ wohnungId: wohnungA.id }, "Rechnung A");
    const belegMvA = await testDokument({ mietverhaeltnisId: mvA.id }, "Kontoauszug MV A");
    const belegB = await testDokument({ wohnungId: wohnungB.id }, "Rechnung B");
    const belegObjekt = await testDokument({ wohnobjektId: objekt.id }, "Versicherung");
    for (const [ort, dokumentId] of [
      [{ wohnungId: wohnungA.id }, belegB.id],
      [{ wohnungId: wohnungA.id }, belegObjekt.id],
      [{ wohnobjektId: objekt.id }, belegA.id],
      [{ wohnungId: wohnungA.id }, "gibt-es-nicht"],
    ] as const) {
      e = await legeBuchungAn(editor, { ...basis, ...ort, dokumentId }).catch((x) => x);
      expect(e.feldFehler).toEqual({ dokumentId: MELDUNG_BELEG_FREMD });
    }
    const b = await legeBuchungAn(editor, { ...basis, wohnungId: wohnungA.id, mietverhaeltnisId: mvA.id, dokumentId: belegMvA.id });
    expect(b.dokumentId).toBe(belegMvA.id);
    await legeBuchungAn(editor, { ...basis, art: "AUSGABE", kategorie: "VERSICHERUNG", wohnobjektId: objekt.id, dokumentId: belegObjekt.id });
    e = await aendereBuchung(editor, b.id, 1, { ...basis, mietverhaeltnisId: mvB.id }).catch((x) => x);
    expect(e.feldFehler).toEqual({ mietverhaeltnisId: MELDUNG_MV_FREMD });
    e = await aendereBuchung(editor, b.id, 1, { ...basis, dokumentId: belegB.id }).catch((x) => x);
    expect(e.feldFehler).toEqual({ dokumentId: MELDUNG_BELEG_FREMD });
    expect(await aendereBuchung(editor, b.id, 1, { ...basis, dokumentId: belegA.id })).toMatchObject({ dokumentId: belegA.id, mietverhaeltnisId: null });

    // Auswahl im Formular: dieselbe Regel
    const auswahlA = await finanzAuswahl(viewer, { art: "wohnung", id: wohnungA.id });
    expect(auswahlA.belege.map((x) => x.titel).sort()).toEqual(["Kontoauszug MV A", "Rechnung A"]);
    expect(auswahlA.mvs.map((m) => m.id)).toEqual([mvA.id]);
    expect(auswahlA.objekte).toEqual([]);
    const alle = await finanzAuswahl(viewer);
    expect(alle.belege.find((x) => x.id === belegMvA.id)?.orte).toEqual([`wohnung:${wohnungA.id}`]);
    expect(alle.belege.find((x) => x.id === belegObjekt.id)?.orte).toEqual([`wohnobjekt:${objekt.id}`]);

    // Beleg gelöscht → Buchung bleibt ohne Beleg
    await db.dokument.delete({ where: { id: belegA.id } });
    expect((await holeBuchung(viewer, b.id)).dokumentId).toBeNull();
  });

  it("Liste: Filter, Summen in der Datenbank, seitenweise; Filter aus Texten", async () => {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(editor);
    const an = (ort: object, art: string, kategorie: string, betrag: string, datum: string, extra: object = {}) =>
      legeBuchungAn(editor, { ...ort, art, kategorie, betrag, datum, ...extra });
    const A = { wohnungId: wohnungA.id };
    await an(A, "EINNAHME", "MIETE", "850", "2025-01-03");
    await an(A, "EINNAHME", "MIETE", "850", "2025-02-03");
    await an(A, "EINNAHME", "NEBENKOSTEN_VORAUSZAHLUNG", "150", "2025-02-03", { steuerrelevant: "nein" });
    await an(A, "AUSGABE", "INSTANDHALTUNG", "1.200,50", "2025-03-10");
    await an({ wohnungId: wohnungB.id }, "AUSGABE", "HAUSGELD", "300", "2025-01-01");
    await an({ wohnobjektId: objekt.id }, "AUSGABE", "VERSICHERUNG", "480", "2025-05-01");
    await an(A, "EINNAHME", "MIETE", "800", "2024-12-03");

    const alle = await listeBuchungen(viewer);
    expect(alle.gesamt).toBe(7);
    expect(alle.summen).toEqual({ einnahmenCent: 265000, ausgabenCent: 198050, saldoCent: 66950 });
    expect(alle.eintraege[0].datum.toISOString().slice(0, 10)).toBe("2025-05-01");

    const j = await listeBuchungen(viewer, { jahr: 2025, ort: { art: "wohnung", id: wohnungA.id } });
    expect(j.gesamt).toBe(4);
    expect(j.summen).toEqual({ einnahmenCent: 185000, ausgabenCent: 120050, saldoCent: 64950 });
    expect((await listeBuchungen(viewer, { kategorie: "MIETE" })).summen.einnahmenCent).toBe(250000);
    expect((await listeBuchungen(viewer, { art: "AUSGABE", jahr: 2025 })).gesamt).toBe(3);
    expect((await listeBuchungen(viewer, { steuerrelevant: false })).eintraege.map((b) => b.kategorie)).toEqual(["NEBENKOSTEN_VORAUSZAHLUNG"]);
    // Wohnobjekt-Filter: nur Buchungen am Objekt, nicht die seiner Wohnungen
    expect((await listeBuchungen(viewer, { ort: { art: "wohnobjekt", id: objekt.id } })).gesamt).toBe(1);
    await expect(listeBuchungen(viewer, { ort: { art: "wohnung", id: "gibt-es-nicht" } })).rejects.toBeInstanceOf(NichtGefundenFehler);

    const s1 = await listeBuchungen(viewer, { proSeite: 3 });
    const s3 = await listeBuchungen(viewer, { proSeite: 3, seite: 9 });
    expect([s1.seiten, s1.eintraege.length, s3.seite, s3.eintraege.length]).toEqual([3, 3, 3, 1]);
    expect(s3.summen).toEqual(alle.summen);

    expect(leseBuchungFilter({ jahr: "2025", ort: `wohnung:${wohnungA.id}`, art: "EINNAHME", kategorie: "MIETE", steuerrelevant: "nein", seite: "2" })).toEqual({
      jahr: 2025,
      ort: { art: "wohnung", id: wohnungA.id },
      art: "EINNAHME",
      kategorie: "MIETE",
      steuerrelevant: false,
      seite: 2,
    });
    expect(leseBuchungFilter({ jahr: "", art: "", wohnobjekt: objekt.id })).toEqual({ ort: { art: "wohnobjekt", id: objekt.id } });
    const fehler = (() => {
      try {
        leseBuchungFilter({ jahr: "20x5", art: "X", kategorie: "Y", steuerrelevant: "vielleicht", wohnung: "a", wohnobjekt: "b" });
      } catch (x) {
        return x as EingabeFehler;
      }
    })();
    expect(Object.keys(fehler?.feldFehler ?? {}).sort()).toEqual(["art", "jahr", "kategorie", "ort", "steuerrelevant"]);
  });

  it("Rechte, Löschen als Unterangabe, Löschsperren, AuditLog", async () => {
    const { objekt, wohnungA, mvA } = await finanzBestand(editor);
    const daten = { wohnungId: wohnungA.id, mietverhaeltnisId: mvA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2025-01-03" };
    await expect(legeBuchungAn(viewer, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeBuchungAn(akteur("VIEWER", "key"), daten)).rejects.toBeInstanceOf(VerbotenFehler);
    const b = await legeBuchungAn(editorKey, daten);
    await expect(aendereBuchung(viewer, b.id, 1, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheBuchung(viewer, b.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheBuchung(adminKey, b.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheBuchung(editorKey, b.id)).rejects.toBeInstanceOf(VerbotenFehler);

    expect((await loescheMietverhaeltnis(admin, mvA.id).catch((x) => x)).message).toBe(
      "Das Mietverhältnis kann nicht gelöscht werden: Es hängt noch 1 Buchung daran.",
    );
    const o = await legeBuchungAn(editor, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "FAHRTKOSTEN", betrag: "30", datum: "2025-02-01" });
    expect((await loescheWohnobjekt(admin, objekt.id).catch((x) => x)).message).toMatch(/2 Einheiten und 1 Buchung daran/);

    await aendereBuchung(editor, b.id, 1, { ...daten, betrag: "900" });
    expect(await loescheBuchung(editor, b.id)).toEqual({ art: "wohnung", id: wohnungA.id });
    expect(await loescheBuchung(admin, o.id)).toEqual({ art: "wohnobjekt", id: objekt.id });
    await loescheMietverhaeltnis(admin, mvA.id);
    const audit = await db.auditLog.findMany({ where: { objektArt: "Buchung", objektId: b.id }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => [a.aktion, a.kanal, a.nutzerId])).toEqual([
      ["anlegen", "KEY", "nutzer-editor"],
      ["aendern", "WEB", "nutzer-editor"],
      ["loeschen", "WEB", "nutzer-editor"],
    ]);
    expect(audit[0].details).toMatchObject({ wohnungId: wohnungA.id, art: "EINNAHME", kategorie: "MIETE", betragCent: 85000 });
    expect(audit[1].details).toMatchObject({ betragCent: 90000 });
  });
});

describe.skipIf(!hatTestDatenbank)("Steuer-Report (Datenbank)", () => {
  mitLeererDatenbank();

  it("rechnet aus Buchungen und Grundsteuer, ohne Doppelzählung; Objekt getrennt; nur Web-Sitzung ab VIEWER", async () => {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(editor);
    const beleg = await testDokument({ wohnungId: wohnungA.id }, "Handwerkerrechnung");
    const an = (ort: object, art: string, kategorie: string, betrag: string, datum: string, extra: object = {}) =>
      legeBuchungAn(editor, { ...ort, art, kategorie, betrag, datum, ...extra });
    await an({ wohnungId: wohnungA.id }, "EINNAHME", "MIETE", "10.200", "2025-06-30");
    await an({ wohnungId: wohnungA.id }, "AUSGABE", "INSTANDHALTUNG", "1.000", "2025-03-01", { dokumentId: beleg.id });
    await an({ wohnungId: wohnungA.id }, "AUSGABE", "TILGUNG", "6.000", "2025-12-31"); // nicht steuerrelevant
    await an({ wohnungId: wohnungB.id }, "AUSGABE", "GRUNDSTEUER", "250", "2025-02-15");
    await an({ wohnobjektId: objekt.id }, "AUSGABE", "VERSICHERUNG", "400", "2025-05-01");
    await an({ wohnungId: wohnungA.id }, "EINNAHME", "MIETE", "9.999", "2024-12-31");
    await legeGrundsteuerAn(editor, { wohnungId: wohnungA.id, jahr: "2025", betrag: "300" });
    await legeGrundsteuerAn(editor, { wohnungId: wohnungB.id, jahr: "2025", betrag: "250" });

    const r = await ladeSteuerReport(viewer, 2025);
    expect(r.wohnungen.map((w) => [w.titel, w.einnahmenCent, w.ausgabenCent, w.ueberschussCent, w.grundsteuer])).toEqual([
      ["Haus am See · WE 1", 1_020_000, 130_000, 890_000, { betragCent: 30_000, gezaehlt: true, anteiligCent: 30_000 }],
      ["Haus am See · WE 2", 0, 25_000, -25_000, { betragCent: 25_000, gezaehlt: false, anteiligCent: 25_000 }],
    ]);
    expect(r.objekte.map((o) => [o.titel, o.ausgabenCent])).toEqual([["Haus am See (am Objekt)", 40_000]]);
    expect(r.gesamt).toMatchObject({ einnahmenCent: 1_020_000, ausgabenCent: 195_000, grundsteuerCent: 30_000, ueberschussCent: 825_000 });
    expect(r.buchungen).toHaveLength(4);
    expect(r.buchungen.find((b) => b.kategorie === "INSTANDHALTUNG")?.beleg).toEqual({ id: beleg.id, titel: "Handwerkerrechnung" });

    await expect(ladeSteuerReport(adminKey, 2025)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(ladeSteuerReport(akteur("VIEWER", "key"), 2025)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(ladeSteuerReport(akteur("MIETER"), 2025)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(listeBuchungen(akteur("MIETER"))).rejects.toBeInstanceOf(VerbotenFehler);

    const jahre = await finanzJahre(viewer, new Date("2026-12-18T00:00:00Z"));
    expect(jahre).toEqual([2026, 2025, 2024]);
  });
});
