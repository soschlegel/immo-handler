// Grundsteuer als Posten der Nebenkostenabrechnung gegen DATABASE_URL_TEST: Vorschlag, einmalig übernehmen,
// aktualisieren, Summen und Ergebnis, nur NEBENKOSTEN, Rechte, Mieter-Sicht ohne Herkunft.

import { describe, expect, it } from "vitest";
import { KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { grundsteuerVorschlag, uebernimmGrundsteuer } from "./abrechnung-grundsteuer";
import { aendereAbrechnung, holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { aendereGrundsteuer, legeGrundsteuerAn, loescheGrundsteuer } from "./grundsteuer";
import { holeMeineAbrechnung } from "./mieterportal";
import { mitFrischenBegrenzungen, zugangFuer } from "./mieter-test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { adminKey, hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

async function fehlerVon(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

describe.skipIf(!hatTestDatenbank)("Grundsteuer in der Nebenkostenabrechnung (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();

  /** Wohnung mit Mietverhältnis ab 01.07.2024 (Vorauszahlung 150 €), Grundsteuer 2024 = 300 €, NK 01.07.–31.12.2024 mit einem Posten. */
  async function bestand() {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, {
      beginn: "2024-07-01",
      kaltmiete: "800",
      nebenkostenVorauszahlung: "150",
      mieter: [{ name: "Anna Mieterin", email: "anna@mieter.test" }],
    });
    const gs = await legeGrundsteuerAn(ed, { wohnungId: wohnung.id, jahr: "2024", betrag: "300" });
    const nk = await legeAbrechnungAn(ed, wohnung.id, {
      art: "NEBENKOSTEN",
      jahr: 2024,
      mietverhaeltnisId: mv.id,
      zeitraumVon: "2024-07-01",
      zeitraumBis: "2024-12-31",
      posten: [{ bezeichnung: "Wasser", betrag: "400", umlagefaehig: "ja" }],
    });
    return { objekt, wohnung, mv, gs, nk };
  }

  it("Vorschlag 184/366 Tage, einmal übernehmen: Posten mit Herkunft, Summen und Ergebnis neu; kein zweiter Posten", async () => {
    const ed = n.editor.sitzung;
    const { nk, gs } = await bestand();
    expect(nk).toMatchObject({ umlagefaehigCent: 40_000, vorauszahlungenCent: 90_000, ergebnisCent: -50_000 });

    const v = await grundsteuerVorschlag(n.viewer.sitzung, nk.id);
    // 30 000 × 184 / 366 = 15 081,97 → 15 082
    expect(v).toMatchObject({
      grundsteuerId: gs.id,
      jahr: 2024,
      jahresbetragCent: 30_000,
      anteil: { betragCent: 15_082, tage: 184, jahrestage: 366, voll: false, schluessel: "anteilig 184/366 Tage" },
      posten: null,
      aktion: "uebernehmen",
    });

    const a = await uebernimmGrundsteuer(ed, nk.id, 1);
    expect(a).toMatchObject({ version: 2, gesamtCent: 55_082, umlagefaehigCent: 55_082, nichtUmlagefaehigCent: 0, ergebnisCent: 55_082 - 90_000 });
    const posten = await db.abrechnungsposten.findMany({ where: { abrechnungId: nk.id }, orderBy: { reihenfolge: "asc" } });
    expect(posten.map((p) => [p.bezeichnung, p.betragCent, p.umlagefaehig, p.schluessel, p.grundsteuerId, p.reihenfolge])).toEqual([
      ["Wasser", 40_000, true, null, null, 0],
      ["Grundsteuer", 15_082, true, "anteilig 184/366 Tage", gs.id, 1],
    ]);
    expect((await grundsteuerVorschlag(ed, nk.id))?.aktion).toBeNull();

    // nicht zweimal; alte Version → Konflikt
    expect(await fehlerVon(uebernimmGrundsteuer(ed, nk.id, 2))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(uebernimmGrundsteuer(ed, nk.id, 1))).toBeInstanceOf(RegelFehler);
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: nk.id, grundsteuerId: gs.id } })).toBe(1);

    const audit = await db.auditLog.findFirstOrThrow({ where: { objektId: nk.id, aktion: "grundsteuer_uebernehmen" } });
    expect(audit.details).toMatchObject({ grundsteuerId: gs.id, jahr: 2024, betragCent: 15_082 });
  });

  it("Grundsteuer geändert → aktualisieren; Herkunft bleibt beim Bearbeiten der Abrechnung; gelöschte Grundsteuer → Posten bleibt ohne Herkunft", async () => {
    const ed = n.editor.sitzung;
    const { nk, gs, mv } = await bestand();
    await uebernimmGrundsteuer(ed, nk.id, 1);
    await aendereGrundsteuer(ed, gs.id, 1, { jahr: "2024", betrag: "366" });
    const v = await grundsteuerVorschlag(ed, nk.id);
    expect(v).toMatchObject({ aktion: "aktualisieren", posten: { betragCent: 15_082 }, anteil: { betragCent: 18_400 } });
    expect(await fehlerVon(uebernimmGrundsteuer(ed, nk.id, 1))).toBeInstanceOf(KonfliktFehler);
    const a = await uebernimmGrundsteuer(ed, nk.id, 2);
    expect(a).toMatchObject({ version: 3, umlagefaehigCent: 58_400, ergebnisCent: 58_400 - 90_000 });
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: nk.id } })).toBe(2);
    expect((await db.auditLog.findFirstOrThrow({ where: { objektId: nk.id, aktion: "grundsteuer_aktualisieren" } })).details).toMatchObject({
      betragCent: 18_400,
      vorherCent: 15_082,
    });

    // Bearbeiten der Abrechnung (Posten mit Id) lässt die Herkunft stehen
    const voll = await holeAbrechnung(ed, nk.id);
    await aendereAbrechnung(ed, nk.id, voll.version, {
      art: "NEBENKOSTEN",
      jahr: 2024,
      mietverhaeltnisId: mv.id,
      zeitraumVon: "2024-07-01",
      zeitraumBis: "2024-12-31",
      posten: voll.posten.map((p) => ({ id: p.id, bezeichnung: p.bezeichnung, betrag: String(p.betragCent / 100).replace(".", ","), umlagefaehig: "ja" })),
    });
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: nk.id, grundsteuerId: gs.id } })).toBe(1);
    expect((await holeAbrechnung(ed, nk.id)).posten.find((p) => p.grundsteuerId)?.grundsteuer).toEqual({ jahr: 2024 });

    await loescheGrundsteuer(ed, gs.id);
    expect(await db.abrechnungsposten.findFirst({ where: { abrechnungId: nk.id, bezeichnung: "Grundsteuer" } })).toMatchObject({ grundsteuerId: null });
    expect(await grundsteuerVorschlag(ed, nk.id)).toBeNull();
  });

  it("ganzes Jahr = voller Betrag, Schlüssel direkt; nur NEBENKOSTEN; ohne Grundsteuer kein Vorschlag", async () => {
    const ed = n.editor.sitzung;
    const { wohnung, mv } = await bestand();
    await legeGrundsteuerAn(ed, { wohnungId: wohnung.id, jahr: "2025", betrag: "300" });
    const voll = await legeAbrechnungAn(ed, wohnung.id, { art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: mv.id });
    expect((await grundsteuerVorschlag(ed, voll.id))?.anteil).toMatchObject({ betragCent: 30_000, voll: true, schluessel: "direkt" });
    const a = await uebernimmGrundsteuer(ed, voll.id, 1);
    expect(a).toMatchObject({ gesamtCent: 30_000, umlagefaehigCent: 30_000, vorauszahlungenCent: 180_000, ergebnisCent: 30_000 - 180_000 });

    const hg = await legeAbrechnungAn(ed, wohnung.id, { art: "HAUSGELD", jahr: 2024 });
    expect(await grundsteuerVorschlag(ed, hg.id)).toBeNull();
    const e = await fehlerVon(uebernimmGrundsteuer(ed, hg.id, 1));
    expect(e).toBeInstanceOf(RegelFehler);
    expect((e as Error).message).toMatch(/nur in eine Nebenkostenabrechnung/);
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: hg.id } })).toBe(0);

    const ohne = await legeAbrechnungAn(ed, wohnung.id, { art: "NEBENKOSTEN", jahr: 2026, mietverhaeltnisId: mv.id });
    expect(await grundsteuerVorschlag(ed, ohne.id)).toBeNull();
    expect(await fehlerVon(uebernimmGrundsteuer(ed, ohne.id, 1))).toBeInstanceOf(RegelFehler);
  });

  it("von Hand angelegter Posten „Grundsteuer“: verknüpfen statt verdoppeln, Betrag angeglichen, Bezeichnung bleibt", async () => {
    const ed = n.editor.sitzung;
    const { wohnung, mv } = await bestand();
    const gs = await legeGrundsteuerAn(ed, { wohnungId: wohnung.id, jahr: "2025", betrag: "312,40" });
    const nk = await legeAbrechnungAn(ed, wohnung.id, {
      art: "NEBENKOSTEN",
      jahr: 2025,
      mietverhaeltnisId: mv.id,
      posten: [
        { bezeichnung: "Wasser", betrag: "400", umlagefaehig: "ja" },
        { bezeichnung: "  laufende GRUNDSTEUER ", betrag: "300", umlagefaehig: "ja" },
      ],
    });
    const hand = await db.abrechnungsposten.findFirstOrThrow({ where: { abrechnungId: nk.id, betragCent: 30_000 } });
    expect(await grundsteuerVorschlag(ed, nk.id)).toMatchObject({
      grundsteuerId: gs.id,
      aktion: "verknuepfen",
      posten: { id: hand.id, betragCent: 30_000, bezeichnung: "laufende GRUNDSTEUER" },
      anteil: { betragCent: 31_240 },
    });

    const a = await uebernimmGrundsteuer(ed, nk.id, 1);
    expect(a).toMatchObject({ version: 2, gesamtCent: 71_240, umlagefaehigCent: 71_240 });
    const posten = await db.abrechnungsposten.findMany({ where: { abrechnungId: nk.id }, orderBy: { reihenfolge: "asc" } });
    expect(posten.map((p) => [p.id, p.bezeichnung, p.betragCent, p.grundsteuerId])).toEqual([
      [posten[0]!.id, "Wasser", 40_000, null],
      [hand.id, "laufende GRUNDSTEUER", 31_240, gs.id],
    ]);
    expect((await grundsteuerVorschlag(ed, nk.id))?.aktion).toBeNull();
    expect((await db.auditLog.findFirstOrThrow({ where: { objektId: nk.id, aktion: "grundsteuer_verknuepfen" } })).details).toMatchObject({
      betragCent: 31_240,
      vorherCent: 30_000,
    });
  });

  it("Rechte: Betrachter und Mieter übernehmen nicht, Schreib-Key schon; Mieter-Sicht zeigt den Posten ohne Herkunft", async () => {
    const ed = n.editor.sitzung;
    const { nk, mv } = await bestand();
    expect(await fehlerVon(uebernimmGrundsteuer(n.viewer.sitzung, nk.id, 1))).toBeInstanceOf(VerbotenFehler);
    const mieter = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mv.id } });
    const { akteur: m } = await zugangFuer(n.admin.sitzung, mieter.id);
    expect(await fehlerVon(uebernimmGrundsteuer(m, nk.id, 1))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(grundsteuerVorschlag(m, nk.id))).toBeInstanceOf(VerbotenFehler);
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: nk.id } })).toBe(1);

    await uebernimmGrundsteuer(adminKey, nk.id, 1);
    await setzeAbrechnungsStatus(ed, nk.id, 2, { status: "VERSENDET" });
    const sicht = await holeMeineAbrechnung(m, mv.id, nk.id);
    expect(sicht.posten.map((p) => [p.bezeichnung, p.betragCent, p.schluessel])).toEqual([
      ["Wasser", 40_000, null],
      ["Grundsteuer", 15_082, "anteilig 184/366 Tage"],
    ]);
    const json = JSON.stringify(sicht);
    expect(json).not.toContain("grundsteuer");
    expect(json).not.toContain("dokumentId");
  });
});
