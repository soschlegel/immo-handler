// Datenbank-Test: Bereinigung eingebetteter Bilder und doppelter Dokumente (nur ADMIN, nichts automatisch,
// verwendete Dokumente nie Kandidaten, Datei bleibt, solange ein anderes Dokument sie nutzt).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { musterPng } from "@/server/gmail/muster-bilder";
import { dateiVorhanden, legeDateiAb, sha256 } from "@/server/speicher";
import { holeEmail } from "./emails";
import { bereinigeDokumente, listeBereinigungsKandidaten } from "./mail-bereinigung";
import { testPdf } from "./test-pdf";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";

describe.skipIf(!hatTestDatenbank)("Bereinigung aus dem E-Mail-Abruf (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-bereinigung-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  let zaehler = 0;
  async function bestand() {
    const objekt = await db.wohnobjekt.create({ data: { name: "WEG", strasse: "Weg 1", plz: "12345", ort: "Berlin" } });
    const mail = () =>
      db.email.create({
        data: { gmailId: `g${++zaehler}`, threadId: "t", von: "hv@x.de", vonAdresse: "hv@x.de", an: "ich@x.de", betreff: `Mail ${zaehler}`, datum: new Date(), text: "", wohnobjektId: objekt.id },
      });
    /** Dokument wie aus dem Import (Datei in der Ablage, Titel aus dem Dateinamen, am Ort der E-Mail). */
    const dok = async (emailId: string | null, dateiname: string, inhalt: Buffer, extra: Record<string, unknown> = {}) => {
      await legeDateiAb(inhalt);
      return db.dokument.create({
        data: {
          titel: dateiname.replace(/\.[^.]+$/, ""),
          kategorie: "KORRESPONDENZ",
          dateiname,
          mimeTyp: dateiname.endsWith(".pdf") ? "application/pdf" : "image/png",
          groesse: inhalt.length,
          sha256: sha256(inhalt),
          wohnobjektId: objekt.id,
          emailId,
          ...extra,
        },
      });
    };
    return { objekt, mail, dok };
  }

  it("Vorschau: kleine und wiederkehrende Bilder; Fotos und verwendete/bearbeitete Dokumente nie", async () => {
    const { objekt, mail, dok } = await bestand();
    const [m1, m2, m3] = [await mail(), await mail(), await mail()];
    const logo = await dok(m1.id, "image001.png", musterPng(180, 60, 12_000, 1));
    const banner = musterPng(900, 200, 120_000, 2); // groß, aber in drei E-Mails: Signatur
    const b1 = await dok(m1.id, "image002.png", banner);
    const b2 = await dok(m2.id, "image002.png", banner);
    const b3 = await dok(m3.id, "image002.png", banner);
    const foto = await dok(m2.id, "IMG_0001.png", musterPng(1600, 1200, 200_000, 3));
    // Klein, aber verwendet oder bearbeitet → nie Kandidat
    const k = (s: number) => musterPng(100, 40, 8_000, s);
    const umbenannt = await dok(m3.id, "image003.png", k(4), { titel: "Lageplan" });
    const umgehaengt = await dok(m3.id, "image004.png", k(5), { wohnobjektId: null });
    const freigegeben = await dok(m3.id, "image005.png", k(6), { fuerMieter: true });
    const beleg = await dok(m3.id, "image006.png", k(7));
    await db.buchung.create({ data: { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betragCent: 100, steuerrelevant: true, datum: new Date("2026-01-01"), dokumentId: beleg.id } });
    const vonHand = await dok(null, "skizze.png", k(8));
    // Paket „vorgang“: von Hand am Schaden → nie; nur mit der E-Mail mitgegangen → weiter Kandidat
    const schaden = await db.schaden.create({ data: { titel: "Riss", wohnobjektId: objekt.id, gemeldetAm: new Date("2026-01-01") } });
    const amSchaden = await dok(m3.id, "image007.png", k(9), { schadenId: schaden.id });
    const m4 = await mail();
    await db.email.update({ where: { id: m4.id }, data: { schadenId: schaden.id } });
    const mitgegangen = await dok(m4.id, "image008.png", k(10), { schadenId: schaden.id });

    const { bilder } = await listeBereinigungsKandidaten(admin);
    const ids = bilder.liste.map((b) => b.id).sort();
    expect(ids).toEqual([logo.id, b1.id, b2.id, b3.id, mitgegangen.id].sort());
    for (const x of [foto, umbenannt, umgehaengt, freigegeben, beleg, vonHand, amSchaden]) expect(ids).not.toContain(x.id);
    expect(bilder.liste.find((b) => b.id === logo.id)).toMatchObject({ abmessungen: { breite: 180, hoehe: 60 }, gruende: ["klein: 180 × 60 px", "Outlook-Name"] });
    expect(bilder.liste.find((b) => b.id === b1.id)!.gruende).toContain("gleiches Bild in 3 E-Mails");

    await expect(listeBereinigungsKandidaten(editor)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(listeBereinigungsKandidaten(adminKey)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Löschen nur der Auswahl, nur noch gültige Kandidaten; Vermerk an der E-Mail; Datei bleibt, solange genutzt", async () => {
    const { mail, dok } = await bestand();
    const [m1, m2, m3] = [await mail(), await mail(), await mail()];
    const banner = musterPng(900, 200, 120_000, 2);
    const b1 = await dok(m1.id, "image002.png", banner);
    const b2 = await dok(m2.id, "image002.png", banner);
    await dok(m3.id, "image002.png", banner);
    const logo = await dok(m1.id, "image001.png", musterPng(180, 60, 12_000, 1));
    // Inzwischen von Hand umbenannt: wird trotz Auswahl nicht gelöscht.
    await db.dokument.update({ where: { id: logo.id }, data: { titel: "Firmenlogo" } });

    await expect(bereinigeDokumente(editor, { art: "bilder", ids: [b1.id] })).rejects.toBeInstanceOf(VerbotenFehler);
    const r = await bereinigeDokumente(admin, { art: "bilder", ids: [b1.id, b2.id, logo.id, "gibtsnicht"] });
    expect(r).toEqual({ geloescht: 2, uebersprungen: 2 });
    expect(await db.dokument.findUnique({ where: { id: logo.id } })).not.toBeNull();
    expect(await dateiVorhanden(sha256(banner))).toBe(true); // m3 nutzt die Datei noch
    const e1 = await holeEmail(admin, m1.id);
    expect(e1.uebersprungeneAnhaenge).toEqual([expect.objectContaining({ name: "image002.png", art: "bereinigt", grund: expect.stringContaining("nachträglich entfernt") })]);
    expect(await db.auditLog.count({ where: { aktion: "loeschen", objektArt: "Dokument" } })).toBe(2);
  });

  it("Doppelte am selben Ort: das wertvollste bleibt, unbenutzte Duplikate löschbar, Verweis an der E-Mail", async () => {
    const { objekt, mail, dok } = await bestand();
    const pdf = Buffer.from(testPdf("Protokoll"));
    const m1 = await mail();
    const m2 = await mail();
    const original = await dok(null, "protokoll.pdf", pdf, { titel: "Protokoll ETV", kategorie: "PROTOKOLL" });
    const kopie1 = await dok(m1.id, "protokoll.pdf", pdf);
    const kopie2 = await dok(m2.id, "protokoll.pdf", pdf);
    await db.buchung.create({ data: { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betragCent: 100, steuerrelevant: true, datum: new Date("2026-01-01"), dokumentId: kopie2.id } });
    // Anderer Ort: keine Gruppe
    const w = await db.wohnung.create({ data: { wohnobjektId: objekt.id, bezeichnung: "WE 1" } });
    await dok(null, "protokoll.pdf", pdf, { wohnobjektId: null, wohnungId: w.id });

    const { doppelte } = await listeBereinigungsKandidaten(admin);
    expect(doppelte.liste).toHaveLength(1);
    // kopie2 ist Beleg (wertvoller als das Original) und bleibt; Original und kopie1 sind unbenutzt.
    expect(doppelte.liste[0].behalten.id).toBe(kopie2.id);
    expect(doppelte.liste[0].duplikate.map((d) => d.id).sort()).toEqual([original.id, kopie1.id].sort());

    const r = await bereinigeDokumente(admin, { art: "doppelte", ids: [kopie1.id, kopie2.id] });
    expect(r).toEqual({ geloescht: 1, uebersprungen: 1 });
    const e1 = await holeEmail(admin, m1.id);
    expect(e1.uebersprungeneAnhaenge).toEqual([expect.objectContaining({ art: "bereinigt", dokumentId: kopie2.id, dokument: expect.objectContaining({ id: kopie2.id }) })]);
    expect(await dateiVorhanden(sha256(pdf))).toBe(true);
    await expect(bereinigeDokumente(admin, { art: "quatsch", ids: [original.id] })).rejects.toThrow();
    await expect(bereinigeDokumente(admin, { art: "doppelte", ids: [] })).rejects.toThrow();
  });
});
