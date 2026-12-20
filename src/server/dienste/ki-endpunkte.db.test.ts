// Datenbank-Tests: KI-Endpunkte (Rechte, ein aktiver, Key-Schutz) und KI-Job gegen einen Schein-Server
// (ersetztes fetch).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { kiVerfuegbar } from "@/server/ki/aufruf";
import { setzeKiFetch } from "@/server/ki/http";
import { wirksamerEndpunkt } from "@/server/ki/wirksam";
import { holeDokument, legeDokumentAn, sendeDokumentAnKi } from "./dokumente";
import {
  aendereKiEndpunkt,
  kiZustand,
  legeKiEndpunktAn,
  listeKiEndpunkte,
  loescheKiEndpunkt,
  schalteKiEndpunkt,
  testeKiEndpunkt,
} from "./ki-endpunkte";
import { testPdf } from "./test-pdf";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

process.env.AUTH_SECRET ||= "test-geheimnis-fuer-ki-endpunkte";

const KEY = "sk-geheim-ABCDEFGHIJ0123456789wxyz";
const ollama = { name: "Ollama", art: "OPENAI_KOMPATIBEL", basisUrl: "http://localhost:11434/v1/", modell: "llama3.2", apiKey: KEY };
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
function scheinServer(antworten: (() => Response | Promise<Response>)[]) {
  const koerper: Record<string, unknown>[] = [];
  setzeKiFetch(async (_url, init) => {
    koerper.push(JSON.parse(String(init!.body)));
    const a = antworten.shift();
    if (!a) throw new TypeError("fetch failed");
    return a();
  });
  return koerper;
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

describe.skipIf(!hatTestDatenbank)("KI-Endpunkte (Datenbank)", () => {
  mitLeererDatenbank();
  const umgebung = { key: process.env.ANTHROPIC_API_KEY, modell: process.env.ANTHROPIC_MODEL };
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ki-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => {
    setzeKiFetch(null);
    if (umgebung.key === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = umgebung.key;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Rechte: EDITOR, VIEWER und Admin-Key dürfen nichts", async () => {
    const e = await legeKiEndpunktAn(admin, ollama);
    for (const wer of [editor, viewer, adminKey]) {
      await expect(listeKiEndpunkte(wer)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(kiZustand(wer)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(legeKiEndpunktAn(wer, ollama)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(aendereKiEndpunkt(wer, e.id, 1, ollama)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(schalteKiEndpunkt(wer, e.id, true)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(testeKiEndpunkt(wer, e.id)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(loescheKiEndpunkt(wer, e.id)).rejects.toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.kiEndpunkt.count()).toBe(1);
    expect((await db.kiEndpunkt.findFirstOrThrow()).aktiv).toBe(false);
  });

  it("Anlegen: Adresse vereinheitlicht, Key verschlüsselt, nie in Rückgabe oder AuditLog", async () => {
    const e = await legeKiEndpunktAn(admin, ollama);
    expect(e).toMatchObject({ basisUrl: "http://localhost:11434/v1", keyHinterlegt: true, keyEnde: "wxyz", aktiv: false, version: 1 });
    expect(JSON.stringify(e)).not.toContain(KEY.slice(0, 12));
    expect(e).not.toHaveProperty("apiKeyVerschluesselt");
    const roh = await db.kiEndpunkt.findUniqueOrThrow({ where: { id: e.id } });
    expect(roh.apiKeyVerschluesselt).toMatch(/^v1\./);
    expect(roh.apiKeyVerschluesselt).not.toContain(KEY);
    const liste = await listeKiEndpunkte(admin);
    expect(JSON.stringify(liste)).not.toContain(KEY.slice(0, 12));
    expect(JSON.stringify(liste)).not.toContain(roh.apiKeyVerschluesselt!);
    const audit = await db.auditLog.findMany({ where: { objektArt: "KiEndpunkt" } });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(KEY.slice(0, 12));
    expect(JSON.stringify(audit)).not.toContain(roh.apiKeyVerschluesselt!);
    expect(audit[0].details).toMatchObject({ name: "Ollama", zugangsdaten: "hinterlegt" });
  });

  it("Eingaben: Adresse Pflicht und geprüft, Anthropic braucht Key, Anthropic kann immer Dateien", async () => {
    for (const basisUrl of ["", "file:///etc/passwd", "http://u:p@localhost/v1", "http://h/v1?x=1"]) {
      const f = await legeKiEndpunktAn(admin, { ...ollama, basisUrl }).catch((x) => x);
      expect(f, basisUrl).toBeInstanceOf(EingabeFehler);
      expect(f.feldFehler.basisUrl).toBeTruthy();
    }
    const f = await legeKiEndpunktAn(admin, { name: "A", art: "ANTHROPIC", modell: "claude-opus-5-5" }).catch((x) => x);
    expect(f.feldFehler.apiKey).toMatch(/API-Key/);
    const a = await legeKiEndpunktAn(admin, { name: "A", art: "ANTHROPIC", modell: "claude-opus-5-5", apiKey: "sk-ant-1", basisUrl: "http://x" });
    expect(a).toMatchObject({ kannDateien: true, basisUrl: null, keyEnde: null });
    expect(await db.kiEndpunkt.count()).toBe(1);
  });

  it("Ändern: Key bleibt bei leerem Feld, neue Adresse verlangt neuen Key, Entfernen möglich, baseVersion", async () => {
    const e = await legeKiEndpunktAn(admin, ollama);
    const box = (await db.kiEndpunkt.findUniqueOrThrow({ where: { id: e.id } })).apiKeyVerschluesselt;
    const neu = await aendereKiEndpunkt(admin, e.id, 1, { ...ollama, name: "Ollama 2", basisUrl: "http://localhost:11434/v2", apiKey: "" });
    expect(neu).toMatchObject({ name: "Ollama 2", keyHinterlegt: true, keyEnde: "wxyz", version: 2 });
    expect((await db.kiEndpunkt.findUniqueOrThrow({ where: { id: e.id } })).apiKeyVerschluesselt).toBe(box);
    await expect(aendereKiEndpunkt(admin, e.id, 1, ollama)).rejects.toBeInstanceOf(KonfliktFehler);
    const anderesZiel = await aendereKiEndpunkt(admin, e.id, 2, { ...ollama, basisUrl: "http://boese.example/v1", apiKey: "" }).catch((x) => x);
    expect(anderesZiel).toBeInstanceOf(EingabeFehler);
    expect(anderesZiel.feldFehler.apiKey).toMatch(/neu eingeben/);
    const ohne = await aendereKiEndpunkt(admin, e.id, 2, { ...ollama, apiKey: "", keyEntfernen: "on" });
    expect(ohne).toMatchObject({ keyHinterlegt: false, keyEnde: null });
    const details = (await db.auditLog.findMany({ where: { objektArt: "KiEndpunkt", aktion: "aendern" }, orderBy: { zeitpunkt: "asc" } })).map((a) => a.details);
    expect(details.at(-1)).toMatchObject({ zugangsdaten: "entfernt" });
    expect(JSON.stringify(details)).not.toContain(KEY.slice(0, 12));
  });

  it("höchstens ein aktiver Endpunkt; Aktivieren deaktiviert den bisherigen; auch gleichzeitig", async () => {
    const a = await legeKiEndpunktAn(admin, ollama);
    const b = await legeKiEndpunktAn(admin, { ...ollama, name: "LM Studio", basisUrl: "http://localhost:1234/v1" });
    await schalteKiEndpunkt(admin, a.id, true);
    await schalteKiEndpunkt(admin, b.id, true);
    expect((await db.kiEndpunkt.findMany({ where: { aktiv: true } })).map((e) => e.id)).toEqual([b.id]);
    await Promise.all([schalteKiEndpunkt(admin, a.id, true), schalteKiEndpunkt(admin, b.id, true), schalteKiEndpunkt(admin, a.id, true)]);
    expect(await db.kiEndpunkt.count({ where: { aktiv: true } })).toBe(1);
    // Datenbank selbst verhindert einen zweiten aktiven (Teil-Eindeutigkeit).
    await expect(db.kiEndpunkt.updateMany({ data: { aktiv: true } })).rejects.toThrow();
    await schalteKiEndpunkt(admin, a.id, false);
    await schalteKiEndpunkt(admin, b.id, false);
    expect(await db.kiEndpunkt.count({ where: { aktiv: true } })).toBe(0);
  });

  it("wirksamerEndpunkt: aktiv → Datenbank; eingerichtet, keiner aktiv → keine KI; nichts → Umgebung", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-umgebung";
    expect(await wirksamerEndpunkt()).toMatchObject({ quelle: "umgebung" });
    expect((await kiZustand(admin)).satz).toMatch(/^Aus der Umgebung/);
    expect(await kiVerfuegbar()).toBe(true);
    const e = await legeKiEndpunktAn(admin, ollama);
    expect(await wirksamerEndpunkt()).toEqual({ quelle: "keine", endpunkteEingerichtet: true });
    expect(await kiVerfuegbar()).toBe(false);
    await schalteKiEndpunkt(admin, e.id, true);
    expect(await wirksamerEndpunkt()).toMatchObject({ quelle: "datenbank", endpunkt: { id: e.id } });
    expect((await kiZustand(admin)).satz).toBe("Aktiv: Ollama (OpenAI-kompatibel, Modell llama3.2)");
    await loescheKiEndpunkt(admin, e.id);
    expect(await wirksamerEndpunkt()).toMatchObject({ quelle: "umgebung" });
    delete process.env.ANTHROPIC_API_KEY;
    expect(await wirksamerEndpunkt()).toEqual({ quelle: "keine", endpunkteEingerichtet: false });
    expect((await kiZustand(admin)).satz).toBe("Keine KI eingerichtet");
  });

  it("Verbindung testen: Ergebnis am Endpunkt, Key nicht in Meldung oder AuditLog, auch wenn der Server ihn zurückgibt", async () => {
    const e = await legeKiEndpunktAn(admin, ollama);
    scheinServer([() => chat("OK")]);
    expect(await testeKiEndpunkt(admin, e.id)).toMatchObject({ ok: true });
    scheinServer([
      () => new Response(JSON.stringify({ error: { message: `invalid key, got Authorization: Bearer ${KEY}` } }), { status: 401 }),
    ]);
    const t = await testeKiEndpunkt(admin, e.id);
    expect(t.ok).toBe(false);
    expect(t.meldung).toMatch(/HTTP 401/);
    expect(t.meldung).not.toContain(KEY.slice(0, 12));
    const gespeichert = await db.kiEndpunkt.findUniqueOrThrow({ where: { id: e.id } });
    expect(gespeichert).toMatchObject({ letzterTestOk: false });
    expect(gespeichert.letzterTestMeldung).not.toContain(KEY.slice(0, 12));
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain(KEY.slice(0, 12));
    expect(JSON.stringify(await listeKiEndpunkte(admin))).not.toContain(KEY.slice(0, 12));
  });

  describe("KI-Job mit OpenAI-kompatiblem Endpunkt (ersetztes fetch)", () => {
    async function bereit(kannDateien = false) {
      const e = await legeKiEndpunktAn(admin, { ...ollama, kannDateien: kannDateien ? "on" : "" });
      await schalteKiEndpunkt(admin, e.id, true);
      const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
      const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
      return { e, wohnung };
    }

    it("Erfolg: Text geht an das Modell, Ergebnis und Auswerter am Dokument", async () => {
      const { wohnung } = await bereit();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: testPdf("Hausgeld 2025 Summe 1000") });
      await alleJobs(); // Text auslesen
      const koerper = scheinServer([() => chat(JSON.stringify(kiAntwort))]);
      await sendeDokumentAnKi(editor, dok.id);
      expect(await alleJobs()).toEqual(["fertig"]);
      const d = await holeDokument(viewer, dok.id);
      expect(d).toMatchObject({ kiStatus: "FERTIG", kiAuswerter: "Ollama (llama3.2)", kiFehler: null, kiZusammenfassung: "Nachzahlung von 100 €." });
      expect(JSON.stringify(koerper[0])).toContain("Hausgeld 2025 Summe 1000");
      expect(JSON.stringify(koerper[0])).not.toContain("base64");
      expect(koerper[0]).not.toHaveProperty("tools");
    });

    it("400 → zweiter Versuch im JSON-Modus → Erfolg", async () => {
      const { wohnung } = await bereit();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: testPdf("Abrechnung") });
      await alleJobs();
      const koerper = scheinServer([() => new Response("{}", { status: 400 }), () => chat("```json\n" + JSON.stringify(kiAntwort) + "\n```")]);
      await sendeDokumentAnKi(editor, dok.id);
      expect(await alleJobs()).toEqual(["fertig"]);
      expect(koerper.map((k) => (k.response_format as { type: string }).type)).toEqual(["json_schema", "json_object"]);
      expect((await holeDokument(viewer, dok.id)).kiStatus).toBe("FERTIG");
    });

    it("nicht erreichbar → zurückgestellt ohne Versuch, Hinweis am Dokument; nach 24 h FEHLER", async () => {
      const { wohnung } = await bereit();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: testPdf("Abrechnung") });
      await alleJobs();
      scheinServer([]); // jede Anfrage: Netzfehler
      await sendeDokumentAnKi(editor, dok.id);
      for (let i = 0; i < 8; i++) {
        expect(await alleJobs()).toEqual(["zurueckgestellt"]);
        await db.job.updateMany({ where: { typ: "ki-auswertung" }, data: { naechsterVersuchAm: new Date(0) } });
      }
      const job = await db.job.findFirstOrThrow({ where: { typ: "ki-auswertung" } });
      expect(job).toMatchObject({ status: "OFFEN", versuche: 0 });
      expect(job.fehler).toMatch(/nicht erreichbar.*Neuer Versuch/);
      const laufend = await holeDokument(viewer, dok.id);
      expect(laufend.kiStatus).toBe("LAEUFT");
      expect(laufend.kiFehler).toMatch(/nicht erreichbar/);

      await db.job.update({ where: { id: job.id }, data: { erstelltAm: new Date(Date.now() - 25 * 3600_000) } });
      expect(await alleJobs()).toEqual(["fehler"]);
      const d = await holeDokument(viewer, dok.id);
      expect(d.kiStatus).toBe("FEHLER");
      expect(d.kiFehler).toMatch(/Seit über 24 Stunden/);
    });

    it("ohne auslesbaren Text (Scan) und ohne Dateien → schon beim Senden abgelehnt (Paket „textki“), keine Anfrage", async () => {
      const { wohnung } = await bereit();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "scan.pdf", inhalt: testPdf("") });
      await alleJobs(); // ohne Programme: Texterkennung nicht verfügbar
      const koerper = scheinServer([]);
      const f = await sendeDokumentAnKi(editor, dok.id).catch((x: unknown) => x);
      expect(f).toBeInstanceOf(RegelFehler);
      expect((f as Error).message).toMatch(/keine Dateien lesen\. Auf diesem Server gibt es keine Texterkennung/);
      expect(koerper).toHaveLength(0);
      expect(await db.job.count({ where: { typ: "ki-auswertung" } })).toBe(0);
    });

    it("Text-PDF, dessen Text noch nicht ausgelesen ist: Auswertung liest ihn selbst (wie bisher)", async () => {
      const { wohnung } = await bereit();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: testPdf("Hausgeld 2025 Summe 1000") });
      const koerper = scheinServer([() => chat(JSON.stringify(kiAntwort))]);
      await sendeDokumentAnKi(editor, dok.id);
      await alleJobs();
      expect(JSON.stringify(koerper[0])).toContain("Hausgeld 2025 Summe 1000");
      expect(await holeDokument(viewer, dok.id)).toMatchObject({ kiStatus: "FERTIG", kiGrundlage: "TEXT" });
    });

    it("Bild an Endpunkt ohne Dateien wird schon beim Senden abgelehnt", async () => {
      const { wohnung } = await bereit();
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "foto.png", inhalt: png });
      await expect(sendeDokumentAnKi(editor, dok.id)).rejects.toBeInstanceOf(RegelFehler);
    });

    it("abgelehnt (401) → sofort FEHLER, Meldung am Dokument ohne Key", async () => {
      const { wohnung } = await bereit();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: testPdf("Abrechnung") });
      await alleJobs();
      scheinServer([() => new Response(JSON.stringify({ error: { message: `Bearer ${KEY} ungültig` } }), { status: 401 })]);
      await sendeDokumentAnKi(editor, dok.id);
      expect(await alleJobs()).toEqual(["fehler"]);
      const d = await holeDokument(viewer, dok.id);
      expect(d.kiFehler).toMatch(/HTTP 401/);
      expect(d.kiFehler).not.toContain(KEY.slice(0, 12));
      expect(JSON.stringify(await db.job.findMany())).not.toContain(KEY.slice(0, 12));
    });

    it("kein aktiver Endpunkt → Senden abgelehnt", async () => {
      const { e, wohnung } = await bereit();
      await schalteKiEndpunkt(admin, e.id, false);
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: testPdf("x") });
      const f = await sendeDokumentAnKi(editor, dok.id).catch((x) => x);
      expect(f).toBeInstanceOf(RegelFehler);
      expect(f.message).toMatch(/nicht eingerichtet/);
    });
  });
});
