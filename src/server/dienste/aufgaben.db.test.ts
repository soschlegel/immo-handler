// Aufgaben gegen DATABASE_URL_TEST: Anlegen und Ändern mit Versionskonflikt, Ort-Regeln, Bezüge (Mietverhältnis,
// Kontakt, E-Mail), Statuswechsel mit erledigtAm, Rechte, Löschsperren, AuditLog, Filter und Vorlage aus E-Mail.

import { describe, expect, it } from "vitest";
import { heute as heuteBerechnen, plusTage, datumZuEingabe } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import {
  aendereAufgabe,
  aufgabenAuswahl,
  aufgabenVorlageAusEmail,
  holeAufgabe,
  legeAufgabeAn,
  listeAufgaben,
  loescheAufgabe,
  setzeAufgabenStatus,
} from "./aufgaben";
import { leseAufgabenFilter } from "./aufgaben-filter";
import { finanzBestand } from "./finanz-test-hilfe";
import { legeKontaktAn } from "./kontakte";
import { legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { adminKey, admin, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, akteur, viewer } from "./test-hilfe";
import { legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn, loescheWohnung } from "./wohnungen";

const tag = (n: number) => datumZuEingabe(plusTage(heuteBerechnen(), n));

async function testEmail(ort: { wohnungId?: string; mietverhaeltnisId?: string; wohnobjektId?: string } = {}, betreff = "Heizung defekt") {
  return db.email.create({
    data: { gmailId: `g-${Math.random()}`, threadId: "t", von: "a@b.de", an: "c@d.de", betreff, datum: new Date(), text: "x", ...ort },
  });
}

async function fehlerVon(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

describe.skipIf(!hatTestDatenbank)("Aufgaben (Datenbank)", () => {
  mitLeererDatenbank();

  it("anlegen mit Vorgaben, ändern mit Versionskonflikt, Ort fest, AuditLog", async () => {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(editor);
    const a = await legeAufgabeAn(editor, { ort: `wohnung:${wohnungA.id}`, titel: "Rauchmelder prüfen", faelligAm: tag(3) });
    expect(a).toMatchObject({ status: "OFFEN", prioritaet: "MITTEL", wohnungId: wohnungA.id, wohnobjektId: null, erledigtAm: null, version: 1 });

    const b = await aendereAufgabe(editor, a.id, 1, { titel: "Rauchmelder tauschen", prioritaet: "HOCH", wohnungId: wohnungB.id, ort: `wohnobjekt:${objekt.id}` });
    expect(b).toMatchObject({ titel: "Rauchmelder tauschen", prioritaet: "HOCH", status: "OFFEN", wohnungId: wohnungA.id, version: 2, faelligAm: null });
    expect(await fehlerVon(aendereAufgabe(editor, a.id, 1, { titel: "X" }))).toBeInstanceOf(KonfliktFehler);
    expect(await fehlerVon(aendereAufgabe(editor, "gibtsnicht", 1, { titel: "X" }))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(aendereAufgabe(editor, a.id, undefined, { titel: "X" }))).toBeInstanceOf(EingabeFehler);

    const audit = await db.auditLog.findMany({ where: { objektArt: "Aufgabe", objektId: a.id }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((x) => x.aktion)).toEqual(["anlegen", "aendern"]);
  });

  it("Ort-Regeln: genau ein Ort, unbekannter Ort, Mietverhältnis nur der Wohnung, Kontakt nur des Wohnobjekts, E-Mail muss existieren", async () => {
    const { objekt, wohnungA, wohnungB, mvA } = await finanzBestand(editor);
    const mvB = await legeMietverhaeltnisAn(editor, wohnungB.id, { beginn: "2021-01-01", kaltmiete: "700", mieter: mieterEingabe });
    const anderes = await legeWohnobjektAn(editor, { name: "Anderes Haus", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
    const hausmeister = await legeKontaktAn(editor, { rolle: "HAUSMEISTER", name: "Herr Meister", wohnobjektId: objekt.id });
    const fremd = await legeKontaktAn(editor, { rolle: "HAUSMEISTER", name: "Fremd", wohnobjektId: anderes.id });
    const amMv = await legeKontaktAn(editor, { rolle: "BUERGE", name: "Bürge", mietverhaeltnisId: mvA.id });
    const basis = { titel: "T" };

    const feld = async (eingabe: Record<string, unknown>) => {
      const e = await fehlerVon(legeAufgabeAn(editor, { ...basis, ...eingabe }));
      return e instanceof EingabeFehler ? Object.keys(e.feldFehler) : e;
    };
    expect(await feld({})).toEqual(["ort"]);
    expect(await feld({ wohnobjektId: objekt.id, wohnungId: wohnungA.id })).toEqual(["ort"]);
    expect(await fehlerVon(legeAufgabeAn(editor, { ...basis, wohnungId: "gibtsnicht" }))).toBeInstanceOf(NichtGefundenFehler);
    expect(await feld({ wohnungId: wohnungA.id, mietverhaeltnisId: mvB.id })).toEqual(["mietverhaeltnisId"]);
    expect(await feld({ wohnobjektId: objekt.id, mietverhaeltnisId: mvA.id })).toEqual(["mietverhaeltnisId"]);
    expect(await feld({ wohnungId: wohnungA.id, kontaktId: fremd.id })).toEqual(["kontaktId"]);
    expect(await feld({ wohnungId: wohnungA.id, kontaktId: amMv.id })).toEqual(["kontaktId"]);
    expect(await feld({ wohnungId: wohnungA.id, kontaktId: "gibtsnicht" })).toEqual(["kontaktId"]);
    expect(await feld({ wohnungId: wohnungA.id, emailId: "gibtsnicht" })).toEqual(["emailId"]);
    expect(await feld({ wohnungId: wohnungA.id, status: "FERTIG", prioritaet: "SEHR" })).toEqual(["status", "prioritaet"]);
    expect(await db.aufgabe.count()).toBe(0);

    const mail = await testEmail({ wohnungId: wohnungA.id });
    const ok = await legeAufgabeAn(editor, { ...basis, wohnungId: wohnungA.id, mietverhaeltnisId: mvA.id, kontaktId: hausmeister.id, emailId: mail.id });
    expect(ok).toMatchObject({ mietverhaeltnisId: mvA.id, kontaktId: hausmeister.id, emailId: mail.id });
    const amObjekt = await legeAufgabeAn(editor, { ...basis, ort: `wohnobjekt:${objekt.id}`, kontaktId: hausmeister.id });
    expect(amObjekt.wohnobjektId).toBe(objekt.id);
    // Beim Ändern gilt der gespeicherte Ort
    expect(Object.keys(((await fehlerVon(aendereAufgabe(editor, amObjekt.id, 1, { ...basis, kontaktId: fremd.id }))) as EingabeFehler).feldFehler)).toEqual(["kontaktId"]);

    // Datenbank-Prüfung als zweite Linie
    await expect(db.aufgabe.create({ data: { titel: "x" } })).rejects.toThrow();
    await expect(db.aufgabe.create({ data: { titel: "x", wohnobjektId: objekt.id, mietverhaeltnisId: mvA.id } })).rejects.toThrow();

    // Kontakt oder E-Mail gelöscht → Bezug leer, Aufgabe bleibt
    await db.kontakt.delete({ where: { id: hausmeister.id } });
    await db.email.delete({ where: { id: mail.id } });
    expect(await db.aufgabe.findUniqueOrThrow({ where: { id: ok.id } })).toMatchObject({ kontaktId: null, emailId: null });
  });

  it("Statuswechsel setzt und leert erledigtAm, auch beim Ändern; Konflikt mit alter Version", async () => {
    const { wohnungA } = await finanzBestand(editor);
    const a = await legeAufgabeAn(editor, { wohnungId: wohnungA.id, titel: "T" });
    const heute = heuteBerechnen();
    let x = await setzeAufgabenStatus(editor, a.id, 1, { status: "ERLEDIGT" });
    expect(x).toMatchObject({ status: "ERLEDIGT", erledigtAm: heute, version: 2 });
    await db.aufgabe.update({ where: { id: a.id }, data: { erledigtAm: new Date("2026-01-05T00:00:00Z") } });
    x = await aendereAufgabe(editor, a.id, 2, { titel: "T2", status: "ERLEDIGT" });
    expect(x.erledigtAm).toEqual(new Date("2026-01-05T00:00:00Z"));
    x = await setzeAufgabenStatus(editor, a.id, 3, { status: "IN_ARBEIT" });
    expect(x).toMatchObject({ status: "IN_ARBEIT", erledigtAm: null });
    x = await aendereAufgabe(editor, a.id, 4, { titel: "T3", status: "ERLEDIGT" });
    expect(x.erledigtAm).toEqual(heute);
    x = await aendereAufgabe(editor, a.id, 5, { titel: "T4" });
    expect(x).toMatchObject({ status: "ERLEDIGT", erledigtAm: heute });
    expect(await fehlerVon(setzeAufgabenStatus(editor, a.id, 1, { status: "OFFEN" }))).toBeInstanceOf(KonfliktFehler);
    expect(await fehlerVon(setzeAufgabenStatus(editor, a.id, 6, { status: "" }))).toBeInstanceOf(EingabeFehler);
    const erledigtBeimAnlegen = await legeAufgabeAn(editor, { wohnungId: wohnungA.id, titel: "schon erledigt", status: "ERLEDIGT" });
    expect(erledigtBeimAnlegen.erledigtAm).toEqual(heute);
    const audit = await db.auditLog.findMany({ where: { objektId: a.id, aktion: "status" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((e) => e.details)).toEqual([
      { von: "OFFEN", nach: "ERLEDIGT" },
      { von: "ERLEDIGT", nach: "IN_ARBEIT" },
    ]);
  });

  it("Rechte: Betrachter liest, schreibt nicht; Key-Akteur ändert, löscht aber nie; Mieter überall abgelehnt", async () => {
    const { wohnungA } = await finanzBestand(editor);
    const a = await legeAufgabeAn(editor, { wohnungId: wohnungA.id, titel: "T" });
    expect((await listeAufgaben(viewer)).gesamt).toBe(1);
    expect((await holeAufgabe(viewer, a.id)).titel).toBe("T");
    for (const p of [
      legeAufgabeAn(viewer, { wohnungId: wohnungA.id, titel: "X" }),
      aendereAufgabe(viewer, a.id, 1, { titel: "X" }),
      setzeAufgabenStatus(viewer, a.id, 1, { status: "ERLEDIGT" }),
      loescheAufgabe(viewer, a.id),
      loescheAufgabe(adminKey, a.id),
    ]) {
      expect(await fehlerVon(p)).toBeInstanceOf(VerbotenFehler);
    }
    expect((await setzeAufgabenStatus(adminKey, a.id, 1, { status: "WARTET" })).status).toBe("WARTET");
    const m = akteur("MIETER");
    for (const p of [listeAufgaben(m), holeAufgabe(m, a.id), aufgabenAuswahl(m), aufgabenVorlageAusEmail(m, "x"), loescheAufgabe(m, a.id)]) {
      expect(await fehlerVon(p)).toBeInstanceOf(VerbotenFehler);
    }
    expect(await loescheAufgabe(editor, a.id)).toEqual({ art: "wohnung", id: wohnungA.id });
    expect(await db.aufgabe.count()).toBe(0);
    expect((await db.auditLog.findFirstOrThrow({ where: { objektId: a.id, aktion: "loeschen" } })).details).toMatchObject({ titel: "T" });
  });

  it("Löschsperren: Wohnobjekt, Wohnung und Mietverhältnis mit Aufgaben", async () => {
    const objekt = await legeWohnobjektAn(admin, { name: "H", strasse: "S 1", plz: "12345", ort: "B" });
    const w = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE" });
    const mv = await legeMietverhaeltnisAn(admin, w.id, { beginn: "2020-01-01", kaltmiete: "1", mieter: mieterEingabe });
    const amMv = await legeAufgabeAn(admin, { wohnungId: w.id, mietverhaeltnisId: mv.id, titel: "T" });
    const e = await fehlerVon(loescheMietverhaeltnis(admin, mv.id));
    expect(e).toBeInstanceOf(RegelFehler);
    expect((e as Error).message).toMatch(/1 Aufgabe/);
    await loescheAufgabe(admin, amMv.id);
    await db.mieter.deleteMany();
    await loescheMietverhaeltnis(admin, mv.id);
    const amW = await legeAufgabeAn(admin, { wohnungId: w.id, titel: "T" });
    expect(((await fehlerVon(loescheWohnung(admin, w.id))) as Error).message).toMatch(/1 Aufgabe/);
    await loescheAufgabe(admin, amW.id);
    await loescheWohnung(admin, w.id);
    await legeAufgabeAn(admin, { wohnobjektId: objekt.id, titel: "T" });
    await legeAufgabeAn(admin, { wohnobjektId: objekt.id, titel: "T2" });
    expect(((await fehlerVon(loescheWohnobjekt(admin, objekt.id))) as Error).message).toMatch(/2 Aufgaben/);
  });

  it("Filter: Status (auch offen), Priorität, Ort, überfällig, bald fällig; Reihenfolge fälligste zuerst, dann dringendste", async () => {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(editor);
    const lege = (titel: string, x: Record<string, string>) => legeAufgabeAn(editor, { wohnungId: wohnungA.id, titel, ...x });
    await lege("ueberfaellig", { faelligAm: tag(-2), prioritaet: "NIEDRIG" });
    await lege("heute dringend", { faelligAm: tag(0), prioritaet: "DRINGEND" });
    await lege("heute niedrig", { faelligAm: tag(0), prioritaet: "NIEDRIG" });
    await lege("in 7 Tagen", { faelligAm: tag(7) });
    await lege("in 8 Tagen", { faelligAm: tag(8) });
    await lege("ohne Datum", {});
    await lege("erledigt überfällig", { faelligAm: tag(-5), status: "ERLEDIGT" });
    await legeAufgabeAn(editor, { wohnungId: wohnungB.id, titel: "andere Wohnung", status: "WARTET" });
    await legeAufgabeAn(editor, { wohnobjektId: objekt.id, titel: "am Objekt", prioritaet: "HOCH" });

    const titel = async (roh: Record<string, string>) => (await listeAufgaben(viewer, leseAufgabenFilter(roh))).eintraege.map((a) => a.titel);
    expect(await titel({ ort: `wohnung:${wohnungA.id}` })).toEqual([
      "erledigt überfällig",
      "ueberfaellig",
      "heute dringend",
      "heute niedrig",
      "in 7 Tagen",
      "in 8 Tagen",
      "ohne Datum",
    ]);
    expect(await titel({ faellig: "ueberfaellig" })).toEqual(["ueberfaellig"]);
    expect(await titel({ faellig: "bald" })).toEqual(["heute dringend", "heute niedrig", "in 7 Tagen"]);
    expect(await titel({ status: "ERLEDIGT" })).toEqual(["erledigt überfällig"]);
    expect((await titel({ status: "offen" })).length).toBe(8);
    expect(await titel({ status: "WARTET" })).toEqual(["andere Wohnung"]);
    expect(await titel({ prioritaet: "HOCH" })).toEqual(["am Objekt"]);
    expect(await titel({ wohnobjekt: objekt.id })).toEqual(["am Objekt"]);
    const seite = await listeAufgaben(viewer, { proSeite: 4, seite: 3 });
    expect([seite.gesamt, seite.seite, seite.seiten, seite.eintraege.length]).toEqual([9, 3, 3, 1]);
    for (const roh of [{ status: "fertig" }, { prioritaet: "x" }, { faellig: "morgen" }, { wohnung: wohnungA.id, wohnobjekt: objekt.id }]) {
      expect(() => leseAufgabenFilter(roh)).toThrow(EingabeFehler);
    }
  });

  it("Vorlage aus E-Mail: Titel aus Betreff, Ort aus der Zuordnung (Mietverhältnis → Wohnung)", async () => {
    const { objekt, wohnungA, mvA } = await finanzBestand(editor);
    const anMv = await testEmail({ mietverhaeltnisId: mvA.id }, "Wasserschaden im Bad");
    expect(await aufgabenVorlageAusEmail(viewer, anMv.id)).toEqual({
      titel: "Wasserschaden im Bad",
      ort: `wohnung:${wohnungA.id}`,
      mietverhaeltnisId: mvA.id,
      emailId: anMv.id,
    });
    const amObjekt = await testEmail({ wohnobjektId: objekt.id }, "");
    expect(await aufgabenVorlageAusEmail(viewer, amObjekt.id)).toMatchObject({ titel: "Aufgabe aus E-Mail", ort: `wohnobjekt:${objekt.id}`, mietverhaeltnisId: "" });
    const ohne = await testEmail({}, "Hallo");
    expect(await aufgabenVorlageAusEmail(viewer, ohne.id)).toMatchObject({ ort: "" });
    expect(await fehlerVon(aufgabenVorlageAusEmail(viewer, "gibtsnicht"))).toBeInstanceOf(NichtGefundenFehler);
  });

  it("Auswahl: Kontakte nur des Wohnobjekts, Mietverhältnisse nur der Wohnung", async () => {
    const { objekt, wohnungA, wohnungB, mvA } = await finanzBestand(editor);
    await legeMietverhaeltnisAn(editor, wohnungB.id, { beginn: "2021-01-01", kaltmiete: "700", mieter: mieterEingabe });
    const anderes = await legeWohnobjektAn(editor, { name: "Anderes", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
    const k = await legeKontaktAn(editor, { rolle: "HAUSMEISTER", name: "Hausmeister", wohnobjektId: objekt.id });
    await legeKontaktAn(editor, { rolle: "HAUSMEISTER", name: "Fremd", wohnobjektId: anderes.id });
    const a = await aufgabenAuswahl(viewer, { art: "wohnung", id: wohnungA.id });
    expect(a.kontakte.map((x) => x.id)).toEqual([k.id]);
    expect(a.mvs.map((x) => x.id)).toEqual([mvA.id]);
    expect(a.wohnungen.map((x) => x.id)).toEqual([wohnungA.id]);
    expect((await aufgabenAuswahl(viewer)).kontakte).toHaveLength(2);
  });
});
