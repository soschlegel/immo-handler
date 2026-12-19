// Verträge gegen DATABASE_URL_TEST: Anlegen (mit und ohne Ort), Ändern mit Versionskonflikt, Ort fest, Beleg nur des
// Orts, Stand (Kündigung bis, handeln), Filter mit Summe, Rechte, Löschsperren, AuditLog.

import { afterEach, describe, expect, it, vi } from "vitest";
import { datumZuEingabe, heute as heuteBerechnen, plusTage } from "@/lib/datum";
import { plusMonate } from "@/lib/vertraege";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { finanzBestand, testDokument } from "./finanz-test-hilfe";
import { adminKey, admin, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { aendereVertrag, holeVertrag, legeVertragAn, leseVertragsFilter, listeVertraege, loescheVertrag } from "./vertraege";
import { legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn, loescheWohnung } from "./wohnungen";

async function fehlerVon(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

/** Fester „heute“-Tag für Fristen-Tests: Rechnungen vom echten Datum aus weichen an Monatsenden ab (z. B. 29.11. + 3 Monate
 * = 28.02., zurück = 30.11.). Nur `Date` wird ersetzt, Zeitgeber laufen normal (Datenbank-Zugriffe). */
const FESTES_HEUTE = new Date("2026-03-02T10:00:00Z");

function festesDatum() {
  vi.useFakeTimers({ toFake: ["Date"], now: FESTES_HEUTE });
}

/** Ende so, dass der Kündigungstermin (Frist 3 Monate) in `tage` Tagen liegt. */
function endeFuerTermin(tage: number): string {
  return datumZuEingabe(plusMonate(plusTage(heuteBerechnen(), tage), 3));
}

describe.skipIf(!hatTestDatenbank)("Verträge (Datenbank)", () => {
  mitLeererDatenbank();
  afterEach(() => {
    vi.useRealTimers();
  });

  it("anlegen an Wohnung, am Objekt und übergreifend; ändern mit Version; Ort fest; AuditLog", async () => {
    const { objekt, wohnungA } = await finanzBestand(editor);
    const v = await legeVertragAn(editor, {
      ort: `wohnung:${wohnungA.id}`,
      kategorie: "VERSORGUNG",
      name: "Strom Allgemein",
      anbieter: "Stadtwerke",
      jahreskosten: "480",
      kuendigungsfristMonate: "1",
      umlagefaehig: "ja",
    });
    expect(v).toMatchObject({ wohnungId: wohnungA.id, wohnobjektId: null, jahreskostenCent: 48_000, kuendigungsfristMonate: 1, umlagefaehig: true, version: 1 });
    const obj = await legeVertragAn(editor, { wohnobjektId: objekt.id, kategorie: "VERSICHERUNG", name: "Wohngebäude" });
    expect(obj).toMatchObject({ wohnobjektId: objekt.id, umlagefaehig: false });
    const ueber = await legeVertragAn(editor, { kategorie: "SONSTIGE", name: "Rechtsschutz", ort: "" });
    expect(ueber).toMatchObject({ wohnobjektId: null, wohnungId: null });

    const neu = await aendereVertrag(editor, v.id, 1, { kategorie: "VERSORGUNG", name: "Strom", wohnobjektId: objekt.id, umlagefaehig: "nein" });
    expect(neu).toMatchObject({ name: "Strom", wohnungId: wohnungA.id, jahreskostenCent: null, umlagefaehig: false, version: 2 });
    expect(await fehlerVon(aendereVertrag(editor, v.id, 1, { kategorie: "VERSORGUNG", name: "X" }))).toBeInstanceOf(KonfliktFehler);

    const feld = async (e: Record<string, unknown>) => Object.keys(((await fehlerVon(legeVertragAn(editor, e))) as EingabeFehler).feldFehler).sort();
    expect(await feld({ kategorie: "AUTO", name: "" })).toEqual(["kategorie", "name"]);
    expect(await feld({ kategorie: "WARTUNG", name: "X", beginn: "2026-05-01", ende: "2026-04-30" })).toEqual(["ende"]);
    expect(await feld({ kategorie: "WARTUNG", name: "X", verlaengerungMonate: "12" })).toEqual(["ende"]);
    expect(await feld({ kategorie: "WARTUNG", name: "X", kuendigungsfristMonate: "-1", verlaengerungMonate: "0", jahreskosten: "abc" })).toEqual([
      "jahreskosten",
      "kuendigungsfristMonate",
      "verlaengerungMonate",
    ]);
    expect(await feld({ kategorie: "WARTUNG", name: "X", wohnobjektId: objekt.id, wohnungId: wohnungA.id })).toEqual(["ort"]);
    await expect(db.vertrag.create({ data: { kategorie: "WARTUNG", name: "x", wohnobjektId: objekt.id, wohnungId: wohnungA.id } })).rejects.toThrow();

    const audit = await db.auditLog.findMany({ where: { objektArt: "Vertrag", objektId: v.id }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((x) => x.aktion)).toEqual(["anlegen", "aendern"]);
  });

  it("Beleg: am Ort nur Dokumente des Orts (Wohnung auch Mietverhältnis und Abrechnung), ohne Ort jedes; gelöschter Beleg bleibt leer", async () => {
    const { objekt, wohnungA, wohnungB, mvA } = await finanzBestand(editor);
    const belegA = await testDokument({ mietverhaeltnisId: mvA.id }, "Police A");
    const belegB = await testDokument({ wohnungId: wohnungB.id }, "Police B");
    const belegObjekt = await testDokument({ wohnobjektId: objekt.id }, "Police Objekt");
    const basis = { kategorie: "VERSICHERUNG", name: "V" };
    const fremd = async (e: Record<string, unknown>) => ((await fehlerVon(legeVertragAn(editor, { ...basis, ...e }))) as EingabeFehler).feldFehler;
    expect(await fremd({ wohnungId: wohnungA.id, dokumentId: belegB.id })).toEqual({ dokumentId: expect.stringMatching(/gehört nicht zu diesem Ort/) });
    expect(await fremd({ wohnungId: wohnungA.id, dokumentId: belegObjekt.id })).toHaveProperty("dokumentId");
    expect(await fremd({ wohnobjektId: objekt.id, dokumentId: belegA.id })).toHaveProperty("dokumentId");
    expect(await fremd({ dokumentId: "gibtsnicht" })).toHaveProperty("dokumentId");
    const v = await legeVertragAn(editor, { ...basis, wohnungId: wohnungA.id, dokumentId: belegA.id });
    expect(v.dokumentId).toBe(belegA.id);
    expect((await fehlerVon(aendereVertrag(editor, v.id, 1, { ...basis, dokumentId: belegB.id }))) as EingabeFehler).toBeInstanceOf(EingabeFehler);
    const ueber = await legeVertragAn(editor, { ...basis, dokumentId: belegB.id });
    expect(ueber.dokumentId).toBe(belegB.id);
    await db.dokument.delete({ where: { id: belegA.id } });
    expect((await holeVertrag(viewer, v.id)).dokumentId).toBeNull();
  });

  it("Stand und Filter: Kündigung bis in 60 Tagen, Summe der Jahreskosten, Kategorie, Ort, ohne Ort, handeln", async () => {
    festesDatum();
    expect(datumZuEingabe(heuteBerechnen())).toBe("2026-03-02");
    const { objekt, wohnungA } = await finanzBestand(editor);
    const in60 = await legeVertragAn(editor, {
      wohnungId: wohnungA.id,
      kategorie: "WARTUNG",
      name: "Therme",
      ende: endeFuerTermin(60),
      kuendigungsfristMonate: "3",
      jahreskosten: "120,50",
    });
    await legeVertragAn(editor, { wohnobjektId: objekt.id, kategorie: "VERSICHERUNG", name: "Gebäude", ende: endeFuerTermin(120), kuendigungsfristMonate: "3", jahreskosten: "900" });
    await legeVertragAn(editor, { kategorie: "SONSTIGE", name: "Rechtsschutz", ende: endeFuerTermin(10), kuendigungsfristMonate: "3", verlaengerungMonate: "12" });
    await legeVertragAn(editor, { kategorie: "TELEKOMMUNIKATION", name: "Internet" });

    const v = await holeVertrag(viewer, in60.id);
    expect(datumZuEingabe(v.stand.kuendigungBis)).toBe(datumZuEingabe(plusTage(heuteBerechnen(), 60)));
    expect(v.stand.handeln).toBe(true);

    const alle = await listeVertraege(viewer);
    expect(alle.gesamt).toBe(4);
    expect(alle.summeJahreskostenCent).toBe(102_050);
    const namen = async (roh: Record<string, unknown>) => (await listeVertraege(viewer, leseVertragsFilter(roh))).eintraege.map((x) => x.name);
    expect(await namen({ handeln: "ja" })).toEqual(["Rechtsschutz", "Therme"]);
    expect(await namen({ handeln: true })).toEqual(["Rechtsschutz", "Therme"]);
    expect(await namen({ kategorie: "VERSICHERUNG" })).toEqual(["Gebäude"]);
    expect(await namen({ wohnung: wohnungA.id })).toEqual(["Therme"]);
    expect(await namen({ ort: `wohnobjekt:${objekt.id}` })).toEqual(["Gebäude"]);
    expect(await namen({ ort: "ohne" })).toEqual(["Internet", "Rechtsschutz"]);
    expect((await listeVertraege(viewer, { kategorie: "WARTUNG" })).summeJahreskostenCent).toBe(12_050);
    const seite = await listeVertraege(viewer, { proSeite: 3, seite: 2 });
    expect([seite.seite, seite.seiten, seite.eintraege.length, seite.summeJahreskostenCent]).toEqual([2, 2, 1, 102_050]);
    for (const roh of [{ kategorie: "AUTO" }, { handeln: "vielleicht" }, { wohnung: wohnungA.id, wohnobjekt: objekt.id }]) {
      expect(() => leseVertragsFilter(roh)).toThrow(EingabeFehler);
    }
  });

  it("Rechte und Löschsperren", async () => {
    const objekt = await legeWohnobjektAn(admin, { name: "H", strasse: "S 1", plz: "12345", ort: "B" });
    const w = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE" });
    const v = await legeVertragAn(admin, { wohnungId: w.id, kategorie: "WARTUNG", name: "T" });
    for (const p of [
      legeVertragAn(viewer, { kategorie: "WARTUNG", name: "X" }),
      aendereVertrag(viewer, v.id, 1, { kategorie: "WARTUNG", name: "X" }),
      loescheVertrag(viewer, v.id),
      loescheVertrag(adminKey, v.id),
    ]) {
      expect(await fehlerVon(p)).toBeInstanceOf(VerbotenFehler);
    }
    const m = akteur("MIETER");
    for (const p of [listeVertraege(m), holeVertrag(m, v.id), legeVertragAn(m, { kategorie: "WARTUNG", name: "X" }), loescheVertrag(m, v.id)]) {
      expect(await fehlerVon(p)).toBeInstanceOf(VerbotenFehler);
    }
    expect((await aendereVertrag(adminKey, v.id, 1, { kategorie: "WARTUNG", name: "Neu" })).name).toBe("Neu");

    const e = await fehlerVon(loescheWohnung(admin, w.id));
    expect(e).toBeInstanceOf(RegelFehler);
    expect((e as Error).message).toMatch(/1 Vertrag/);
    expect(await loescheVertrag(editor, v.id)).toEqual({ art: "wohnung", id: w.id });
    await loescheWohnung(admin, w.id);
    await legeVertragAn(admin, { wohnobjektId: objekt.id, kategorie: "WARTUNG", name: "A" });
    await legeVertragAn(admin, { wohnobjektId: objekt.id, kategorie: "WARTUNG", name: "B" });
    expect(((await fehlerVon(loescheWohnobjekt(admin, objekt.id))) as Error).message).toMatch(/2 Verträge/);
    const ueber = await legeVertragAn(admin, { kategorie: "SONSTIGE", name: "C" });
    expect(await loescheVertrag(admin, ueber.id)).toBeNull();
    expect(await db.auditLog.count({ where: { objektArt: "Vertrag", aktion: "loeschen" } })).toBe(2);
  });
});
