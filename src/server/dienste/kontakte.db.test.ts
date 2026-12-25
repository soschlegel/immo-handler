// Datenbank-Tests des Kontakte-Dienstes gegen DATABASE_URL_TEST (vor jedem Test geleert).

import { describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { aendereKontakt, holeKontakt, legeKontaktAn, listeKontakte, loescheKontakt, MELDUNG_ORT } from "./kontakte";
import { holeMietverhaeltnis, legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { holeWohnobjekt, legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const editorKey = akteur("EDITOR", "key");

async function bestand() {
  const objekt = await legeWohnobjektAn(editor, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2020-01-01", kaltmiete: "850", mieter: mieterEingabe });
  return { objekt, wohnung, mv };
}

describe.skipIf(!hatTestDatenbank)("Kontakte-Dienst (Datenbank)", () => {
  mitLeererDatenbank();

  it("legt an, listet sortiert, liest, ändert mit Version; Konflikt → 409", async () => {
    const { objekt, mv } = await bestand();
    const hm = await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "Klaus Kehr", telefon: "0170 1" });
    await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "VERWALTUNGSBEIRAT", name: "Bea Beirat", bezeichnung: "Vorsitzende" });
    await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "WEG_VERWALTUNG", firma: "WEG-Verwaltung GmbH", email: "weg@example.com" });
    await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "Anna Abel" });
    const buerge = await legeKontaktAn(editorKey, { mietverhaeltnisId: mv.id, rolle: "BUERGE", name: "Bernd Bürge" });
    expect(hm).toMatchObject({ version: 1, wohnobjektId: objekt.id, mietverhaeltnisId: null, email: null });
    expect(buerge).toMatchObject({ mietverhaeltnisId: mv.id, wohnobjektId: null });

    const liste = await listeKontakte(viewer, { art: "wohnobjekt", id: objekt.id });
    expect(liste.map((k) => [k.rolle, k.name || k.firma])).toEqual([
      ["WEG_VERWALTUNG", "WEG-Verwaltung GmbH"],
      ["HAUSMEISTER", "Anna Abel"],
      ["HAUSMEISTER", "Klaus Kehr"],
      ["VERWALTUNGSBEIRAT", "Bea Beirat"],
    ]);
    expect((await listeKontakte(viewer, { art: "mietverhaeltnis", id: mv.id })).map((k) => k.name)).toEqual(["Bernd Bürge"]);
    // Detailseiten liefern die Kontakte mit, ebenso sortiert
    expect((await holeWohnobjekt(viewer, objekt.id)).kontakte.map((k) => k.rolle)).toEqual(liste.map((k) => k.rolle));
    expect((await holeMietverhaeltnis(viewer, mv.id)).kontakte.map((k) => k.name)).toEqual(["Bernd Bürge"]);

    const neu = await aendereKontakt(editor, hm.id, 1, { rolle: "HAUSMEISTER", name: "Klaus Kehr", mobil: "0151 2" });
    expect(neu).toMatchObject({ version: 2, mobil: "0151 2", telefon: null });
    const konflikt = await aendereKontakt(editor, hm.id, 1, { rolle: "HAUSMEISTER", name: "X" }).catch((e) => e);
    expect(konflikt).toBeInstanceOf(KonfliktFehler);
    expect((await holeKontakt(viewer, hm.id)).name).toBe("Klaus Kehr");
    await expect(aendereKontakt(editor, "gibt-es-nicht", 1, { rolle: "SONSTIGE", name: "X" })).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(holeKontakt(viewer, "gibt-es-nicht")).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("Ort: keiner, beide, ungültig → Feldfehler; unbekannter Ort → 404; CHECK in der Datenbank", async () => {
    const { objekt, mv } = await bestand();
    for (const ort of [{}, { wohnobjektId: objekt.id, mietverhaeltnisId: mv.id }, { wohnobjektId: "a b" }, { wohnobjektId: 5 }, { wohnobjektIds: [] }, { wohnobjektIds: [objekt.id], wohnobjektId: objekt.id }, { ort: "wohnung:x" }, { ort: "allgemein", wohnobjektId: objekt.id }]) {
      const e = await legeKontaktAn(editor, { ...ort, rolle: "SONSTIGE", name: "X" }).catch((x) => x);
      expect(e).toBeInstanceOf(EingabeFehler);
      expect(e.feldFehler.ort).toBe(MELDUNG_ORT);
    }
    await expect(legeKontaktAn(editor, { wohnobjektId: "gibt-es-nicht", rolle: "SONSTIGE", name: "X" })).rejects.toBeInstanceOf(
      NichtGefundenFehler,
    );
    await expect(listeKontakte(viewer, { art: "mietverhaeltnis", id: "gibt-es-nicht" })).rejects.toBeInstanceOf(NichtGefundenFehler);
    // Die Datenbank selbst lehnt beide Orte zugleich ab
    await expect(
      db.kontakt.create({ data: { rolle: "SONSTIGE", name: "X", altWohnobjektId: objekt.id, mietverhaeltnisId: mv.id } }),
    ).rejects.toThrow(/Kontakt_hoechstens_ein_ort|check/i);
    expect(await db.kontakt.count()).toBe(0);
  });

  it("unerlaubte Rolle am Ort → Feldfehler rolle, beim Anlegen und Ändern", async () => {
    const { objekt, mv } = await bestand();
    const e1 = await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "BUERGE", name: "X" }).catch((e) => e);
    expect(e1).toBeInstanceOf(EingabeFehler);
    expect(e1.feldFehler.rolle).toMatch(/„Bürge“ ist am Wohnobjekt nicht vorgesehen/);
    const e2 = await legeKontaktAn(editor, { mietverhaeltnisId: mv.id, rolle: "HAUSMEISTER", name: "X" }).catch((e) => e);
    expect(e2.feldFehler.rolle).toMatch(/am Mietverhältnis nicht vorgesehen/);
    const k = await legeKontaktAn(editor, { mietverhaeltnisId: mv.id, rolle: "SONSTIGE", name: "X" });
    const e3 = await aendereKontakt(editor, k.id, 1, { rolle: "WEG_VERWALTUNG", name: "X" }).catch((e) => e);
    expect(e3.feldFehler.rolle).toMatch(/nicht vorgesehen/);
    expect((await holeKontakt(viewer, k.id)).rolle).toBe("SONSTIGE");
  });

  it("Umhängen über Ändern ist nicht möglich: Ortsangaben werden nicht beachtet", async () => {
    const { objekt, mv } = await bestand();
    const k = await legeKontaktAn(editor, { mietverhaeltnisId: mv.id, rolle: "SONSTIGE", name: "X" });
    const neu = await aendereKontakt(editor, k.id, 1, { rolle: "SONSTIGE", name: "Y", wohnobjektId: objekt.id, mietverhaeltnisId: null });
    expect(neu).toMatchObject({ name: "Y", wohnobjektId: null, mietverhaeltnisId: mv.id });
  });

  it("Rechte: VIEWER schreibt nicht; EDITOR löscht über Sitzung; Key-Akteure löschen nie", async () => {
    const { objekt } = await bestand();
    const daten = { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "X" };
    await expect(legeKontaktAn(viewer, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    const k = await legeKontaktAn(editor, daten);
    await expect(aendereKontakt(viewer, k.id, 1, daten)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheKontakt(viewer, k.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheKontakt(adminKey, k.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheKontakt(editorKey, k.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeKontaktAn(akteur("VIEWER", "key"), daten)).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await db.kontakt.count()).toBe(1);
    expect(await loescheKontakt(editor, k.id)).toEqual({ art: "wohnobjekt", id: objekt.id });
    expect(await db.kontakt.count()).toBe(0);
    await expect(loescheKontakt(editor, k.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("Löschsperre: Wohnobjekt und Mietverhältnis mit Kontakten lassen sich nicht löschen", async () => {
    const { objekt, wohnung, mv } = await bestand();
    const kmv = await legeKontaktAn(editor, { mietverhaeltnisId: mv.id, rolle: "BUERGE", name: "B" });
    await legeKontaktAn(editor, { mietverhaeltnisId: mv.id, rolle: "BETREUER", name: "C" });
    const e1 = await loescheMietverhaeltnis(admin, mv.id).catch((e) => e);
    expect(e1).toBeInstanceOf(RegelFehler);
    expect(e1.message).toBe("Das Mietverhältnis kann nicht gelöscht werden: Es hängen noch 2 Kontakte daran.");
    await loescheKontakt(editor, kmv.id);
    expect((await loescheMietverhaeltnis(admin, mv.id).catch((e) => e)).message).toMatch(/Es hängt noch 1 Kontakt daran/);

    const kwo = await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "H" });
    const e2 = await loescheWohnobjekt(admin, objekt.id).catch((e) => e);
    expect(e2).toBeInstanceOf(RegelFehler);
    expect(e2.message).toMatch(/1 Einheit und 1 Kontakt/);
    expect(await db.kontakt.count()).toBe(2);
    expect(wohnung.id).toBeTruthy();
    await loescheKontakt(admin, kwo.id);
    expect(await db.kontakt.count()).toBe(1);
  });

  it("AuditLog bei Anlegen, Ändern und Löschen mit Kanal und Ort", async () => {
    const { objekt } = await bestand();
    const k = await legeKontaktAn(editorKey, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "X" });
    await aendereKontakt(editor, k.id, 1, { rolle: "HANDWERKER", name: "X" });
    await loescheKontakt(editor, k.id);
    const audit = await db.auditLog.findMany({ where: { objektArt: "Kontakt", objektId: k.id }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => [a.aktion, a.kanal, a.nutzerId])).toEqual([
      ["anlegen", "KEY", "nutzer-editor"],
      ["aendern", "WEB", "nutzer-editor"],
      ["loeschen", "WEB", "nutzer-editor"],
    ]);
    expect(audit[0].details).toMatchObject({ wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "X" });
    expect(audit[1].details).toMatchObject({ rolle: "HANDWERKER" });
    // Abgelehnte Schreibversuche hinterlassen nichts
    await legeKontaktAn(viewer, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "X" }).catch(() => null);
    expect(await db.auditLog.count({ where: { objektArt: "Kontakt" } })).toBe(3);
  });
});
