// Allgemeine und mehrfach zugeordnete Kontakte (Paket „kontakte“): Rechte je Zeile der Tabelle im Kopf von kontakte.ts,
// Freigabe je Objekt, Verhalten an Schäden und Aufgaben, Abgleich mit der Fassung davor.

import { describe, expect, it } from "vitest";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { ladeZuordnungsDaten, suchAdressen } from "@/server/gmail/adressen";
import { sichtFuerNutzer } from "@/server/access/sicht";
import { gleicheAlteKontakteAb } from "@/server/kontakte/zuordnung";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { aendereAufgabe, aufgabenAuswahl, holeAufgabe, legeAufgabeAn } from "./aufgaben";
import { listeAdressbuch } from "./adressbuch";
import { loeseKontaktVonObjekt, MELDUNG_NUR_WEB_ZUORDNUNG, ordneKontaktZu, setzeKontaktFreigabe, setzeKontaktFuerAlle } from "./kontakt-objekte";
import { moeglicheDubletten } from "./kontakt-dubletten";
import { holeKontaktVerlauf } from "./kontakt-verlauf";
import { aendereKontakt, holeKontakt, kontaktRechte, legeKontaktAn, listeKontakte, loescheKontakt } from "./kontakte";
import { aendereSchaden, holeSchaden, legeSchadenAn } from "./schaeden";
import { schadenAuswahl } from "./schaeden-bezuege";
import { zugangFuer } from "./mieter-test-hilfe";
import { listeMeineKontakte } from "./mieterportal";
import { bauePruefbestand, ernaAkteur, ERNA, MARKE } from "./sicht-test-hilfe";
import { suche } from "./suche";
import { hatTestDatenbank } from "./test-hilfe";
import { holeWohnobjekt, legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import * as zugang from "./zugang";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const daten = (name: string, mehr: object = {}) => ({ rolle: "HANDWERKER", name, ...mehr });

describe.skipIf(!hatTestDatenbank)("Kontakte ohne festen Ort und an mehreren Objekten (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  const erna = (id: string, art: "sitzung" | "key" = "sitzung") => ernaAkteur(id, art);
  const adminKey = (): Akteur => ({ art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "test" });

  async function freigabe(wohnobjektId: string, recht: "LESEN" | "BEARBEITEN", eigentuemerId: string) {
    const z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    await zugang.setzeZugang(n.admin.sitzung, ERNA, z.version, { eingeschraenkt: true, eigentuemerIds: [eigentuemerId], freigaben: [{ wohnobjektId, recht }] });
  }

  it("allgemein: alle Personen der Verwaltung sehen ihn, nur ADMIN in der Web-Oberfläche legt an, ändert, ordnet zu und löscht", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const k = await legeKontaktAn(n.admin.sitzung, daten("Elena Elektro", { ort: "allgemein", gewerke: ["ELEKTRO"], bevorzugt: true, email: "elena@example.com" }));
    expect(k).toMatchObject({ allgemein: true, objekte: [], wohnobjektId: null, mietverhaeltnisId: null });
    const uneingeschraenkt = [n.editor.sitzung, n.viewer.sitzung, adminKey()];
    for (const a of [...uneingeschraenkt, erna(b.ernaId), erna(b.ernaId, "key")]) {
      expect((await holeKontakt(a, k.id)).name).toBe("Elena Elektro");
      expect((await listeKontakte(a, { art: "allgemein" })).map((x) => [x.id, x.aenderbar, x.loeschbar])).toEqual([[k.id, false, false]]);
      expect((await listeAdressbuch(a, { suche: "elena" })).eintraege.map((x) => x.id)).toEqual([k.id]);
      expect((await suche(a, { q: "Elena" })).gruppen.find((g) => g.quelle === "kontakte")?.treffer.map((t) => [t.id, t.ort, t.link])).toEqual([[k.id, null, `/kontakte/${k.id}`]]);
    }
    for (const a of [n.editor.sitzung, n.viewer.sitzung, adminKey(), erna(b.ernaId), erna(b.ernaId, "key")]) {
      expect(await fehlerVon(legeKontaktAn(a, daten("X", { ort: "allgemein" })))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(aendereKontakt(a, k.id, 1, daten("X")))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(loescheKontakt(a, k.id))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(ordneKontaktZu(a, k.id, b.eigen.o1.id))).toBeInstanceOf(VerbotenFehler);
      expect((await kontaktRechte(a, k.id)).aendern).toBe(false);
    }
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: k.id } })).toMatchObject({ version: 1, name: "Elena Elektro" });
    expect((await aendereKontakt(n.admin.sitzung, k.id, 1, daten("Elena E.", { gewerke: ["ELEKTRO"] }))).name).toBe("Elena E.");
    expect(await loescheKontakt(n.admin.sitzung, k.id)).toEqual({ art: "allgemein" });
  });

  it("an mehreren Objekten: sichtbar mit einem lesbaren Objekt, genannt werden nur lesbare; ändern erst, wenn alle lesbar sind", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { o1 } = b.eigen;
    const { o2 } = b.fremd;
    const k = await legeKontaktAn(n.admin.sitzung, daten("Doris Dach", { wohnobjektIds: [o1.id, o2.id], gewerke: ["DACH"] }));
    expect(k.objekte.map((o) => o.id)).toEqual([o1.id, o2.id]);

    // Fremdhof unsichtbar: nur der Eigenhof steht da, nichts verrät den anderen; ändern, lösen, löschen nicht
    for (const art of ["sitzung", "key"] as const) {
      const a = erna(b.ernaId, art);
      const gesehen = [await holeKontakt(a, k.id), await listeKontakte(a, { art: "wohnobjekt", id: o1.id }), await holeWohnobjekt(a, o1.id), await listeAdressbuch(a), await suche(a, { q: "Doris" })];
      expect(JSON.stringify(gesehen)).toContain(k.id);
      expect(JSON.stringify(gesehen)).not.toContain(o2.id);
      expect(JSON.stringify(gesehen)).not.toContain(MARKE);
      expect((await listeKontakte(a, { art: "wohnobjekt", id: o1.id }))[0]).toMatchObject({ aenderbar: false, loeschbar: false });
      const f = await fehlerVon(aendereKontakt(a, k.id, 1, daten("X")));
      expect(f).toBeInstanceOf(VerbotenFehler);
      expect((f as Error).message).not.toContain(MARKE);
      expect(await fehlerVon(loescheKontakt(a, k.id))).toBeInstanceOf(VerbotenFehler);
    }
    for (const tu of [() => loeseKontaktVonObjekt(erna(b.ernaId), k.id, o1.id), () => setzeKontaktFreigabe(erna(b.ernaId), k.id, o1.id, { fuerMieter: "ja" })]) expect(await fehlerVon(tu())).toBeInstanceOf(VerbotenFehler);
    expect((await kontaktRechte(erna(b.ernaId), k.id)).grund).toMatch(/Administrator/);

    // Fremdhof nur lesbar: ändern ja (Recht am Eigenhof, alle Objekte sichtbar), aber nichts am Fremdhof und nicht löschen
    await freigabe(o2.id, "LESEN", b.eigen.E.id);
    expect((await aendereKontakt(erna(b.ernaId), k.id, 1, daten("Doris D.", { gewerke: ["DACH"] }))).name).toBe("Doris D.");
    expect((await listeKontakte(erna(b.ernaId), { art: "wohnobjekt", id: o1.id }))[0]).toMatchObject({ aenderbar: true, loeschbar: false });
    expect(await fehlerVon(setzeKontaktFreigabe(erna(b.ernaId), k.id, o2.id, { fuerMieter: "ja" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(aendereKontakt(erna(b.ernaId), k.id, 2, daten("X", { wohnobjektId: o2.id, fuerMieter: "ja" })))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(loeseKontaktVonObjekt(erna(b.ernaId), k.id, o2.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(loescheKontakt(erna(b.ernaId), k.id))).toBeInstanceOf(VerbotenFehler);
    expect(await db.kontaktObjekt.count({ where: { kontaktId: k.id, fuerMieter: true } })).toBe(0);

    // Fremdhof bearbeitbar: auch löschen
    await freigabe(o2.id, "BEARBEITEN", b.eigen.E.id);
    expect(await kontaktRechte(erna(b.ernaId), k.id)).toEqual({ aendern: true, loeschen: true, grund: null });
    await loescheKontakt(erna(b.ernaId), k.id);
    expect(await db.kontaktObjekt.count({ where: { kontaktId: k.id } })).toBe(0);
  });

  it("zuordnen und lösen: nur mit Recht am Objekt; das letzte Objekt löst nur ADMIN; nie über Keys; Mietverhältnis bleibt fest", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { o1, o3, mv1 } = b.eigen;
    const k = await legeKontaktAn(erna(b.ernaId), daten("Max Maler", { wohnobjektId: o1.id }));
    expect(await fehlerVon(ordneKontaktZu(erna(b.ernaId), k.id, b.fremd.o2.id))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(ordneKontaktZu(erna(b.ernaId), k.id, o3.id))).toBeInstanceOf(VerbotenFehler); // Hülle
    expect(await fehlerVon(loeseKontaktVonObjekt(erna(b.ernaId), k.id, o1.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(loeseKontaktVonObjekt(n.editor.sitzung, k.id, o1.id))).toBeInstanceOf(VerbotenFehler);
    for (const tu of [() => ordneKontaktZu(adminKey(), k.id, o3.id), () => loeseKontaktVonObjekt(adminKey(), k.id, o1.id), () => setzeKontaktFreigabe(adminKey(), k.id, o1.id, { fuerMieter: true })]) {
      expect(await fehlerVon(tu())).toMatchObject({ message: MELDUNG_NUR_WEB_ZUORDNUNG });
    }
    expect(await fehlerVon(legeKontaktAn(adminKey(), daten("X", { wohnobjektId: o1.id, fuerMieter: true })))).toBeInstanceOf(VerbotenFehler);

    await ordneKontaktZu(n.editor.sitzung, k.id, o3.id, { fuerMieter: "ja" });
    await ordneKontaktZu(n.editor.sitzung, k.id, o3.id); // noch einmal: ändert nichts
    expect((await holeKontakt(n.editor.sitzung, k.id)).objekte.map((o) => [o.id, o.fuerMieter])).toEqual([[o1.id, false], [o3.id, true]]);
    // Die mitgeführten Spalten nennen die älteste Zuordnung mit ihrer Freigabe
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: k.id } })).toMatchObject({ altWohnobjektId: o1.id, altFuerMieter: false });
    await loeseKontaktVonObjekt(n.editor.sitzung, k.id, o1.id);
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: k.id } })).toMatchObject({ altWohnobjektId: o3.id, altFuerMieter: true });
    await loeseKontaktVonObjekt(n.admin.sitzung, k.id, o3.id);
    expect((await holeKontakt(n.viewer.sitzung, k.id)).allgemein).toBe(true);
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: k.id } })).toMatchObject({ altWohnobjektId: null, altFuerMieter: false });
    const audit = await db.auditLog.findMany({ where: { objektArt: "Kontakt", objektId: k.id }, orderBy: { zeitpunkt: "asc" }, select: { aktion: true } });
    expect(audit.map((x) => x.aktion)).toEqual(["anlegen", "zuordnen", "loesen", "loesen"]);

    const buerge = await legeKontaktAn(n.editor.sitzung, { rolle: "BUERGE", name: "Bea", mietverhaeltnisId: mv1.id });
    expect(await fehlerVon(ordneKontaktZu(n.admin.sitzung, buerge.id, o1.id))).toBeInstanceOf(RegelFehler);
  });

  it("für alle Objekte UND an einem Objekt: überall wählbar und sichtbar, ändern nur ADMIN; Ausschalten nur mit Zuordnung", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { o1, w1, mv1 } = b.eigen;
    const { o2 } = b.fremd;
    const k = await legeKontaktAn(n.admin.sitzung, daten("Elena Elektro", { ort: "allgemein", gewerke: ["ELEKTRO"], bevorzugt: true, email: "elena@example.com" }));
    // Ohne Zuordnung lässt sich „für alle Objekte“ nicht ausschalten: Sonst stünde der Kontakt nirgends
    expect(await fehlerVon(setzeKontaktFuerAlle(n.admin.sitzung, k.id, { fuerAlleObjekte: "nein" }))).toBeInstanceOf(RegelFehler);
    await ordneKontaktZu(n.admin.sitzung, k.id, o2.id, { fuerMieter: "ja" });
    // Nur am fremden Objekt zugeordnet: Erna sieht und wählt ihn weiter, das fremde Objekt bleibt ungenannt
    for (const art of ["sitzung", "key"] as const) {
      const a = erna(b.ernaId, art);
      const gesehen = [await holeKontakt(a, k.id), await listeKontakte(a, { art: "allgemein" }), await listeAdressbuch(a, { allgemein: true }), await suche(a, { q: "Elena" })];
      expect(gesehen[0]).toMatchObject({ allgemein: true, objekte: [], wohnobjektId: null });
      expect(JSON.stringify(gesehen)).not.toContain(o2.id);
      expect(JSON.stringify(gesehen)).not.toContain(MARKE);
    }
    await ordneKontaktZu(n.admin.sitzung, k.id, o1.id);
    expect((await listeAdressbuch(erna(b.ernaId), { allgemein: true })).eintraege).toMatchObject([{ id: k.id, allgemein: true, orte: [{ href: `/wohnobjekte/${o1.id}` }] }]);
    expect((await listeAdressbuch(n.viewer.sitzung, { ort: { art: "wohnobjekt", id: o1.id }, suche: "Elena" })).eintraege.map((x) => x.id)).toEqual([k.id]);
    // Das Recht am zugeordneten Objekt genügt nicht: Ein allgemeiner Kontakt gehört den Administratoren
    for (const a of [n.editor.sitzung, erna(b.ernaId), adminKey()]) {
      const version = (await holeKontakt(a, k.id)).version;
      for (const tu of [() => aendereKontakt(a, k.id, version, daten("X")), () => loescheKontakt(a, k.id), () => loeseKontaktVonObjekt(a, k.id, o1.id), () => setzeKontaktFreigabe(a, k.id, o1.id, { fuerMieter: "ja" }), () => setzeKontaktFuerAlle(a, k.id, { fuerAlleObjekte: "nein" })]) {
        expect(await fehlerVon(tu())).toBeInstanceOf(VerbotenFehler);
      }
      expect((await listeKontakte(a, { art: "wohnobjekt", id: o1.id })).find((x) => x.id === k.id)).toMatchObject({ allgemein: true, aenderbar: false, loeschbar: false });
    }
    // Niemand außer ADMIN hebt einen Kontakt auf „für alle“, auch nicht den eigenen
    const eigener = await legeKontaktAn(erna(b.ernaId), daten("Max Maler", { wohnobjektId: o1.id }));
    expect(eigener.allgemein).toBe(false);
    for (const a of [erna(b.ernaId), n.editor.sitzung, adminKey()]) expect(await fehlerVon(setzeKontaktFuerAlle(a, eigener.id, { fuerAlleObjekte: "ja" }))).toBeInstanceOf(VerbotenFehler);

    // Schaden: am Objekt zugeordnet steht er oben, an anderen Objekten unter den allgemeinen
    const s = await legeSchadenAn(n.editor.sitzung, { wohnungId: w1.id, titel: "Sicherung", kategorie: "ELEKTRO" });
    expect((await schadenAuswahl(n.editor.sitzung, s.id)).kontakte[0]).toMatchObject({ id: k.id, amObjekt: true, allgemein: true });
    // Mieter sehen ihn nur über die freigegebene Zuordnung an IHREM Objekt
    const mieter = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mv1.id } });
    await db.mieter.update({ where: { id: mieter.id }, data: { email: "erik@example.com" } });
    const { akteur: erik } = await zugangFuer(n.admin.sitzung, mieter.id);
    expect((await listeMeineKontakte(erik, mv1.id)).map((x) => x.id)).not.toContain(k.id);
    await setzeKontaktFreigabe(n.admin.sitzung, k.id, o1.id, { fuerMieter: "ja" });
    expect(await listeMeineKontakte(erik, mv1.id)).toEqual(expect.arrayContaining([expect.objectContaining({ id: k.id })]));
    expect(Object.keys((await listeMeineKontakte(erik, mv1.id)).find((x) => x.id === k.id)!)).not.toContain("fuerAlleObjekte");
    // Gmail: Post eines Kontakts für alle Objekte legt keinen Ort nahe; für das Postfach einer eingeschränkten Person zählt er nicht
    await loeseKontaktVonObjekt(n.admin.sitzung, k.id, o2.id);
    expect((await ladeZuordnungsDaten(null)).kontakte.find((x) => x.email === "elena@example.com")?.wohnobjektIds).toEqual([]);
    expect((await suchAdressen([], await sichtFuerNutzer(b.ernaId))).map((a) => a.adresse)).not.toContain("elena@example.com");

    // Ausschalten mit Zuordnung: ab jetzt gelten Sicht und Rechte des Objekts
    await setzeKontaktFuerAlle(n.admin.sitzung, k.id, { fuerAlleObjekte: "nein" });
    expect((await kontaktRechte(erna(b.ernaId), k.id)).aendern).toBe(true);
    expect((await listeKontakte(n.viewer.sitzung, { art: "allgemein" })).map((x) => x.id)).not.toContain(k.id);
    // Die letzte Zuordnung gelöst: gilt wieder für alle, nie ohne Ort und Kennzeichen
    await loeseKontaktVonObjekt(n.admin.sitzung, k.id, o1.id);
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: k.id } })).toMatchObject({ fuerAlleObjekte: true, altWohnobjektId: null });
    const buerge = await legeKontaktAn(n.editor.sitzung, { rolle: "BUERGE", name: "Bea", mietverhaeltnisId: mv1.id });
    expect(await fehlerVon(setzeKontaktFuerAlle(n.admin.sitzung, buerge.id, { fuerAlleObjekte: "ja" }))).toBeInstanceOf(RegelFehler);
    await expect(db.kontakt.update({ where: { id: buerge.id }, data: { fuerAlleObjekte: true } })).rejects.toThrow();
  });

  it("Ausrollen: ein Kontakt ohne Ort und Kennzeichen (Fassung davor) bleibt Administratoren vorbehalten, bis er übernommen ist", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const alt = await db.kontakt.create({ data: { rolle: "HANDWERKER", name: "Ohne Ort" } });
    expect(await fehlerVon(holeKontakt(erna(b.ernaId), alt.id))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(aendereKontakt(n.editor.sitzung, alt.id, 1, daten("X")))).toBeInstanceOf(VerbotenFehler);
    expect((await holeKontakt(n.admin.sitzung, alt.id)).name).toBe("Ohne Ort");
    expect(await gleicheAlteKontakteAb()).toBe(1);
    expect((await holeKontakt(erna(b.ernaId), alt.id)).allgemein).toBe(true);
    expect(await gleicheAlteKontakteAb()).toBe(0);
  });

  it("Löschsperre des Objekts zählt Zuordnungen; danach lässt es sich ohne den Kontakt löschen", async () => {
    const [a, c] = [await legeWohnobjektAn(n.editor.sitzung, { name: "A", strasse: "x", plz: "12345", ort: "y" }), await legeWohnobjektAn(n.editor.sitzung, { name: "C", strasse: "x", plz: "12345", ort: "y" })];
    const k = await legeKontaktAn(n.editor.sitzung, daten("K", { wohnobjektIds: [a.id, c.id] }));
    expect(((await fehlerVon(loescheWohnobjekt(n.admin.sitzung, a.id))) as Error).message).toMatch(/1 Kontakt/);
    await loeseKontaktVonObjekt(n.editor.sitzung, k.id, a.id);
    await loescheWohnobjekt(n.admin.sitzung, a.id);
    expect((await holeKontakt(n.editor.sitzung, k.id)).objekte.map((o) => o.id)).toEqual([c.id]);
  });

  it("Schaden: Reihenfolge der Angebote, allgemeiner Handwerker wählbar, fremder nicht; der eingetragene bleibt nach dem Lösen", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { o1, w1 } = b.eigen;
    const lege = (name: string, mehr: object) => legeKontaktAn(n.admin.sitzung, daten(name, mehr));
    const allgemein = await lege("Allgemein Elektro", { ort: "allgemein", gewerke: ["ELEKTRO"], bevorzugt: true });
    await lege("Am Objekt Maler", { wohnobjektId: o1.id, gewerke: ["MALER"], bevorzugt: true });
    const erster = await lege("Am Objekt Elektro", { wohnobjektIds: [o1.id, b.fremd.o2.id], gewerke: ["ELEKTRO"], bevorzugt: true });
    const s = await legeSchadenAn(n.editor.sitzung, { wohnungId: w1.id, titel: "Sicherung", kategorie: "ELEKTRO" });
    const namen = async (a: Akteur) => (await schadenAuswahl(a, s.id)).kontakte.map((k) => k.name);
    expect(await namen(n.editor.sitzung)).toEqual(["Am Objekt Elektro", "Am Objekt Maler", "Allgemein Elektro"]);
    expect(await namen(erna(b.ernaId))).toEqual(["Am Objekt Elektro", "Am Objekt Maler", "Allgemein Elektro"]);
    expect(await fehlerVon(aendereSchaden(n.editor.sitzung, s.id, 1, { vorgang: { kontaktId: b.fremd.kontaktObjekt.id } }))).toMatchObject({ feldFehler: { kontaktId: expect.any(String) } });
    await aendereSchaden(erna(b.ernaId), s.id, 1, { vorgang: { kontaktId: allgemein.id } });
    await aendereSchaden(n.editor.sitzung, s.id, 2, { vorgang: { kontaktId: erster.id } });
    await loeseKontaktVonObjekt(n.admin.sitzung, erster.id, o1.id);
    expect((await schadenAuswahl(n.editor.sitzung, s.id)).kontakte.find((k) => k.id === erster.id)).toMatchObject({ amObjekt: false, allgemein: false });
    await aendereSchaden(n.editor.sitzung, s.id, 3, { vorgang: { kontaktId: erster.id, terminAm: "2030-01-10" } });
    // Erna sieht den Handwerker nicht mehr („noch niemand“): Speichern löscht ihn nicht still
    expect((await holeSchaden(erna(b.ernaId), s.id)).kontaktId).toBeNull();
    const vorher = await db.schaden.findUniqueOrThrow({ where: { id: s.id } });
    await aendereSchaden(erna(b.ernaId), s.id, 4, { vorgang: { kontaktId: "", terminAm: "2030-01-10" } });
    expect(await db.schaden.findUniqueOrThrow({ where: { id: s.id } })).toMatchObject({ kontaktId: erster.id, vorgangAm: vorher.vorgangAm });
    // Die Kontaktkarte zeigt Erna nur Vorgänge ihres Bereichs
    await db.schaden.update({ where: { id: b.fremd.schaden.id }, data: { kontaktId: allgemein.id } });
    await db.schaden.update({ where: { id: s.id }, data: { kontaktId: allgemein.id } });
    expect((await holeKontaktVerlauf(n.viewer.sitzung, allgemein.id)).zahl.schaeden).toBe(2);
    const v = await holeKontaktVerlauf(erna(b.ernaId), allgemein.id);
    expect([v.zahl.schaeden, v.schaeden.map((x) => x.id)]).toEqual([1, [s.id]]);
  });

  it("Aufgabe: allgemeiner Kontakt wählbar; der bisherige bleibt nach dem Lösen erhalten", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { o1, w1 } = b.eigen;
    const allgemein = await legeKontaktAn(n.admin.sitzung, daten("Allgemein", { ort: "allgemein" }));
    const amObjekt = await legeKontaktAn(n.admin.sitzung, daten("Am Objekt", { wohnobjektIds: [o1.id, b.fremd.o2.id] }));
    const wahl = await aufgabenAuswahl(erna(b.ernaId), { art: "wohnung", id: w1.id });
    expect(wahl.kontakte.map((k) => [k.name, k.allgemein, k.wohnobjektIds])).toEqual([["Allgemein", true, []], ["Am Objekt", false, [o1.id]]]);
    const t = await legeAufgabeAn(n.editor.sitzung, { wohnungId: w1.id, titel: "T", kontaktId: allgemein.id });
    await aendereAufgabe(n.editor.sitzung, t.id, 1, { titel: "T", kontaktId: amObjekt.id });
    await loeseKontaktVonObjekt(n.admin.sitzung, amObjekt.id, o1.id);
    await aendereAufgabe(n.editor.sitzung, t.id, 2, { titel: "T2", kontaktId: amObjekt.id });
    expect((await holeAufgabe(n.editor.sitzung, t.id)).kontakt?.id).toBe(amObjekt.id);
    expect((await holeAufgabe(erna(b.ernaId), t.id)).kontakt).toBeNull();
    expect(await fehlerVon(legeAufgabeAn(n.editor.sitzung, { wohnungId: w1.id, titel: "Neu", kontaktId: amObjekt.id }))).toMatchObject({ feldFehler: { kontaktId: expect.any(String) } });
  });

  it("Gmail: allgemeine Adressen gelten für uneingeschränkte Postfächer, nicht für das einer eingeschränkten Person", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await legeKontaktAn(n.admin.sitzung, daten("Allgemein", { ort: "allgemein", email: "allgemein@example.com" }));
    await legeKontaktAn(n.admin.sitzung, daten("Beide", { wohnobjektIds: [b.eigen.o1.id, b.fremd.o2.id], email: "beide@example.com" }));
    const adressen = async (sicht: Parameters<typeof suchAdressen>[1]) => (await suchAdressen([], sicht)).map((a) => a.adresse);
    expect(await adressen(null)).toEqual(expect.arrayContaining(["allgemein@example.com", "beide@example.com"]));
    const eigene = await sichtFuerNutzer(b.ernaId);
    expect((await adressen(eigene)).filter((a) => a.endsWith("@example.com"))).toEqual([]);
    expect((await ladeZuordnungsDaten(null)).kontakte.find((k) => k.email === "beide@example.com")?.wohnobjektIds).toHaveLength(2);
  });

  it("Dubletten: nur sichtbare Kontakte; zuordenbar nur mit Recht", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const allgemein = await legeKontaktAn(n.admin.sitzung, daten("Schlüssel Schmidt", { ort: "allgemein", mobil: "+49 171 5550100" }));
    await legeKontaktAn(n.admin.sitzung, daten("Fremd", { wohnobjektId: b.fremd.o2.id, mobil: "0171/5550100" }));
    const neu = daten("Anderer Name", { wohnobjektId: b.eigen.o1.id, telefon: "0171 555 01 00" });
    expect((await moeglicheDubletten(erna(b.ernaId), neu)).map((d) => [d.id, d.zuordenbar, d.grund])).toEqual([[allgemein.id, false, "gleiche Telefonnummer"]]);
    expect((await moeglicheDubletten(n.editor.sitzung, neu)).map((d) => [d.name, d.zuordenbar])).toEqual([["Schlüssel Schmidt", false], ["Fremd", true]]);
    expect((await moeglicheDubletten(n.admin.sitzung, neu)).map((d) => d.zuordenbar)).toEqual([true, true]);
  });

  it("Ausrollen: Was die Fassung davor schreibt, gilt nie als allgemein und wird übernommen; ein zweiter Lauf ändert nichts", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    // So schreibt die alte Fassung: nur die Spalten am Kontakt, keine Zuordnung
    const alt = await db.kontakt.create({ data: { rolle: "HAUSMEISTER", name: "Alt", altWohnobjektId: b.fremd.o2.id, altFuerMieter: true } });
    const eigen = await legeKontaktAn(n.admin.sitzung, { rolle: "HAUSMEISTER", name: "Freigabe", wohnobjektId: b.eigen.o1.id, fuerMieter: "ja" });
    await db.kontakt.update({ where: { id: eigen.id }, data: { altFuerMieter: false } });
    expect(await fehlerVon(holeKontakt(erna(b.ernaId), alt.id))).toBeInstanceOf(NichtGefundenFehler);
    expect((await listeKontakte(n.viewer.sitzung, { art: "allgemein" })).map((k) => k.id)).not.toContain(alt.id);

    expect(await gleicheAlteKontakteAb()).toBe(2);
    expect((await holeKontakt(n.viewer.sitzung, alt.id)).objekte).toMatchObject([{ id: b.fremd.o2.id, fuerMieter: true }]);
    expect((await holeKontakt(n.viewer.sitzung, eigen.id)).objekte).toMatchObject([{ id: b.eigen.o1.id, fuerMieter: false }]);
    expect(await gleicheAlteKontakteAb()).toBe(0);
    // Kein Schreibweg dieser Fassung hinterlässt etwas zum Abgleichen
    await ordneKontaktZu(n.admin.sitzung, eigen.id, b.eigen.o3.id, { fuerMieter: "ja" });
    await setzeKontaktFreigabe(n.admin.sitzung, eigen.id, b.eigen.o1.id, { fuerMieter: "ja" });
    await aendereKontakt(n.admin.sitzung, eigen.id, (await holeKontakt(n.admin.sitzung, eigen.id)).version, { rolle: "HAUSMEISTER", name: "F", wohnobjektId: b.eigen.o1.id, fuerMieter: "nein" });
    await loeseKontaktVonObjekt(n.admin.sitzung, eigen.id, b.eigen.o1.id);
    expect(await gleicheAlteKontakteAb()).toBe(0);
  });
});
