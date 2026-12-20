// Datenbank-Tests (Paket „textki“): erkannter Text an die KI mit nachgestellten Programmen der Texterkennung und einem
// Schein-Server als OpenAI-kompatiblem Endpunkt (ersetztes fetch). Endpunkt ohne Dateien + erkannter Text, ohne Text,
// Texterkennung ausstehend/gescheitert; Endpunkt mit Dateien bekommt weiter die Datei; TIFF immer als Text.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { setzeKiFetch } from "@/server/ki/http";
import { dokumente as dokumenteArt } from "@/server/schnittstellen/dokumente";
import { setzeAufrufer } from "@/server/texterkennung/aufrufer";
import { pngKopf, testAufrufer, tiffKopf, type TestProgramme } from "@/server/texterkennung/test-aufrufer";
import { vergissVerfuegbarkeit } from "@/server/texterkennung/verfuegbar";
import { kiVorschlaegeFuerAbrechnung } from "./abrechnung-ki";
import { legeAbrechnungAn } from "./abrechnungen";
import { holeDokument, legeDokumentAn, sendeDokumentAnKi } from "./dokumente";
import { legeKiEndpunktAn, schalteKiEndpunkt } from "./ki-endpunkte";
import { suche } from "./suche";
import { testPdf } from "./test-pdf";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

process.env.AUTH_SECRET ||= "test-geheimnis-fuer-ki-texterkennung";

const ollama = { name: "Ollama", art: "OPENAI_KOMPATIBEL", basisUrl: "http://localhost:11434/v1/", modell: "llama3.2", apiKey: "sk-test-1234567890" };
const OCR_TEXT = "Hausgeldabrechnung 2025 Lindenstraße Nachzahlung 123,45 Euro Müller";
const kiAntwort = {
  art: "HAUSGELD",
  titel: "Hausgeld 2025",
  jahr: 2025,
  zeitraumVon: "2025-01-01",
  zeitraumBis: "2025-12-31",
  absender: "HV",
  gesamtbetrag: 1000,
  umlagefaehig: 600,
  nichtUmlagefaehig: 400,
  vorauszahlungen: 900,
  ergebnis: 100,
  posten: [{ bezeichnung: "Wasser", betrag: 600, umlagefaehig: true, schluessel: null }],
  hinweise: null,
  zusammenfassung: "Nachzahlung von 100 €.",
};

function chat(content: string) {
  return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content } }] }), { status: 200 });
}

/** Schein-Server: beantwortet Anfragen der Reihe nach und merkt sich die Körper. */
function scheinServer(antworten: (() => Response)[]) {
  const koerper: Record<string, unknown>[] = [];
  setzeKiFetch(async (_url, init) => {
    koerper.push(JSON.parse(String(init!.body)));
    const a = antworten.shift();
    if (!a) throw new TypeError("fetch failed");
    return a();
  });
  return koerper;
}

function programme(p: TestProgramme = {}) {
  setzeAufrufer(testAufrufer({ text: () => OCR_TEXT, ...p }).aufrufer);
  vergissVerfuegbarkeit();
}

async function alleJobs(): Promise<string[]> {
  const r: string[] = [];
  for (let i = 0; i < 20; i++) {
    const x = await bearbeiteNaechstenJob();
    if (x === "leer") break;
    r.push(x);
  }
  return r;
}

/** Nur den nächsten Job (z. B. „Text auslesen“, damit die Texterkennung danach aussteht). */
async function einJob() {
  return bearbeiteNaechstenJob();
}

describe.skipIf(!hatTestDatenbank)("KI mit erkanntem Text (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ki-ocr-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => {
    setzeKiFetch(null);
    setzeAufrufer();
    vergissVerfuegbarkeit();
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function bereit(kannDateien: boolean) {
    const e = await legeKiEndpunktAn(admin, { ...ollama, kannDateien: kannDateien ? "on" : "" });
    await schalteKiEndpunkt(admin, e.id, true);
    const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
    return { wohnung };
  }

  async function lade(wohnungId: string, name: string, inhalt: Buffer, kategorie = "ABRECHNUNG") {
    return legeDokumentAn(editor, { kategorie, wohnungId }, { name, inhalt });
  }

  it("Endpunkt ohne Dateien + Foto mit erkanntem Text: der Text geht mit Hinweis, Grundlage am Ergebnis", async () => {
    programme();
    const { wohnung } = await bereit(false);
    const dok = await lade(wohnung.id, "foto.png", pngKopf(2000, 1500));
    expect(await alleJobs()).toEqual(["fertig", "fertig"]); // Text auslesen, Texterkennung
    const koerper = scheinServer([() => chat(JSON.stringify(kiAntwort))]);
    await sendeDokumentAnKi(editor, dok.id);
    expect(await alleJobs()).toEqual(["fertig"]);
    const gesendet = JSON.stringify(koerper[0]);
    expect(gesendet).toContain("Lindenstraße");
    expect(gesendet).toContain("Per Texterkennung (OCR)");
    expect(gesendet).toContain("kann Lesefehler enthalten");
    expect(gesendet).not.toContain("base64");
    const d = await holeDokument(viewer, dok.id);
    expect(d).toMatchObject({ kiStatus: "FERTIG", kiGrundlage: "TEXTERKENNUNG" });
    const aus = (await dokumenteArt.hole!(editor, dok.id, {})) as { kiGrundlage: string; kiHinweis?: string };
    expect(aus.kiGrundlage).toBe("TEXTERKENNUNG");
    expect(aus.kiHinweis).toMatch(/per Texterkennung gelesene Text/);
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "ki_senden" } });
    expect(audit.details).toMatchObject({ grundlage: "TEXTERKENNUNG" });
  });

  it("Endpunkt ohne Dateien + gescanntes PDF mit erkanntem Text: Text statt Ablehnung; Vorschlag an der Abrechnung mit Grundlage", async () => {
    programme({ seiten: 1 });
    const { wohnung } = await bereit(false);
    const abrechnung = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: "2025" });
    const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", abrechnungId: abrechnung.id }, { name: "scan.pdf", inhalt: testPdf(" ") });
    expect(await alleJobs()).toEqual(["fertig", "fertig"]);
    const koerper = scheinServer([() => chat(JSON.stringify(kiAntwort))]);
    await sendeDokumentAnKi(editor, dok.id);
    expect(await alleJobs()).toEqual(["fertig"]);
    expect(JSON.stringify(koerper[0])).toContain("Per Texterkennung (OCR)");
    const vorschlaege = await kiVorschlaegeFuerAbrechnung(viewer, abrechnung.id);
    expect(vorschlaege[0]).toMatchObject({ dokumentId: dok.id, grundlage: "TEXTERKENNUNG" });
  });

  it("ohne Text: Texterkennung ausstehend → Hinweis „abwarten“ statt Job", async () => {
    programme();
    const { wohnung } = await bereit(false);
    const dok = await lade(wohnung.id, "foto.png", pngKopf(2000, 1500));
    expect(await einJob()).toBe("fertig"); // nur Text auslesen → Texterkennung geplant
    expect((await holeDokument(viewer, dok.id)).ocrStatus).toBe("AUSSTEHEND");
    const f = await sendeDokumentAnKi(editor, dok.id).catch((x: unknown) => x);
    expect(f).toBeInstanceOf(RegelFehler);
    expect((f as Error).message).toMatch(/Texterkennung läuft noch – bitte abwarten/);
    expect(await db.job.count({ where: { typ: "ki-auswertung" } })).toBe(0);
  });

  it("ohne Text: Texterkennung noch nicht gelaufen → „abwarten oder starten“; gescheitert → „erneut starten“", async () => {
    const { wohnung } = await bereit(false);
    const neu = await lade(wohnung.id, "foto.png", pngKopf(2000, 1500));
    await expect(sendeDokumentAnKi(editor, neu.id)).rejects.toThrow(/erst die Texterkennung abwarten .* oder unter „Ausgelesener Text“ starten/);
    programme({ fehlerBeiSeite: 1 });
    await alleJobs();
    await db.job.updateMany({ where: { status: "OFFEN" }, data: { naechsterVersuchAm: new Date(Date.now() - 1000) } });
    await alleJobs();
    expect((await holeDokument(viewer, neu.id)).ocrStatus).toBe("FEHLER");
    await expect(sendeDokumentAnKi(editor, neu.id)).rejects.toThrow(/gescheitert – unter „Ausgelesener Text“ erneut starten/);
  });

  it("ohne Text und ohne Texterkennung auf dem Server: verständliche Ablehnung", async () => {
    programme({ vorhanden: false });
    const { wohnung } = await bereit(false);
    const dok = await lade(wohnung.id, "scan.pdf", testPdf(""));
    await alleJobs();
    const koerper = scheinServer([]);
    await expect(sendeDokumentAnKi(editor, dok.id)).rejects.toThrow(/keine Dateien lesen\. Auf diesem Server gibt es keine Texterkennung/);
    expect(koerper).toHaveLength(0);
  });

  it("Endpunkt mit Dateien: Foto und Scan gehen als Datei, nicht als erkannter Text", async () => {
    programme({ seiten: 1 });
    const { wohnung } = await bereit(true);
    const foto = await lade(wohnung.id, "foto.png", pngKopf(2000, 1500));
    const scan = await lade(wohnung.id, "scan.pdf", testPdf(" "));
    await alleJobs();
    expect((await holeDokument(viewer, scan.id)).textQuelle).toBe("TEXTERKENNUNG");
    const koerper = scheinServer([() => chat(JSON.stringify(kiAntwort)), () => chat(JSON.stringify(kiAntwort))]);
    await sendeDokumentAnKi(editor, foto.id);
    await sendeDokumentAnKi(editor, scan.id);
    expect(await alleJobs()).toEqual(["fertig", "fertig"]);
    const [a, b] = koerper.map((k) => JSON.stringify(k));
    expect(a).toContain("data:image/png;base64,");
    expect(b).toContain("data:application/pdf;base64,");
    for (const k of [a, b]) expect(k).not.toContain("Lindenstraße");
    expect(await holeDokument(viewer, foto.id)).toMatchObject({ kiGrundlage: "DATEI" });
    expect(await holeDokument(viewer, scan.id)).toMatchObject({ kiGrundlage: "DATEI" });
  });

  it("TIFF: Upload, Texterkennung mehrseitig, Suche findet es; an die KI immer als erkannter Text", async () => {
    programme();
    const { wohnung } = await bereit(true);
    const a4 = { breite: 2480, hoehe: 3508 };
    const dok = await lade(wohnung.id, "Scan 2025.tif", tiffKopf([a4, a4, a4]), "KORRESPONDENZ");
    expect(dok.mimeTyp).toBe("image/tiff");
    expect(await alleJobs()).toEqual(["fertig", "fertig"]);
    expect(await holeDokument(viewer, dok.id)).toMatchObject({ textQuelle: "TEXTERKENNUNG", ocrStatus: "FERTIG", ocrSeiten: 3, ocrSeitenGesamt: 3 });
    const treffer = await suche(editor, { q: "Lindenstraße" });
    expect(treffer.gruppen.find((g) => g.quelle === "dokumente")?.treffer[0]).toMatchObject({ id: dok.id });
    const koerper = scheinServer([() => chat(JSON.stringify(kiAntwort))]);
    await sendeDokumentAnKi(editor, dok.id);
    expect(await alleJobs()).toEqual(["fertig"]);
    expect(JSON.stringify(koerper[0])).toContain("Per Texterkennung (OCR)");
    expect(JSON.stringify(koerper[0])).not.toContain("image/tiff");
    expect(await holeDokument(viewer, dok.id)).toMatchObject({ kiGrundlage: "TEXTERKENNUNG" });
  });

  it("TIFF darf kein Foto und kein Grundriss sein (Exposé-PDF erwartet JPEG/PNG/WebP)", async () => {
    const { wohnung } = await bereit(true);
    const tiff = tiffKopf([{ breite: 2480, hoehe: 3508 }]);
    for (const [name, kategorie, meldung] of [
      ["a.tif", "FOTO", /Foto muss ein Bild sein/],
      ["b.tiff", "GRUNDRISS", /Grundriss muss/],
    ] as const) {
      const f = await lade(wohnung.id, name, tiff, kategorie).catch((x: unknown) => x);
      expect(f).toBeInstanceOf(EingabeFehler);
      expect((f as EingabeFehler).feldFehler.kategorie).toMatch(meldung);
    }
  });
});
