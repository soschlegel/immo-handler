// Datenbank-Tests der Dienste Darlehen und Grundsteuer gegen DATABASE_URL_TEST (vor jedem Test geleert).

import { describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { aendereDarlehen, holeDarlehen, legeDarlehenAn, listeDarlehen, loescheDarlehen } from "./darlehen";
import { finanzBestand } from "./finanz-test-hilfe";
import { MELDUNG_FINANZ_ORT } from "./finanz-ort";
import {
  aendereGrundsteuer,
  holeGrundsteuer,
  legeGrundsteuerAn,
  listeGrundsteuer,
  loescheGrundsteuer,
  MELDUNG_GRUNDSTEUER_DOPPELT,
} from "./grundsteuer";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { loescheWohnobjekt } from "./wohnobjekte";
import { loescheWohnung } from "./wohnungen";

const editorKey = akteur("EDITOR", "key");

describe.skipIf(!hatTestDatenbank)("Darlehen-Dienst (Datenbank)", () => {
  mitLeererDatenbank();

  it("legt an (Wohnung und Objekt), listet, liest, ändert mit Version; Konflikt → 409", async () => {
    const { objekt, wohnungA } = await finanzBestand(editor);
    const d = await legeDarlehenAn(editor, {
      ort: `wohnung:${wohnungA.id}`,
      bank: "Sparkasse",
      darlehensnummer: "4711",
      betrag: "200.000",
      zinssatz: "3,25",
      zinsbindungBis: "2030-06-30",
      rate: "950",
      beginn: "2020-07-01",
      restschuld: "150.000,50",
      restschuldStand: "2025-12-31",
    });
    expect(d).toMatchObject({
      version: 1,
      wohnungId: wohnungA.id,
      wohnobjektId: null,
      betragCent: 20_000_000,
      rateCent: 95_000,
      restschuldCent: 15_000_050,
    });
    expect(d.zinssatzProzent?.toString()).toBe("3.25");
    const amObjekt = await legeDarlehenAn(editorKey, { wohnobjektId: objekt.id, bank: "Bausparkasse", betrag: "50000" });
    expect(amObjekt).toMatchObject({ wohnobjektId: objekt.id, wohnungId: null });

    expect((await listeDarlehen(viewer)).map((x) => x.bank)).toEqual(["Bausparkasse", "Sparkasse"]);
    expect((await listeDarlehen(viewer, { ort: { art: "wohnung", id: wohnungA.id } })).map((x) => x.id)).toEqual([d.id]);
    expect((await listeDarlehen(viewer, { ort: { art: "wohnobjekt", id: objekt.id } })).map((x) => x.id)).toEqual([amObjekt.id]);
    expect((await holeDarlehen(viewer, d.id)).wohnung?.bezeichnung).toBe("WE 1");

    const neu = await aendereDarlehen(editor, d.id, 1, { bank: "Sparkasse Berlin", betrag: "200000", wohnobjektId: objekt.id });
    expect(neu).toMatchObject({ version: 2, bank: "Sparkasse Berlin", rateCent: null, wohnungId: wohnungA.id, wohnobjektId: null });
    await expect(aendereDarlehen(editor, d.id, 1, { bank: "X", betrag: "1" })).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(aendereDarlehen(editor, "gibt-es-nicht", 1, { bank: "X", betrag: "1" })).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("Eingaben: genau ein Ort, Pflichtfelder, Betrag > 0, Zinssatz, Ende nach Beginn; CHECK in der Datenbank", async () => {
    const { objekt, wohnungA } = await finanzBestand(editor);
    for (const ort of [{}, { wohnobjektId: objekt.id, wohnungId: wohnungA.id }, { ort: `wohnung:${wohnungA.id}`, wohnungId: wohnungA.id }, { ort: "keller:1" }]) {
      const e = await legeDarlehenAn(editor, { ...ort, bank: "B", betrag: "1" }).catch((x) => x);
      expect(e).toBeInstanceOf(EingabeFehler);
      expect(e.feldFehler.ort).toBe(MELDUNG_FINANZ_ORT);
    }
    await expect(legeDarlehenAn(editor, { wohnungId: "gibt-es-nicht", bank: "B", betrag: "1" })).rejects.toBeInstanceOf(NichtGefundenFehler);
    const e = await legeDarlehenAn(editor, {
      wohnungId: wohnungA.id,
      betrag: "0",
      zinssatz: "100",
      beginn: "2025-01-01",
      ende: "2024-01-01",
    }).catch((x) => x);
    expect(Object.keys(e.feldFehler).sort()).toEqual(["bank", "betrag", "zinssatz"]);
    const e2 = await legeDarlehenAn(editor, { wohnungId: wohnungA.id, bank: "B", betrag: "1", beginn: "2025-01-01", ende: "2024-01-01" }).catch((x) => x);
    expect(e2.feldFehler).toEqual({ ende: "Das Ende darf nicht vor dem Beginn liegen." });
    await expect(
      db.darlehen.create({ data: { bank: "B", betragCent: 1, wohnobjektId: objekt.id, wohnungId: wohnungA.id } }),
    ).rejects.toThrow(/Darlehen_genau_ein_ort|check/i);
    await expect(db.darlehen.create({ data: { bank: "B", betragCent: 0, wohnungId: wohnungA.id } })).rejects.toThrow(/check|betrag/i);
    expect(await db.darlehen.count()).toBe(0);
  });

  it("Rechte, Löschen als Unterangabe, Löschsperre, AuditLog", async () => {
    const { objekt, wohnungA } = await finanzBestand(editor);
    const daten = { wohnungId: wohnungA.id, bank: "B", betrag: "1000" };
    await expect(legeDarlehenAn(viewer, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeDarlehenAn(akteur("VIEWER", "key"), daten)).rejects.toBeInstanceOf(VerbotenFehler);
    const d = await legeDarlehenAn(editorKey, daten);
    await expect(aendereDarlehen(viewer, d.id, 1, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheDarlehen(viewer, d.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheDarlehen(adminKey, d.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheDarlehen(editorKey, d.id)).rejects.toBeInstanceOf(VerbotenFehler);

    const o = await legeDarlehenAn(editor, { wohnobjektId: objekt.id, bank: "C", betrag: "1" });
    expect((await loescheWohnung(admin, wohnungA.id).catch((x) => x)).message).toMatch(/1 Mietverhältnis und 1 Darlehen/);
    expect((await loescheWohnobjekt(admin, objekt.id).catch((x) => x)).message).toMatch(/2 Einheiten und 1 Darlehen/);
    await expect(loescheWohnobjekt(admin, objekt.id)).rejects.toBeInstanceOf(RegelFehler);

    await aendereDarlehen(editor, d.id, 1, { ...daten, bank: "B2" });
    expect(await loescheDarlehen(editor, d.id)).toEqual({ art: "wohnung", id: wohnungA.id });
    expect(await loescheDarlehen(editor, o.id)).toEqual({ art: "wohnobjekt", id: objekt.id });
    const audit = await db.auditLog.findMany({ where: { objektArt: "Darlehen", objektId: d.id }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => [a.aktion, a.kanal])).toEqual([
      ["anlegen", "KEY"],
      ["aendern", "WEB"],
      ["loeschen", "WEB"],
    ]);
    expect(audit[0].details).toMatchObject({ wohnungId: wohnungA.id, bank: "B", betragCent: 100000 });
    expect(await db.darlehen.count()).toBe(0);
  });
});

describe.skipIf(!hatTestDatenbank)("Grundsteuer-Dienst (Datenbank)", () => {
  mitLeererDatenbank();

  it("legt an, listet, ändert; eindeutig je Wohnung und Jahr (beim Anlegen und Ändern)", async () => {
    const { wohnungA, wohnungB } = await finanzBestand(editor);
    const g24 = await legeGrundsteuerAn(editor, { wohnungId: wohnungA.id, jahr: "2024", betrag: "312,40", aktenzeichen: "AZ 1" });
    const g25 = await legeGrundsteuerAn(editorKey, { wohnungId: wohnungA.id, jahr: "2025", betrag: "320" });
    await legeGrundsteuerAn(editor, { wohnungId: wohnungB.id, jahr: "2025", betrag: "100" });
    expect(g24).toMatchObject({ jahr: 2024, betragCent: 31240, aktenzeichen: "AZ 1", version: 1 });

    const e = await legeGrundsteuerAn(editor, { wohnungId: wohnungA.id, jahr: "2025", betrag: "1" }).catch((x) => x);
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(e.feldFehler.jahr).toBe(MELDUNG_GRUNDSTEUER_DOPPELT);
    const e2 = await aendereGrundsteuer(editor, g24.id, 1, { jahr: "2025", betrag: "1" }).catch((x) => x);
    expect(e2.feldFehler.jahr).toBe(MELDUNG_GRUNDSTEUER_DOPPELT);

    expect((await listeGrundsteuer(viewer)).map((g) => [g.jahr, g.wohnung.bezeichnung])).toEqual([
      [2025, "WE 1"],
      [2025, "WE 2"],
      [2024, "WE 1"],
    ]);
    expect((await listeGrundsteuer(viewer, { wohnungId: wohnungA.id, jahr: 2025 })).map((g) => g.id)).toEqual([g25.id]);
    await expect(listeGrundsteuer(viewer, { wohnungId: "gibt-es-nicht" })).rejects.toBeInstanceOf(NichtGefundenFehler);

    const neu = await aendereGrundsteuer(editor, g24.id, 1, { jahr: "2023", betrag: "300", wohnungId: wohnungB.id });
    expect(neu).toMatchObject({ jahr: 2023, betragCent: 30000, aktenzeichen: null, wohnungId: wohnungA.id, version: 2 });
    await expect(aendereGrundsteuer(editor, g24.id, 1, { jahr: "2023", betrag: "1" })).rejects.toBeInstanceOf(KonfliktFehler);
    expect((await holeGrundsteuer(viewer, g24.id)).betragCent).toBe(30000);
  });

  it("Eingaben, Rechte, Löschen, Löschsperre der Wohnung, AuditLog", async () => {
    const { wohnungA, wohnungB } = await finanzBestand(editor);
    const e = await legeGrundsteuerAn(editor, { jahr: "25", betrag: "0" }).catch((x) => x);
    expect(e.feldFehler).toEqual({ wohnungId: "Bitte eine Wohnung wählen." });
    const e2 = await legeGrundsteuerAn(editor, { wohnungId: wohnungA.id, jahr: "25", betrag: "0" }).catch((x) => x);
    expect(Object.keys(e2.feldFehler).sort()).toEqual(["betrag", "jahr"]);
    await expect(legeGrundsteuerAn(editor, { wohnungId: "gibt-es-nicht", jahr: "2025", betrag: "1" })).rejects.toBeInstanceOf(NichtGefundenFehler);

    const daten = { wohnungId: wohnungB.id, jahr: "2025", betrag: "100" };
    await expect(legeGrundsteuerAn(viewer, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    const g = await legeGrundsteuerAn(editor, daten);
    await expect(aendereGrundsteuer(viewer, g.id, 1, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheGrundsteuer(adminKey, g.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheGrundsteuer(viewer, g.id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect((await loescheWohnung(admin, wohnungB.id).catch((x) => x)).message).toBe(
      "Die Wohnung kann nicht gelöscht werden: Es hängt noch 1 Grundsteuer-Eintrag daran.",
    );
    expect(await loescheGrundsteuer(editor, g.id)).toEqual({ wohnungId: wohnungB.id });
    await loescheWohnung(admin, wohnungB.id);
    const audit = await db.auditLog.findMany({ where: { objektArt: "Grundsteuer" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => a.aktion)).toEqual(["anlegen", "loeschen"]);
    expect(audit[0].details).toMatchObject({ wohnungId: wohnungB.id, jahr: 2025, betragCent: 10000 });
  });
});
