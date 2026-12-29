// Datenbank-Tests: Nachweise durch die Verwaltung (Paket „nachweis“): Bescheid der Kostenübernahme hochladen, Rechte, Dateiprüfung,
// Schutz, Entfernen und alle Wege, auf denen er mit dem Interessenten verschwindet.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BESCHEID_ZU_FRUEH } from "@/lib/interessenten/amt";
import { MAX_UNTERLAGE_BYTES, MAX_UNTERLAGE_FOTO_BYTES, MAX_UNTERLAGEN } from "@/lib/interessenten/arten";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { grossesFoto, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden } from "@/server/speicher";
import { holeInteressent, setzeInteressentStand } from "./interessenten";
import { ladeNachweis, loescheInteressent, loeschePruefdaten } from "./interessenten-loeschen";
import { entferneInteressentNachweis, ladeKostenuebernahmeHoch, MELDUNG_BEENDET } from "./interessenten-nachweise";
import { interessentenBestand, linkFuer, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernimmAlsMieter } from "./interessenten-uebernahme";
import { ladeNachweisHoch, oeffneLink, speichereAngaben } from "./interessentenportal";
import { mitFrischenBegrenzungen } from "./mieter-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const IP = "203.0.113.9";
const quelle = (inhalt: Uint8Array, name = "x.pdf") => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const bescheid = (t = "Bescheid") => quelle(new Uint8Array(testPdf(t)), "Bescheid Mara Muster.pdf");
const key = (a: Akteur): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

describe.skipIf(!hatTestDatenbank)("Nachweise durch die Verwaltung (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-nachweise-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function mitAmt(stand: "WILL_ANMIETEN" | "AUSGEWAEHLT" = "WILL_ANMIETEN") {
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(n.editor.sitzung, w1.id, stand);
    await db.interessent.update({ where: { id }, data: { amtZahlt: true } });
    return id;
  }
  const unterlagen = (id: string) => db.interessentUnterlage.findMany({ where: { interessentId: id }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] });

  it("ohne Link und vor der Auswahl: abgelegt wie über den Link, als Upload der Verwaltung erkennbar, kein Dokument, kein Job", async () => {
    const ed = n.editor.sitzung;
    const id = await mitAmt();
    const vorher = [await db.dokument.count(), await db.job.count()];
    await ladeKostenuebernahmeHoch(ed, id, [bescheid()]);
    await ladeKostenuebernahmeHoch(ed, id, [quelle(new Uint8Array(testPng(60, 40)), "foto.png")]);
    const u = await unterlagen(id);
    expect(u).toMatchObject([
      { art: "KOSTENUEBERNAHME", linkId: null, dateiname: "Nachweis-der-Kostenübernahme-1.pdf", mimeTyp: "application/pdf" },
      { art: "KOSTENUEBERNAHME", linkId: null, dateiname: "Nachweis-der-Kostenübernahme-2.jpg", mimeTyp: "image/jpeg" },
    ]);
    expect([await db.dokument.count(), await db.job.count()]).toEqual(vorher);
    const x = await holeInteressent(ed, id);
    expect(x.pruefung!.unterlagen).toMatchObject([{ vonVerwaltung: true }, { vonVerwaltung: true }]);
    expect(x.neueAngaben).toBe(false); // eigene Datei ist nichts, was noch zu prüfen wäre
    await ladeNachweis(ed, id, u[0].id);
    const protokoll = await db.auditLog.findMany({ where: { objektId: id, aktion: { startsWith: "nachweis-" } }, orderBy: { zeitpunkt: "asc" } });
    expect(protokoll).toMatchObject([
      { aktion: "nachweis-hochladen", nutzerId: ed.nutzer.id },
      { aktion: "nachweis-hochladen", nutzerId: ed.nutzer.id },
      { aktion: "nachweis-ansehen", nutzerId: ed.nutzer.id },
    ]);
    expect(JSON.stringify(protokoll)).not.toMatch(/Mara|Muster/);
  });

  it("Rechte: Leser und API-Keys weder hochladen noch entfernen; die Datei wird dabei nie gelesen", async () => {
    const id = await mitAmt();
    await ladeKostenuebernahmeHoch(n.editor.sitzung, id, [bescheid()]);
    const [u] = await unterlagen(id);
    const lese = vi.fn(async () => new Uint8Array(1));
    for (const a of [n.viewer.sitzung, key(n.editor.sitzung), key(n.admin.sitzung)]) {
      expect(await fehlerVon(ladeKostenuebernahmeHoch(a, id, [{ name: "x.pdf", groesse: 5, lese }]))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(entferneInteressentNachweis(a, id, u.id))).toBeInstanceOf(VerbotenFehler);
    }
    expect(await fehlerVon(ladeKostenuebernahmeHoch(n.editor.sitzung, "gibt-es-nicht", [{ name: "x.pdf", groesse: 5, lese }]))).toBeInstanceOf(NichtGefundenFehler);
    expect(lese).not.toHaveBeenCalled();
    expect(await unterlagen(id)).toHaveLength(1);
  });

  it("setzt „öffentliche Stelle zahlt“ selbst, mit neuer Version und AuditLog, und löst sonst nichts aus (Paket „wegweiser“)", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const vorher = await db.interessent.findUniqueOrThrow({ where: { id } });
    // Eine abgelehnte Datei ändert nichts.
    await expect(ladeKostenuebernahmeHoch(ed, id, [quelle(new TextEncoder().encode("Klartext"))])).rejects.toBeInstanceOf(EingabeFehler);
    expect((await db.interessent.findUniqueOrThrow({ where: { id } })).amtZahlt).toBe(false);
    await ladeKostenuebernahmeHoch(ed, id, [bescheid()]);
    const { geaendertAm: _g, ...danach } = await db.interessent.findUniqueOrThrow({ where: { id } });
    const { geaendertAm: _v, ...alt } = vorher;
    void _g;
    void _v;
    expect(danach).toEqual({ ...alt, amtZahlt: true, version: alt.version + 1 });
    expect((await holeInteressent(ed, id)).pruefung!.amt).toEqual({ gesetzt: true, angegeben: false, zahlt: true });
    expect(await db.interessentSchreiben.count({ where: { interessentId: id } })).toBe(0);
    expect(await db.interessentLink.count({ where: { interessentId: id } })).toBe(0);
    // Beim zweiten Bescheid und beim Entfernen bleibt der Schalter, wie er ist.
    await ladeKostenuebernahmeHoch(ed, id, [bescheid("Zwei")]);
    for (const u of await unterlagen(id)) await entferneInteressentNachweis(ed, id, u.id);
    expect(await db.interessent.findUniqueOrThrow({ where: { id } })).toMatchObject({ amtZahlt: true, version: alt.version + 1 });
    expect(await db.auditLog.count({ where: { objektId: id, aktion: "aendern" } })).toBe(1);
  });

  it("vor „will anmieten“ gesperrt und nur bei offenem Vorgang; die Angabe in der Selbstauskunft genügt und setzt keinen Schalter", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const frueh = await neuerInteressent(ed, w1.id, "BESICHTIGT");
    await expect(ladeKostenuebernahmeHoch(ed, frueh, [bescheid()])).rejects.toThrow(BESCHEID_ZU_FRUEH);
    expect((await db.interessent.findUniqueOrThrow({ where: { id: frueh } })).amtZahlt).toBe(false);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const link = await linkFuer(ed, id, "ANMIETUNG");
    await speichereAngaben(link, IP, { personen: [{ vorname: "Mara", name: "Muster" }], erwachsene: "1", kinder: "0", oeffentlicheStelle: "ja" });
    await ladeKostenuebernahmeHoch(ed, id, [bescheid()]);
    expect((await db.interessent.findUniqueOrThrow({ where: { id } })).amtZahlt).toBe(false);
    await setzeInteressentStand(ed, id, await version(id), { stand: "ABGESAGT" });
    await expect(ladeKostenuebernahmeHoch(ed, id, [bescheid()])).rejects.toThrow(MELDUNG_BEENDET);
    expect(await unterlagen(id)).toHaveLength(1);
  });

  it("Fotos über 10 MB werden verkleinert und aufrecht gedreht, PDFs über 10 MB abgelehnt (Paket „kleinkram“)", async () => {
    const ed = n.editor.sitzung;
    const id = await mitAmt();
    const gross = await grossesFoto(6); // quer aufgenommen, laut Kamera hochkant
    expect(gross.length).toBeGreaterThan(MAX_UNTERLAGE_BYTES);
    await ladeKostenuebernahmeHoch(ed, id, [quelle(gross, "handy.jpg")]);
    const [u] = await unterlagen(id);
    expect(u.groesse).toBeLessThan(MAX_UNTERLAGE_BYTES);
    const { inhalt } = await ladeNachweis(ed, id, u.id);
    expect(await sharp(inhalt).metadata()).toMatchObject({ format: "jpeg", width: 1600, height: 2400 });

    const pdf = new Uint8Array(MAX_UNTERLAGE_BYTES + 1);
    pdf.set(testPdf("Zu groß"));
    expect(((await fehlerVon(ladeKostenuebernahmeHoch(ed, id, [quelle(pdf)]))) as Error).message).toContain("Das PDF ist größer als 10 MB");
    expect(await unterlagen(id)).toHaveLength(1);
  });

  it("dieselbe Dateiprüfung wie beim Link: Typ am Inhalt, Größe, eine Datei je Mal, Höchstzahl", async () => {
    const ed = n.editor.sitzung;
    const id = await mitAmt();
    const lese = vi.fn(async () => new Uint8Array(1));
    for (const q of [[], [quelle(new Uint8Array(0), "blob")], [bescheid("a"), bescheid("b")], [quelle(new TextEncoder().encode("Klartext"))], [{ name: "x.pdf", groesse: MAX_UNTERLAGE_FOTO_BYTES + 1, lese }]]) {
      expect(await fehlerVon(ladeKostenuebernahmeHoch(ed, id, q))).toBeInstanceOf(EingabeFehler);
    }
    expect(lese).not.toHaveBeenCalled();
    for (let i = 0; i < MAX_UNTERLAGEN; i++) await ladeKostenuebernahmeHoch(ed, id, [bescheid(`Seite ${i}`)]);
    expect(await fehlerVon(ladeKostenuebernahmeHoch(ed, id, [bescheid("zu viel")]))).toBeInstanceOf(RegelFehler);
    expect(await unterlagen(id)).toHaveLength(MAX_UNTERLAGEN);
  });

  it("der Link zeigt den Upload der Verwaltung nicht; entfernen kann die Verwaltung beide, samt Datei", async () => {
    const ed = n.editor.sitzung;
    const id = await mitAmt("AUSGEWAEHLT");
    const fremd = await neuerInteressent(ed, (await db.interessent.findUniqueOrThrow({ where: { id } })).wohnungId, "AUSGEWAEHLT");
    const link = await linkFuer(ed, id, "ENTSCHEIDUNG");
    await ladeKostenuebernahmeHoch(ed, id, [bescheid("Verwaltung")]);
    expect((await oeffneLink(link, IP))!.unterlagen).toEqual([]);
    await ladeNachweisHoch(link, IP, "EINKOMMEN", [bescheid("Person")]);
    const u = await unterlagen(id);
    expect((await holeInteressent(ed, id)).pruefung!.unterlagen.map((x) => x.vonVerwaltung)).toEqual([true, false]);
    expect(await fehlerVon(entferneInteressentNachweis(ed, fremd, u[0].id))).toBeInstanceOf(NichtGefundenFehler);
    for (const x of u) {
      await entferneInteressentNachweis(ed, id, x.id);
      expect(await dateiVorhanden(x.sha256)).toBe(false);
    }
    expect(await unterlagen(id)).toEqual([]);
  });

  it("verschwindet mit dem Interessenten und mit den Prüfangaben nach dem Vertrag, samt Datei", async () => {
    const ed = n.editor.sitzung;
    const id = await mitAmt();
    const { wohnungId } = await db.interessent.findUniqueOrThrow({ where: { id } });
    await ladeKostenuebernahmeHoch(ed, id, [bescheid("Eins")]);
    const [eins] = await unterlagen(id);
    await loescheInteressent(ed, id);
    expect(await db.interessentUnterlage.count({ where: { id: eins.id } })).toBe(0);
    expect(await dateiVorhanden(eins.sha256)).toBe(false);

    const zwei = await neuerInteressent(ed, wohnungId, "AUSGEWAEHLT");
    await db.interessent.update({ where: { id: zwei }, data: { amtZahlt: true } });
    await ladeKostenuebernahmeHoch(ed, zwei, [bescheid("Zwei")]);
    const [u] = await unterlagen(zwei);
    await setzeInteressentStand(ed, zwei, await version(zwei), { stand: "VERTRAG" });
    await loeschePruefdaten(ed, zwei);
    expect(await unterlagen(zwei)).toEqual([]);
    expect(await dateiVorhanden(u.sha256)).toBe(false);
  });

  it("beim Übernehmen als Mieter wird er ein geschütztes Dokument; abgewählt bleibt er bis zum Löschen", async () => {
    const ed = n.editor.sitzung;
    const id = await mitAmt("AUSGEWAEHLT");
    await ladeKostenuebernahmeHoch(ed, id, [bescheid("Bleibt")]);
    await ladeKostenuebernahmeHoch(ed, id, [bescheid("Abgewählt")]);
    const [a, b] = await unterlagen(id);
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { beginn: "2099-01-01", kaltmiete: "650", mieter: [{ name: "Mara Muster" }], nachweise: [{ id: a.id, wahl: "JAHR" }, { id: b.id, wahl: "NICHT" }] });
    expect(await db.dokument.findMany({ where: { mietverhaeltnisId, sha256: a.sha256 } })).toMatchObject([{ geschuetzt: true, fuerMieter: false }]);
    expect((await unterlagen(id)).map((x) => x.id)).toEqual([b.id]);
    await loeschePruefdaten(ed, id);
    expect(await unterlagen(id)).toEqual([]);
    expect(await dateiVorhanden(b.sha256)).toBe(false);
  });
});
