// Zwei Kontakte zusammenführen (Paket „kleinkram“) gegen DATABASE_URL_TEST: Angaben, Umhängen aller Verweise, gemeinsames Objekt,
// Rechte, verbindliche Vorschau, alles oder nichts.

import { describe, expect, it } from "vitest";
import { heute } from "@/lib/datum";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { fuehreKontakteZusammen, holeKontaktZusammenfuehrung, kontakteZumZusammenfuehren, MELDUNG_SELBER_KONTAKT, MELDUNG_VERSCHIEDENE_ORTE, VERWEISE } from "./kontakt-zusammenfuehren";
import { setzeKontaktFreigabe } from "./kontakt-objekte";
import { holeKontakt, legeKontaktAn } from "./kontakte";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { bauePruefbestand, ernaAkteur } from "./sicht-test-hilfe";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const V = { bleibt: 1, weg: 1 };

describe.skipIf(!hatTestDatenbank)("Kontakte zusammenführen (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  const objekt = (name: string) => legeWohnobjektAn(n.admin.sitzung, { name, strasse: "Weg 1", plz: "12345", ort: "Berlin" });

  it("kennt jede Tabelle, die auf Kontakt verweist", async () => {
    const zeilen = await db.$queryRaw<{ tabelle: string }[]>`
      SELECT DISTINCT c.conrelid::regclass::text AS tabelle FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = '"Kontakt"'::regclass`;
    expect(zeilen.map((z) => z.tabelle.replace(/"/g, "")).sort()).toEqual([...VERWEISE].sort());
  });

  it("füllt leere Angaben, hängt Vorgänge und Objekte um, löst die doppelte Zuordnung auf und löscht den anderen", async () => {
    const ed = n.editor.sitzung;
    const [a, b] = [await objekt("Ahornhof"), await objekt("Birkenhof")];
    const bleibt = await legeKontaktAn(ed, { wohnobjektIds: [a.id], rolle: "HANDWERKER", name: "Rita Rohr", telefon: "0341 111111" });
    const weg = await legeKontaktAn(ed, { wohnobjektIds: [a.id, b.id], rolle: "HANDWERKER", name: "R. Rohr", email: "rita@example.com", gewerke: ["DACH"], notiz: "GEHEIM-NOTIZ" });
    for (const o of [a, b]) await setzeKontaktFreigabe(ed, weg.id, o.id, { fuerMieter: "ja" });
    const aufgabe = await db.aufgabe.create({ data: { titel: "Dach prüfen", wohnobjektId: a.id, kontaktId: weg.id } });
    const schaden = await db.schaden.create({ data: { titel: "Leck", wohnobjektId: b.id, kontaktId: weg.id, kategorie: "WASSER", gemeldetAm: heute() } });
    const email = await db.email.create({ data: { gmailId: "g1", threadId: "t", von: "Rita <rita@example.com>", vonAdresse: "rita@example.com", an: "a@b.de", betreff: "Angebot", datum: new Date(), text: "", wohnobjektId: b.id, kontaktId: weg.id } });

    expect((await kontakteZumZusammenfuehren(ed, bleibt.id)).map((k) => k.id)).toEqual([weg.id]);
    const vWeg = (await holeKontakt(ed, weg.id)).version;
    const v = await holeKontaktZusammenfuehrung(ed, bleibt.id, weg.id);
    expect(v).toMatchObject({
      bleibt: { name: "Rita Rohr", version: 1 },
      weg: { version: vWeg },
      umgehaengt: { aufgaben: 1, schaeden: 1, emails: 1, weitere: false, objekte: [{ name: "Birkenhof", fuerMieter: true }], doppelt: [{ name: "Ahornhof" }] },
      wirdAllgemein: false,
      fuerMieterSichtbar: true,
    });
    // Vorschau ändert nichts
    expect(await db.kontakt.count()).toBe(2);

    await fuehreKontakteZusammen(ed, bleibt.id, weg.id, { bleibt: v.bleibt.version, weg: v.weg.version });
    expect(await fehlerVon(holeKontakt(ed, weg.id))).toBeInstanceOf(NichtGefundenFehler);
    const k = await holeKontakt(ed, bleibt.id);
    expect(k).toMatchObject({ name: "Rita Rohr", telefon: "0341 111111", email: "rita@example.com", gewerke: ["DACH"], notiz: "GEHEIM-NOTIZ", version: 2, allgemein: false });
    // am gemeinsamen Objekt gilt die Freigabe des bleibenden
    expect(k.objekte.map((o) => [o.name, o.fuerMieter]).sort()).toEqual([["Ahornhof", false], ["Birkenhof", true]]);
    expect(await db.kontaktObjekt.count()).toBe(2);
    expect(await db.aufgabe.findUniqueOrThrow({ where: { id: aufgabe.id } })).toMatchObject({ kontaktId: bleibt.id, version: 2 });
    expect((await db.schaden.findUniqueOrThrow({ where: { id: schaden.id } })).kontaktId).toBe(bleibt.id);
    expect((await db.email.findUniqueOrThrow({ where: { id: email.id } })).kontaktId).toBe(bleibt.id);
    const audit = await db.auditLog.findMany({ where: { aktion: { in: ["zusammenfuehren", "loeschen"] }, objektArt: "Kontakt" } });
    expect(audit.map((x) => [x.aktion, x.objektId]).sort()).toEqual([["loeschen", weg.id], ["zusammenfuehren", bleibt.id]].sort());
    expect(audit.find((x) => x.aktion === "zusammenfuehren")!.details).toMatchObject({ aufgegangen: weg.id, felder: ["email", "notiz", "gewerke"], aufgaben: 1, schaeden: 1, emails: 1, wohnobjektIds: [b.id] });
    expect(JSON.stringify(audit)).not.toMatch(/GEHEIM-NOTIZ|rita@example/);
  });

  it("allgemeine: nur ADMIN; der bleibende wird dann für alle Objekte wählbar", async () => {
    const o = await objekt("Ahornhof");
    const bleibt = await legeKontaktAn(n.admin.sitzung, { wohnobjektId: o.id, rolle: "HANDWERKER", name: "Eins" });
    const weg = await legeKontaktAn(n.admin.sitzung, { ort: "allgemein", rolle: "HANDWERKER", name: "Zwei" });
    expect(await kontakteZumZusammenfuehren(n.editor.sitzung, bleibt.id)).toEqual([]);
    expect(await fehlerVon(fuehreKontakteZusammen(n.editor.sitzung, bleibt.id, weg.id, V))).toBeInstanceOf(VerbotenFehler);
    expect((await holeKontaktZusammenfuehrung(n.admin.sitzung, bleibt.id, weg.id)).wirdAllgemein).toBe(true);
    await fuehreKontakteZusammen(n.admin.sitzung, bleibt.id, weg.id, V);
    expect(await holeKontakt(n.admin.sitzung, bleibt.id)).toMatchObject({ allgemein: true, objekte: [{ id: o.id }] });
  });

  it("am Mietverhältnis: nur zwei am selben, nie mit einem Kontakt am Objekt", async () => {
    const ed = n.editor.sitzung;
    const o = await objekt("Ahornhof");
    const mv = async (bezeichnung: string) => legeMietverhaeltnisAn(ed, (await legeWohnungAn(ed, o.id, { bezeichnung })).id, { beginn: "2020-01-01", kaltmiete: "850", mieter: mieterEingabe });
    const [m1, m2] = [await mv("WE 1"), await mv("WE 2")];
    const lege = (name: string, ort: object) => legeKontaktAn(ed, { rolle: "wohnobjektId" in ort ? "HAUSMEISTER" : "BUERGE", name, ...ort });
    const [k1, k2, fremd, amObjekt] = [await lege("Bernd", { mietverhaeltnisId: m1.id }), await lege("Bernd B.", { mietverhaeltnisId: m1.id }), await lege("Berta", { mietverhaeltnisId: m2.id }), await lege("Kehr", { wohnobjektId: o.id })];
    expect((await kontakteZumZusammenfuehren(ed, k1.id)).map((x) => x.id)).toEqual([k2.id]);
    for (const x of [fremd, amObjekt]) expect(((await fehlerVon(fuehreKontakteZusammen(ed, k1.id, x.id, V))) as Error).message).toBe(MELDUNG_VERSCHIEDENE_ORTE);
    expect(((await fehlerVon(fuehreKontakteZusammen(ed, k1.id, k1.id, V))) as Error).message).toBe(MELDUNG_SELBER_KONTAKT);
    expect(await fehlerVon(fuehreKontakteZusammen(ed, k1.id, amObjekt.id, V))).toBeInstanceOf(RegelFehler);
    await fuehreKontakteZusammen(ed, k1.id, k2.id, V);
    expect(await holeKontakt(ed, k1.id)).toMatchObject({ name: "Bernd", mietverhaeltnisId: m1.id, version: 2, allgemein: false });
  });

  it("veraltete Vorschau → Konflikt, nichts geändert; Betrachter und API-Keys nie", async () => {
    const ed = n.editor.sitzung;
    const o = await objekt("Ahornhof");
    const [k1, k2] = [await legeKontaktAn(ed, { wohnobjektId: o.id, rolle: "HAUSMEISTER", name: "Eins" }), await legeKontaktAn(ed, { wohnobjektId: o.id, rolle: "HAUSMEISTER", name: "Zwei", firma: "Kehr GmbH" })];
    for (const v of [{ bleibt: 2, weg: 1 }, { bleibt: 1, weg: 2 }]) expect(await fehlerVon(fuehreKontakteZusammen(ed, k1.id, k2.id, v))).toBeInstanceOf(KonfliktFehler);
    const key: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "t" };
    for (const a of [n.viewer.sitzung, key]) {
      expect(await fehlerVon(fuehreKontakteZusammen(a, k1.id, k2.id, V))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(holeKontaktZusammenfuehrung(a, k1.id, k2.id))).toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.kontakt.count()).toBe(2);
    expect((await holeKontakt(ed, k1.id)).firma).toBeNull();
  });

  it("eingeschränkte Person: nicht, wenn der wegfallende Kontakt auch an fremden Objekten hängt; übernommene Adresse gilt als unbestätigt", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const erna = () => ernaAkteur(b.ernaId);
    const lege = (name: string, wohnobjektIds: string[], mehr: object = {}) => legeKontaktAn(n.admin.sitzung, { rolle: "HANDWERKER", name, wohnobjektIds, ...mehr });
    const [eins, geteilt, zwei] = [await lege("Eins", [b.eigen.o1.id]), await lege("Geteilt", [b.eigen.o1.id, b.fremd.o2.id]), await lege("Zwei", [b.eigen.o1.id], { email: "zwei@example.com" })];
    const wahl = (await kontakteZumZusammenfuehren(erna(), eins.id)).map((x) => x.id);
    expect(wahl).toContain(zwei.id);
    expect(wahl).not.toContain(geteilt.id);
    expect(await fehlerVon(fuehreKontakteZusammen(erna(), eins.id, geteilt.id, V))).toBeInstanceOf(VerbotenFehler);
    await fuehreKontakteZusammen(erna(), eins.id, zwei.id, V);
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: eins.id } })).toMatchObject({ email: "zwei@example.com", emailUnbestaetigtVon: b.ernaId });
  });
});
