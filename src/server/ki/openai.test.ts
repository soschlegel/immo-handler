import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { EndgueltigerFehler, ZurueckstellenFehler } from "@/server/jobs/registry";
import type { AufrufEndpunkt } from "./endpunkt";
import { KI_JSON_SCHEMA } from "./ergebnis";
import { fehlertextAus, klassifiziere, setzeKiFetch, verdecke } from "./http";
import { baueInhalt, baueOpenAiAnfrage, jsonAusText, leseOpenAiAntwort, OHNE_TEXT_MELDUNG, openAiAufruf, testeOpenAi } from "./openai";

const KEY = "sk-test-0123456789abcdefGEHEIM";
const endpunkt: AufrufEndpunkt = {
  name: "Schein",
  art: "OPENAI_KOMPATIBEL",
  basisUrl: "http://localhost:9/v1",
  modell: "mini",
  apiKey: KEY,
  kannDateien: false,
};
const pdf = { inhalt: Buffer.from("%PDF-1.4 …"), mimeTyp: "application/pdf", text: "Hausgeld 2025\nSumme 100,00" };
const scan = { ...pdf, text: null };
const bild = { inhalt: Buffer.from([0x89, 0x50, 0x4e, 0x47]), mimeTyp: "image/png", text: null };
const ergebnis = { art: "HAUSGELD", zusammenfassung: "ok" };

function chat(content: unknown, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ choices: [{ finish_reason: "stop", message: { role: "assistant", content, ...extra } }] });
}

/** Schein-Server als ersetztes fetch: protokolliert Anfragen und antwortet der Reihe nach. */
function scheinServer(antworten: (Response | Error)[]) {
  const anfragen: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
  setzeKiFetch(async (url, init) => {
    anfragen.push({ url: String(url), init: init!, body: JSON.parse(String(init!.body)) });
    const a = antworten.shift();
    if (!a) throw new Error("keine Antwort mehr");
    if (a instanceof Error) throw a;
    return a;
  });
  return anfragen;
}

afterEach(() => setzeKiFetch(null));

/** Fehler eines Aufrufs, der scheitern muss. */
async function fehlerVon(p: Promise<unknown>): Promise<Error> {
  return p.then(
    () => {
      throw new Error("Aufruf ist nicht gescheitert");
    },
    (x: Error) => x,
  );
}

describe("Aufbau der Anfrage", () => {
  it("ohne Dateien: PDF als ausgelesener Text, Bild und Scan → verständlicher Fehler", () => {
    const teile = baueInhalt(pdf, false);
    expect(teile[0]).toMatchObject({ type: "text", text: expect.stringContaining("Hausgeld 2025") });
    expect(JSON.stringify(teile)).not.toContain("base64");
    expect(() => baueInhalt(scan, false)).toThrow(OHNE_TEXT_MELDUNG);
    expect(() => baueInhalt(bild, false)).toThrow(EndgueltigerFehler);
    expect(() => baueInhalt(bild, false)).toThrow(/keine Dateien lesen/);
  });

  it("mit Dateien: Bild als Bildteil, PDF mit Text als Text, PDF ohne Text als Datei", () => {
    expect(baueInhalt(bild, true)[0]).toEqual({ type: "image_url", image_url: { url: "data:image/png;base64,iVBORw==" } });
    expect(baueInhalt(pdf, true)[0]).toMatchObject({ type: "text" });
    expect(baueInhalt(scan, true)[0]).toMatchObject({
      type: "file",
      file: { filename: "dokument.pdf", file_data: expect.stringMatching(/^data:application\/pdf;base64,/) },
    });
  });

  it("Klartext, leerer Text und unbekannter Typ", () => {
    const txt = { inhalt: Buffer.from("Brief"), mimeTyp: "text/plain", text: null };
    expect(baueInhalt(txt, false)[0]).toMatchObject({ type: "text", text: expect.stringContaining("Brief") });
    // Paket „textki“: erkannter Text bei Endpunkten ohne Dateien, mit Hinweis; mit Dateien bleibt die Datei
    const ocrBild = { ...bild, text: "Rechnung 99,00", textQuelle: "TEXTERKENNUNG" as const };
    expect(baueInhalt(ocrBild, false)[0]).toMatchObject({ type: "text", text: expect.stringMatching(/^Per Texterkennung \(OCR\)[\s\S]*Rechnung 99,00/) });
    expect(baueInhalt(ocrBild, true)[0]).toMatchObject({ type: "image_url" });
    const ocrScan = { ...pdf, textQuelle: "TEXTERKENNUNG" as const };
    expect(baueInhalt(ocrScan, true)[0]).toMatchObject({ type: "file" });
    expect(baueInhalt(ocrScan, false)[0]).toMatchObject({ type: "text", text: expect.stringContaining("Lesefehler") });
    const tiff = { inhalt: Buffer.from("II*\u0000"), mimeTyp: "image/tiff", text: "Scan", textQuelle: "TEXTERKENNUNG" as const };
    expect(baueInhalt(tiff, true)[0]).toMatchObject({ type: "text", text: expect.stringContaining("Scan") });
    expect(() => baueInhalt({ ...tiff, text: null }, true)).toThrow(/TIFF/);
    expect(() => baueInhalt({ ...txt, inhalt: Buffer.from("  ") }, false)).toThrow(/leer/);
    expect(() => baueInhalt({ inhalt: Buffer.from("x"), mimeTyp: "application/zip", text: null }, true)).toThrow(/Dateityp/);
  });

  it("Schema-Modus: response_format json_schema; JSON-Modus: json_object und Schema in der Anweisung; keine Werkzeuge", () => {
    const a = baueOpenAiAnfrage(pdf, endpunkt, "schema");
    expect(a).toMatchObject({ model: "mini", stream: false, response_format: { type: "json_schema", json_schema: { name: "abrechnung", strict: true, schema: KI_JSON_SCHEMA } } });
    expect(a).not.toHaveProperty("tools");
    expect(a.messages[0]).toMatchObject({ role: "system" });
    expect(String(a.messages[0].content)).not.toContain('"posten"');
    const b = baueOpenAiAnfrage(pdf, endpunkt, "json");
    expect(b.response_format).toEqual({ type: "json_object" });
    expect(String(b.messages[0].content)).toContain('"posten"');
    expect(b).not.toHaveProperty("tools");
  });
});

describe("Auswertung der Antwort", () => {
  it("JSON aus Inhalt, auch mit Codezaun, Denk-Block oder Text drumherum", () => {
    expect(leseOpenAiAntwort(chat(JSON.stringify(ergebnis)))).toEqual(ergebnis);
    expect(jsonAusText('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonAusText('<think>hm {x}</think>\n{"a":2}')).toEqual({ a: 2 });
    expect(jsonAusText('Hier: {"a":3} fertig')).toEqual({ a: 3 });
    expect(leseOpenAiAntwort(chat([{ type: "text", text: '{"a":4}' }]))).toEqual({ a: 4 });
  });

  it("Ablehnung, Abbruch, leere oder kaputte Antwort → endgültig", () => {
    expect(() => leseOpenAiAntwort(chat(null, { refusal: "Nein." }))).toThrow(/abgelehnt/);
    expect(() => leseOpenAiAntwort(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "{" } }] }))).toThrow(/zu lang/);
    expect(() => leseOpenAiAntwort(chat(""))).toThrow(/Keine Antwort/);
    expect(() => leseOpenAiAntwort("<html>")).toThrow(EndgueltigerFehler);
    expect(() => leseOpenAiAntwort(chat("kein json"))).toThrow(/kein gültiges JSON/);
  });

  it("Fehlerklassen nach Status", () => {
    expect([200, 302, 400, 401, 403, 404, 408, 429, 500, 503].map(klassifiziere)).toEqual([
      "ok",
      "weiterleitung",
      "abgelehnt",
      "abgelehnt",
      "abgelehnt",
      "abgelehnt",
      "nicht-erreichbar",
      "nicht-erreichbar",
      "nicht-erreichbar",
      "nicht-erreichbar",
    ]);
  });

  it("verdeckt Key und Bearer-Kopf in Fehlermeldungen", () => {
    const echo = JSON.stringify({ error: { message: `bad auth: Authorization: Bearer ${KEY} (key ${KEY.slice(0, 15)})` } });
    const t = fehlertextAus(echo, KEY);
    expect(t).not.toContain("0123456789");
    expect(t).toContain("[verdeckt]");
    expect(verdecke(`x ${KEY} y`, KEY)).toBe("x [verdeckt] y");
  });
});

describe("Aufruf gegen Schein-Server (ersetztes fetch)", () => {
  it("Erfolg: POST {basisUrl}/chat/completions mit Bearer-Key, ohne Weiterleitung", async () => {
    const anfragen = scheinServer([new Response(chat(JSON.stringify(ergebnis)), { status: 200 })]);
    expect(await openAiAufruf(pdf, endpunkt)).toEqual(ergebnis);
    expect(anfragen).toHaveLength(1);
    expect(anfragen[0].url).toBe("http://localhost:9/v1/chat/completions");
    expect(anfragen[0].init.redirect).toBe("manual");
    expect((anfragen[0].init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
    expect(anfragen[0].body.response_format).toMatchObject({ type: "json_schema" });
  });

  it("400 auf JSON-Schema → zweiter Versuch im JSON-Modus", async () => {
    const anfragen = scheinServer([
      new Response(JSON.stringify({ error: { message: "response_format json_schema not supported" } }), { status: 400 }),
      new Response(chat(JSON.stringify(ergebnis)), { status: 200 }),
    ]);
    expect(await openAiAufruf(pdf, endpunkt)).toEqual(ergebnis);
    expect(anfragen.map((a) => (a.body.response_format as { type: string }).type)).toEqual(["json_schema", "json_object"]);
  });

  it("400 auch im zweiten Versuch → endgültig, Meldung ohne Key", async () => {
    scheinServer([
      new Response("{}", { status: 400 }),
      new Response(JSON.stringify({ error: `kaputt, Authorization: Bearer ${KEY}` }), { status: 400 }),
    ]);
    const e = await fehlerVon(openAiAufruf(pdf, endpunkt));
    expect(e).toBeInstanceOf(EndgueltigerFehler);
    expect(e.message).toMatch(/lehnt die Anfrage ab \(HTTP 400\)/);
    expect(e.message).not.toContain(KEY);
    expect(e.message).not.toContain("0123456789");
  });

  it("401/403/404 → sofort endgültig, kein zweiter Versuch", async () => {
    for (const status of [401, 403, 404]) {
      const anfragen = scheinServer([new Response(JSON.stringify({ error: { message: `echo ${KEY}` } }), { status })]);
      const e = await fehlerVon(openAiAufruf(pdf, endpunkt));
      expect(e).toBeInstanceOf(EndgueltigerFehler);
      expect(e.message).toContain(`HTTP ${status}`);
      expect(e.message).not.toContain(KEY);
      expect(anfragen).toHaveLength(1);
    }
  });

  it("Netzfehler, 5xx, 429 → zurückstellen", async () => {
    for (const antwort of [new TypeError("fetch failed"), new Response("", { status: 503 }), new Response("", { status: 429 })]) {
      scheinServer([antwort]);
      const e = await fehlerVon(openAiAufruf(pdf, endpunkt));
      expect(e).toBeInstanceOf(ZurueckstellenFehler);
      expect(e.message).toMatch(/nicht erreichbar/);
    }
  });

  it("zu große Antwort → endgültig", async () => {
    scheinServer([new Response("x".repeat(3 * 1024 * 1024), { status: 200 })]);
    await expect(openAiAufruf(pdf, endpunkt)).rejects.toThrow(/zu groß/);
  });

  it("ohne Text und ohne Dateien → endgültig, ohne Anfrage", async () => {
    const anfragen = scheinServer([]);
    await expect(openAiAufruf(scan, endpunkt)).rejects.toThrow(OHNE_TEXT_MELDUNG);
    expect(anfragen).toHaveLength(0);
  });

  it("Verbindungstest: Erfolg mit Antwort und Dauer, Fehler mit Status", async () => {
    scheinServer([new Response(chat("OK"), { status: 200 })]);
    expect(await testeOpenAi(endpunkt)).toMatchObject({ ok: true, meldung: "Antwort: „OK“" });
    scheinServer([new Response(JSON.stringify({ error: { message: `model not found ${KEY}` } }), { status: 404 })]);
    const t = await testeOpenAi(endpunkt);
    expect(t).toMatchObject({ ok: false, meldung: expect.stringMatching(/^HTTP 404: model not found/) });
    expect(t.meldung).not.toContain(KEY);
    scheinServer([new TypeError("fetch failed")]);
    expect(await testeOpenAi(endpunkt)).toMatchObject({ ok: false, meldung: expect.stringMatching(/Nicht erreichbar/) });
  });
});

describe("echter lokaler Server: Weiterleitungen werden nicht verfolgt", () => {
  let server: Server;
  let ziel: Server;
  let zielAufrufe = 0;
  let basis = "";

  beforeAll(async () => {
    ziel = createServer((_, res) => {
      zielAufrufe++;
      res.end(chat("{}"));
    });
    await new Promise<void>((r) => ziel.listen(0, "127.0.0.1", r));
    const zielPort = (ziel.address() as AddressInfo).port;
    server = createServer((_, res) => {
      res.writeHead(307, { location: `http://127.0.0.1:${zielPort}/v1/chat/completions` });
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(async () => {
    await new Promise((r) => server.close(r));
    await new Promise((r) => ziel.close(r));
  });

  it("307 auf eine andere Adresse → endgültiger Fehler, Ziel nie aufgerufen", async () => {
    const e = await fehlerVon(openAiAufruf(pdf, { ...endpunkt, basisUrl: basis }));
    expect(e).toBeInstanceOf(EndgueltigerFehler);
    expect(e.message).toMatch(/leitet weiter/);
    expect((await testeOpenAi({ ...endpunkt, basisUrl: basis })).meldung).toMatch(/leitet weiter/);
    expect(zielAufrufe).toBe(0);
  });
});
