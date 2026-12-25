// Test „kein Weg speichert Ortsdaten der Kamera“ (Paket „nacharbeit8“): ein JPEG mit GPS-EXIF durch jeden Weg, der ein Bild
// ablegt; danach steht in keiner Datei der Ablage mehr etwas von Ort oder Gerät. Dazu „schon vorhanden“ und der Zuschnitt aus dem Eingang.

import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FOTO_KANTE } from "@/lib/fotos-dokument";
import { EingabeFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { gpsBild, hatOrtsdaten } from "@/server/gps-test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { bucheEingangAlsBeleg, legeBuchungMitBelegAn } from "./beleg-buchung";
import { fuegeBesichtigungsFotoHinzu } from "./besichtigung-abschluss";
import { legeBesichtigungAn } from "./besichtigungen";
import { legeDokumentAn, legeEmailAnhangAb } from "./dokumente";
import { legeKandidatAn } from "./kaufkandidaten";
import { legeInEingangAb, verwerfeEingang } from "./eingang";
import { ordneEingangZu } from "./eingang-zuordnen";
import { fuegeExposeDateiHinzu } from "./expose";
import { finanzBestand } from "./finanz-test-hilfe";
import { alsEineDatei, fuegeEingangZusammen } from "./fotos-dokument";
import { hatTestDatenbank } from "./test-hilfe";
import { fuegeUebergabeFotoHinzu } from "./uebergabe-dateien";
import { legeUebergabeprotokollAn } from "./uebergabeprotokolle";
import { legeHochgeladeneDateiAb } from "./upload-adressen";
import { legeZaehlerAn } from "./zaehler";
import { legeZaehlerstandMitFotoAn } from "./zaehlerstand-foto";

describe.skipIf(!hatTestDatenbank)("Fotos ohne Ortsdaten der Kamera (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeEach(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-gps-"));
    process.env.DATA_DIR = ablage;
  });
  afterEach(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function dateien() {
    const pfade = (await readdir(join(ablage, "files"), { recursive: true, withFileTypes: true }).catch(() => [])).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
    return Promise.all(pfade.map(async (p) => new Uint8Array(await readFile(p))));
  }
  const quelle = (inhalt: Uint8Array, name = "IMG_0815.jpg") => ({ name, groesse: inhalt.length, lese: async () => inhalt });
  const buchung = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "80", datum: "2025-03-01", beschreibung: "Dachrinne" };
  const breite = async (hash: string) => (await sharp(await leseAbgelegteDatei(hash)).metadata()).width;

  it("jeder Weg: in der Ablage steht nichts mehr von Ort und Gerät", async () => {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(ed);
    const foto = (farbe: number) => gpsBild({ format: "jpeg", breite: 2600, hoehe: 1300, farbe });
    const [w, mv] = [b.wohnungA.id, b.mvA.id];

    const neuKodiert: string[] = [];
    const nurBereinigt: string[] = [];
    neuKodiert.push((await legeDokumentAn(ed, { kategorie: "SONSTIGES", wohnungId: w }, await alsEineDatei(ed, [quelle(await foto(1))]))).sha256);
    neuKodiert.push((await legeDokumentAn(ed, { kategorie: "FOTO", wohnungId: w }, await alsEineDatei(ed, [quelle(await foto(2))], { kategorie: "FOTO" }))).sha256);
    const r = await legeHochgeladeneDateiAb(ed, { kategorie: "SONSTIGES", mietverhaeltnisId: mv }, { name: "a.jpg", inhalt: await foto(3) });
    if (r.ziel === "dokument") neuKodiert.push(r.dokument.sha256);
    const beleg = await legeBuchungMitBelegAn(ed, { wohnungId: w, ...buchung }, await alsEineDatei(ed, [quelle(await foto(4))], { feld: "belegDatei" }));
    neuKodiert.push((await db.dokument.findUniqueOrThrow({ where: { id: beleg.buchung.dokumentId! } })).sha256);
    const z = await legeZaehlerAn(ed, { wohnungId: w, art: "STROM", nummer: "Z-1" });
    const stand = await legeZaehlerstandMitFotoAn(ed, z.id, { datum: "2025-01-01", stand: "10" }, { name: "z.jpg", inhalt: await foto(5) });
    neuKodiert.push((await db.dokument.findUniqueOrThrow({ where: { id: stand.dokumentId! } })).sha256);
    const kandidat = (await legeKandidatAn(ed, { name: "Kandidat", strasse: "Weg 2", plz: "12345", ort: "Berlin", status: "KAUFINTERESSE", kaufpreis: "200000" })).wohnobjekt.id;
    const besichtigung = await legeBesichtigungAn(ed, kandidat, { datum: "2026-12-20" });
    const bf = await fuegeBesichtigungsFotoHinzu(ed, besichtigung.id, "bad", { name: "bad.jpg", inhalt: await foto(6) });
    neuKodiert.push((await db.dokument.findUniqueOrThrow({ where: { id: bf.dokumentId } })).sha256);

    nurBereinigt.push((await fuegeExposeDateiHinzu(ed, w, "FOTO", { name: "bad.jpg", inhalt: await foto(7) })).sha256);
    nurBereinigt.push((await fuegeExposeDateiHinzu(ed, w, "GRUNDRISS", { name: "plan.jpg", inhalt: await foto(8) })).sha256);
    const p = await legeUebergabeprotokollAn(ed, mv, { art: "EINZUG", datum: "2026-01-02" });
    await fuegeUebergabeFotoHinzu(ed, p.id, { name: "flur.jpg", inhalt: await foto(9) }, {});
    nurBereinigt.push((await db.protokollFoto.findFirstOrThrow()).sha256);
    const email = await db.email.create({ data: { gmailId: "g1", threadId: "t1", von: "Test", vonAdresse: "test@example.com", an: "", betreff: "Foto", datum: new Date(), text: "" } });
    const mail = await db.$transaction(async (tx) => legeEmailAnhangAb(tx, { emailId: email.id, ort: { art: "wohnung", id: w }, datei: { name: "mail.jpg", inhalt: await foto(10) }, datum: null }));
    if (mail.ok) nurBereinigt.push(mail.hash);

    // Eingang: das Bild bleibt in voller Auflösung, neu kodiert wird beim Zuordnen
    const { angelegt } = await legeInEingangAb(ed, [{ name: "geteilt.jpg", inhalt: await foto(11) }]);
    expect(await breite((await db.eingangsDatei.findUniqueOrThrow({ where: { id: angelegt[0] } })).sha256)).toBe(2600);
    neuKodiert.push((await ordneEingangZu(ed, angelegt[0], { kategorie: "SONSTIGES", wohnungId: w })).sha256);

    expect([neuKodiert.length, nurBereinigt.length]).toEqual([7, 4]);
    for (const h of neuKodiert) expect(await breite(h)).toBe(FOTO_KANTE);
    for (const h of nurBereinigt) expect(await breite(h)).toBe(2600);
    const alle = await dateien();
    // Das Original aus dem Eingang ist nach dem Zuordnen weg.
    expect(alle).toHaveLength(11);
    for (const d of alle) {
      expect(hatOrtsdaten(d)).toBe(false);
      expect((await sharp(d).metadata()).exif).toBeUndefined();
    }
  });

  it("„schon vorhanden“: dasselbe Foto erneut, auch wenn es vor dem Neu-Kodieren unverändert abgelegt wurde", async () => {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(ed);
    const roh = await gpsBild({ format: "jpeg", breite: 400, hoehe: 300 });
    const buche = async () => legeBuchungMitBelegAn(ed, { wohnungId: b.wohnungA.id, ...buchung }, await alsEineDatei(ed, [quelle(roh)], { feld: "belegDatei" }));
    const erste = await buche();
    const zweite = await buche();
    expect([erste.vorhanden, zweite.vorhanden, zweite.buchung.dokumentId]).toEqual([false, true, erste.buchung.dokumentId]);
    // Altbestand: das Dokument trägt den Hash der gesendeten Datei
    await db.dokument.update({ where: { id: erste.buchung.dokumentId! }, data: { sha256: sha256(roh) } });
    const dritte = await buche();
    expect([dritte.vorhanden, dritte.buchung.dokumentId]).toEqual([true, erste.buchung.dokumentId]);
    expect(await db.dokument.count()).toBe(1);
  });

  it("Eingang mit Zuschnitt: ersetzt das Bild erst mit dem Ablegen; Fehler lassen den Eintrag stehen; nie über Keys", async () => {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(ed);
    const lege = async (name: string, inhalt: Uint8Array) => (await legeInEingangAb(ed, [{ name, inhalt }])).angelegt[0];
    const hashVon = async (id: string) => (await db.eingangsDatei.findUniqueOrThrow({ where: { id } })).sha256;
    const id = await lege("scan.png", await gpsBild({ format: "png", breite: 900, hoehe: 600 }));
    const original = await hashVon(id);
    const zuschnitt = { name: "blob", inhalt: await gpsBild({ format: "jpeg", breite: 500, hoehe: 700 }) };
    const ziel = { kategorie: "KORRESPONDENZ", wohnungId: b.wohnungA.id };

    await expect(ordneEingangZu({ ...ed, art: "key" } as typeof ed, id, ziel, zuschnitt)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(ordneEingangZu(ed, id, ziel, { name: "x.jpg", inhalt: new TextEncoder().encode("kein Bild") })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(ordneEingangZu(ed, id, { ...ziel, abrechnungsRolle: "BELEG" }, zuschnitt)).rejects.toBeInstanceOf(EingabeFehler);
    expect([await hashVon(id), await dateiVorhanden(original), (await dateien()).length]).toEqual([original, true, 1]);

    const dok = await ordneEingangZu(ed, id, ziel, zuschnitt);
    expect([dok.dateiname, dok.mimeTyp, await breite(dok.sha256)]).toEqual(["scan.jpg", "image/jpeg", 500]);
    expect(await dateiVorhanden(original)).toBe(false);
    expect((await dateien()).map(hatOrtsdaten)).toEqual([false]);

    // PDF im Eingang: ein Zuschnitt passt nicht dazu
    const pdf = await lege("brief.txt", new TextEncoder().encode("Text"));
    await expect(ordneEingangZu(ed, pdf, ziel, zuschnitt)).rejects.toBeInstanceOf(EingabeFehler);
    await verwerfeEingang(ed, pdf);

    // Als Beleg buchen und mehrere zu einem PDF, je Bild mit oder ohne Zuschnitt
    const beleg = await lege("beleg.jpg", await gpsBild({ format: "jpeg", breite: 900, hoehe: 600, farbe: 1 }));
    const r = await bucheEingangAlsBeleg(ed, beleg, { wohnungId: b.wohnungA.id, ...buchung }, zuschnitt);
    expect(await breite((await db.dokument.findUniqueOrThrow({ where: { id: r.buchung.dokumentId! } })).sha256)).toBe(500);
    const s1 = await lege("s1.jpg", await gpsBild({ format: "jpeg", breite: 900, hoehe: 600, farbe: 2 }));
    const s2 = await lege("s2.jpg", await gpsBild({ format: "jpeg", breite: 900, hoehe: 600, farbe: 3 }));
    const pdfEintrag = await fuegeEingangZusammen(ed, [s1, s2], { titel: "Zwei Seiten" }, new Map([[s2, zuschnitt]]));
    const seiten = (await PDFDocument.load(await leseAbgelegteDatei(await hashVon(pdfEintrag.id)))).getPages().map((x) => (x.getWidth() > x.getHeight() ? "quer" : "hoch"));
    expect(seiten).toEqual(["quer", "hoch"]);
    expect((await dateien()).some(hatOrtsdaten)).toBe(false);
  });
});
