// Datenbank-Tests der Texterkennung (Paket „ocr“) mit nachgestellten Programmen: Job nach dem Textauszug, Ergebnis
// am Dokument, Fehler und Wiederholung, fehlendes Programm, Nachlauf gestaffelt und ohne Doppeltes, REST-Anstoß.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { RegelFehler, VerbotenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { planeTexterkennung } from "@/server/jobs/arten/texterkennung";
import { dokumente as dokumenteArt } from "@/server/schnittstellen/dokumente";
import { suche } from "@/server/dienste/suche";
import { setzeAufrufer } from "@/server/texterkennung/aufrufer";
import { pngKopf, testAufrufer, type TestProgramme } from "@/server/texterkennung/test-aufrufer";
import { vergissVerfuegbarkeit } from "@/server/texterkennung/verfuegbar";
import { holeDokument, legeDokumentAn } from "./dokumente";
import { testPdf } from "./test-pdf";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { starteTexterkennung, starteTexterkennungNachlauf, texterkennungStand } from "./texterkennung";
import { legeWohnobjektAn } from "./wohnobjekte";

const scan = testPdf(" ");

function programme(p: TestProgramme = {}) {
  const t = testAufrufer(p);
  setzeAufrufer(t.aufrufer);
  vergissVerfuegbarkeit();
  return t;
}

async function alleJobs(): Promise<string[]> {
  const r: string[] = [];
  for (let i = 0; i < 30; i++) {
    const e = await bearbeiteNaechstenJob();
    if (e === "leer") break;
    r.push(e);
  }
  return r;
}

/** Fehlgeschlagene Jobs sofort wieder fällig machen (statt auf die Wartezeit zu warten). */
async function sofortFaellig() {
  await db.job.updateMany({ where: { status: "OFFEN" }, data: { naechsterVersuchAm: new Date(Date.now() - 1000) } });
}

describe.skipIf(!hatTestDatenbank)("Texterkennung (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ablage-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => {
    setzeAufrufer();
    vergissVerfuegbarkeit();
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function objekt() {
    return legeWohnobjektAn(editor, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  }

  async function lade(titel: string, inhalt: Buffer, name: string, o: { id: string }, kategorie = "KORRESPONDENZ") {
    return legeDokumentAn(editor, { titel, kategorie, wohnobjektId: o.id }, { name, inhalt });
  }

  it("Scan: Auszug leer → Job Texterkennung → Text mit Herkunft, durchsuchbar; Text-PDF bleibt beim Auszug", async () => {
    programme({ seiten: 2, text: (n) => `Grundsteuerbescheid Seite ${n} Straßenreinigung Müllabfuhr` });
    const o = await objekt();
    const d = await lade("Bescheid", scan, "scan.pdf", o);
    const text = await lade("Brief", testPdf("Dies ist ein normaler Brief mit ausreichend viel Text auf der Seite."), "brief.pdf", o);
    expect(await alleJobs()).toEqual(["fertig", "fertig", "fertig"]);
    const erkannt = await holeDokument(editor, d.id);
    expect(erkannt).toMatchObject({ textQuelle: "TEXTERKENNUNG", ocrStatus: "FERTIG", ocrSeiten: 2, ocrSeitenGesamt: 2, ocrFehler: null });
    expect(erkannt.text).toContain("Straßenreinigung");
    expect(await holeDokument(editor, text.id)).toMatchObject({ textQuelle: "AUSZUG", ocrStatus: "KEINE" });
    const treffer = await suche(editor, { q: "Straßenreinigung" });
    const dok = treffer.gruppen.find((g) => g.quelle === "dokumente");
    expect(dok?.treffer[0]).toMatchObject({ id: d.id, untertitel: "scan.pdf · Text per Texterkennung" });
    // REST/MCP: Kennzeichen und Hinweis
    const aus = await dokumenteArt.hole!(editor, d.id, {});
    expect(aus).toMatchObject({ textQuelle: "TEXTERKENNUNG", ocrStatus: "FERTIG", texterkennung: { status: "FERTIG", seiten: 2, hinweis: "2 Seiten" } });
    expect((aus as { textHinweis?: string }).textHinweis).toContain("Texterkennung");
  });

  it("Bilder: Foto eines Briefs ja, Kategorie FOTO und kleine Bilder nicht", async () => {
    const t = programme();
    const o = await objekt();
    const brief = await lade("Brief", pngKopf(2400, 3200), "brief.png", o);
    const foto = await lade("Küche", pngKopf(2400, 3200), "kueche.png", o, "FOTO");
    const logo = await lade("Logo", pngKopf(120, 40), "logo.png", o);
    await alleJobs();
    expect(await holeDokument(editor, brief.id)).toMatchObject({ textQuelle: "TEXTERKENNUNG", ocrStatus: "FERTIG", ocrSeiten: 1 });
    expect(await holeDokument(editor, foto.id)).toMatchObject({ textQuelle: null, ocrStatus: "KEINE" });
    expect(await holeDokument(editor, logo.id)).toMatchObject({ ocrStatus: "FEHLER", ocrFehler: expect.stringContaining("zu klein") });
    expect(t.aufrufe.filter((a) => a.includes("stdout"))).toHaveLength(1);
  });

  it("ohne Programm: „nicht verfügbar“, nichts bricht; Anstoß 409 über REST", async () => {
    programme({ vorhanden: false });
    const o = await objekt();
    const d = await lade("Scan", scan, "scan.pdf", o);
    expect(await alleJobs()).toEqual(["fertig"]);
    expect(await holeDokument(editor, d.id)).toMatchObject({ ocrStatus: "NICHT_VERFUEGBAR", text: null });
    expect(await db.job.count({ where: { typ: "texterkennung" } })).toBe(0);
    await expect(starteTexterkennung(editor, d.id)).rejects.toBeInstanceOf(RegelFehler);
    const rest = dokumenteArt.unterpfade!.texterkennung.POST!(adminKey, d.id, new Request("http://localhost/x", { method: "POST" }));
    await expect(rest).rejects.toMatchObject({ status: 409 });
    await expect(starteTexterkennungNachlauf(admin)).rejects.toBeInstanceOf(ZugriffsFehler);
  });

  it("Zeitlimit endgültig; Fehler des Programms höchstens zweimal, dann FEHLER; erneut starten", async () => {
    programme({ zeitlimitBeiSeite: 1 });
    const o = await objekt();
    const a = await lade("A", scan, "a.pdf", o);
    await alleJobs();
    expect(await holeDokument(editor, a.id)).toMatchObject({ ocrStatus: "FEHLER", ocrFehler: expect.stringContaining("Zeitlimit") });

    const t = programme({ fehlerBeiSeite: 1 });
    const b = await lade("B", scan, "b.pdf", o);
    expect(await alleJobs()).toEqual(["fertig", "wiederholen"]);
    expect(await holeDokument(editor, b.id)).toMatchObject({ ocrStatus: "AUSSTEHEND" });
    await sofortFaellig();
    expect(await alleJobs()).toEqual(["fehler"]);
    expect(await holeDokument(editor, b.id)).toMatchObject({ ocrStatus: "FEHLER", ocrFehler: expect.stringContaining("Tesseract") });
    expect(t.aufrufe.filter((x) => x.includes("stdout"))).toHaveLength(2);

    programme();
    const job = await starteTexterkennung(adminKey, b.id);
    expect(job.neu).toBe(true);
    expect((await starteTexterkennung(editor, b.id)).neu).toBe(false); // kein Doppeltes
    await alleJobs();
    expect(await holeDokument(editor, b.id)).toMatchObject({ ocrStatus: "FERTIG", textQuelle: "TEXTERKENNUNG" });
    expect(await db.auditLog.count({ where: { aktion: "texterkennung", objektId: b.id } })).toBe(2);
    await expect(starteTexterkennung(viewer, b.id)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Text-PDF lässt sich nicht per Texterkennung überschreiben", async () => {
    programme();
    const o = await objekt();
    const d = await lade("Brief", testPdf("Dies ist ein normaler Brief mit ausreichend viel Text auf der Seite."), "brief.pdf", o);
    await alleJobs();
    await expect(starteTexterkennung(editor, d.id)).rejects.toThrow(/Textebene/);
  });

  it("Nachlauf: zählt, merkt vor, staffelt (höchstens 2 offen), mehrfach ohne Doppeltes", async () => {
    // Bestand ohne Programme anlegen (wie vor dem Update)
    programme({ vorhanden: false });
    const o = await objekt();
    for (let i = 0; i < 5; i++) await lade(`Scan ${i}`, testPdf(`${" ".repeat(i)}`), `scan${i}.pdf`, o);
    await lade("Foto", pngKopf(2000, 1500), "foto.png", o, "FOTO");
    await alleJobs();
    // Alt-Bestand: wie vor dem Paket (Status KEINE)
    await db.dokument.updateMany({ data: { ocrStatus: "KEINE", ocrFehler: null } });

    programme();
    const vorher = await texterkennungStand(admin);
    expect(vorher).toMatchObject({ ohneText: 6, geeignet: 5, nachlauf: 5, ausstehend: 0, verfuegbarkeit: { verfuegbar: true } });
    await expect(texterkennungStand(editor)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(starteTexterkennungNachlauf(adminKey)).rejects.toBeInstanceOf(VerbotenFehler);

    expect(await starteTexterkennungNachlauf(admin)).toEqual({ vorgemerkt: 5 });
    expect(await starteTexterkennungNachlauf(admin)).toEqual({ vorgemerkt: 0 });
    expect(await db.job.count({ where: { typ: "texterkennung" } })).toBe(0);

    expect(await planeTexterkennung()).toBe(2);
    expect(await planeTexterkennung()).toBe(0); // schon 2 offen
    expect(await db.job.count({ where: { typ: "texterkennung", status: "OFFEN" } })).toBe(2);
    await bearbeiteNaechstenJob();
    expect(await planeTexterkennung()).toBe(1);
    expect((await texterkennungStand(admin)).erkannt).toBe(1);

    for (let i = 0; i < 5; i++) {
      await alleJobs();
      await planeTexterkennung();
    }
    const nachher = await texterkennungStand(admin);
    expect(nachher).toMatchObject({ ohneText: 1, erkannt: 5, nachlauf: 0, ausstehend: 0, laeuft: 0 });
    expect(await db.job.count({ where: { typ: "texterkennung" } })).toBe(5);
    expect(await starteTexterkennungNachlauf(admin)).toEqual({ vorgemerkt: 0 });
    expect(await db.auditLog.count({ where: { aktion: "texterkennung_nachlauf" } })).toBe(3);
  });
});
