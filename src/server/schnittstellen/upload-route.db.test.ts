// Upload-Adressen (Paket „MCP-Upload“): Dienst `legeUploadAdresseAn` und Route PUT /api/mcp/upload/<token> gegen
// DATABASE_URL_TEST – einmalig, kurzlebig, an Key und Ziel gebunden, Typ am Inhalt, 25 MB, gleiche Absage für
// unbekannt/abgelaufen/benutzt, Token nie im AuditLog.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/upload/[token]/route";
import { MAX_OFFENE_UPLOAD_ADRESSEN } from "@/lib/upload-adresse";
import { RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { pruefeApiKey, widerrufeApiKey } from "@/server/dienste/api-keys";
import { testPdf } from "@/server/dienste/test-pdf";
import { hatTestDatenbank, mieterEingabe } from "@/server/dienste/test-hilfe";
import { legeUploadAdresseAn } from "@/server/dienste/upload-adressen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { MAX_GROESSE } from "@/server/speicher";
import { mitNutzern, neuerKey, type TestNutzer } from "./test-hilfe";
import { uploadAnfragen, uploadFehlversuche } from "./upload-route";

const PDF = new Uint8Array(testPdf("Mieterhöhung Wohnung 1"));

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

function put(token: string, inhalt: BodyInit | null, kopf: Record<string, string> = {}) {
  const req = new Request(`http://localhost/api/mcp/upload/${token}`, { method: "PUT", body: inhalt, headers: kopf });
  return route.PUT(req, { params: Promise.resolve({ token }) });
}

async function keyAkteur(n: TestNutzer, scope: "READ" | "WRITE") {
  const k = await neuerKey(n, scope);
  return { ...k, akteur: (await pruefeApiKey(k.key)) as Akteur };
}

describe.skipIf(!hatTestDatenbank)("Upload-Adressen und PUT /api/mcp/upload/<token> (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-upload-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  beforeEach(() => {
    uploadFehlversuche.leeren();
    uploadAnfragen.leeren();
  });

  async function mietverhaeltnis() {
    const o = await legeWohnobjektAn(n.admin.sitzung, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(n.admin.sitzung, o.id, { bezeichnung: "WE 1" });
    return legeMietverhaeltnisAn(n.admin.sitzung, w.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
  }

  it("ohne Ziel: Eingang der Person; einmalig – die zweite Benutzung scheitert mit derselben 404", async () => {
    const { akteur, praefix } = await keyAkteur(n.editor, "WRITE");
    const a = await legeUploadAdresseAn(akteur, { dateiname: "Brief.pdf" });
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.ziel).toBe("eingang");

    const r = await put(a.token, PDF);
    expect(r.status).toBe(201);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const { daten } = (await r.json()) as { daten: { ziel: string; eingang: { id: string; dateiname: string; mimeTyp: string } } };
    expect(daten).toMatchObject({ ziel: "eingang", eingang: { dateiname: "Brief.pdf", mimeTyp: "application/pdf" } });
    const e = await db.eingangsDatei.findUniqueOrThrow({ where: { id: daten.eingang.id } });
    expect(e.nutzerId).toBe(n.editor.id);

    const zweite = await put(a.token, PDF);
    expect(zweite.status).toBe(404);
    const unbekannt = await put("x".repeat(43), PDF);
    expect(unbekannt.status).toBe(404);
    expect(await zweite.json()).toEqual(await unbekannt.json());
    expect(await db.eingangsDatei.count()).toBe(1);

    // AuditLog: Kanal KEY mit Präfix, Herkunft vermerkt, nie das Token.
    const logs = await db.auditLog.findMany({ where: { objektArt: { in: ["UploadAdresse", "EingangsDatei"] } } });
    expect(logs.map((l) => [l.aktion, l.kanal, l.keyPraefix]).sort()).toEqual([
      ["eingang-ablegen", "KEY", praefix],
      ["upload-adresse-anlegen", "KEY", praefix],
    ]);
    expect(JSON.stringify(logs)).not.toContain(a.token);
    expect(JSON.stringify(await db.uploadAdresse.findMany())).not.toContain(a.token);
  });

  it("mit Ziel: direkt als Dokument am Mietverhältnis; Ziel wird schon beim Anfordern geprüft", async () => {
    const mv = await mietverhaeltnis();
    const { akteur } = await keyAkteur(n.editor, "WRITE");
    expect(await fehlerVon(legeUploadAdresseAn(akteur, { dateiname: "a.pdf", kategorie: "RECHNUNG", mietverhaeltnisId: "gibtsnicht" }))).toMatchObject({ status: 404 });
    expect(await fehlerVon(legeUploadAdresseAn(akteur, { dateiname: "a.pdf", mietverhaeltnisId: mv.id }))).toMatchObject({ status: 400 });
    expect(await fehlerVon(legeUploadAdresseAn(akteur, { dateiname: "a.docx" }))).toMatchObject({ status: 400 });
    expect(await fehlerVon(legeUploadAdresseAn(akteur, { dateiname: "a.pdf", kategorie: "RECHNUNG" }))).toMatchObject({ status: 400 });

    const a = await legeUploadAdresseAn(akteur, { dateiname: "Erhoehung.pdf", kategorie: "KORRESPONDENZ", titel: "Mieterhöhung", datum: "2024-05-01", mietverhaeltnisId: mv.id });
    expect(a.ziel).toBe(`mietverhaeltnis:${mv.id}`);
    const r = await put(a.token, PDF);
    expect(r.status).toBe(201);
    const { daten } = (await r.json()) as { daten: { ziel: string; dokument: Record<string, unknown> } };
    expect(daten.dokument).toMatchObject({ titel: "Mieterhöhung", kategorie: "KORRESPONDENZ", datum: "2024-05-01", mietverhaeltnisId: mv.id, fuerMieter: false });
    const log = await db.auditLog.findFirstOrThrow({ where: { objektArt: "Dokument", aktion: "anlegen" } });
    expect(log.kanal).toBe("KEY");
    expect(log.details).toMatchObject({ via: "upload-adresse" });
  });

  it("falscher Typ, zu groß, leer: Absage; die Adresse ist danach verbraucht (außer bei zu großer Angabe vorab)", async () => {
    const { akteur } = await keyAkteur(n.editor, "WRITE");
    const falsch = await legeUploadAdresseAn(akteur, { dateiname: "bild.pdf" });
    const r1 = await put(falsch.token, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]));
    expect(r1.status).toBe(400);
    expect(((await r1.json()) as { felder: Record<string, string> }).felder.datei).toMatch(/passt nicht/);
    expect((await put(falsch.token, PDF)).status).toBe(404);

    const exe = await legeUploadAdresseAn(akteur, { dateiname: "x.txt" });
    expect((await put(exe.token, new Uint8Array([0x4d, 0x5a, 0, 0, 0xff, 0xfe, 0, 1]))).status).toBe(400);

    // Content-Length über der Grenze: 413, ohne die Adresse zu verbrauchen.
    const gross = await legeUploadAdresseAn(akteur, { dateiname: "gross.pdf" });
    expect((await put(gross.token, PDF, { "content-length": String(MAX_GROESSE + 1) })).status).toBe(413);
    // Ohne passende Angabe: beim Lesen erzwungen.
    const strom = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(PDF);
        c.enqueue(new Uint8Array(MAX_GROESSE));
        c.close();
      },
    });
    const req = new Request(`http://localhost/api/mcp/upload/${gross.token}`, { method: "PUT", body: strom, duplex: "half" } as RequestInit);
    expect((await route.PUT(req, { params: Promise.resolve({ token: gross.token }) })).status).toBe(413);

    const leer = await legeUploadAdresseAn(akteur, { dateiname: "leer.pdf" });
    expect((await put(leer.token, null)).status).toBe(400);
    expect(await db.eingangsDatei.count()).toBe(0);
  });

  it("abgelaufen, fremdes oder geändertes Token, widerrufener Key: dieselbe 404; Fehlversuche je Absender begrenzt", async () => {
    const k = await keyAkteur(n.editor, "WRITE");
    const alt = await legeUploadAdresseAn(k.akteur, { dateiname: "a.pdf" }, new Date(Date.now() - 11 * 60_000));
    expect((await put(alt.token, PDF)).status).toBe(404);
    const echt = await legeUploadAdresseAn(k.akteur, { dateiname: "a.pdf" });
    const anders = (echt.token[0] === "A" ? "B" : "A") + echt.token.slice(1);
    expect((await put(anders, PDF)).status).toBe(404);
    expect((await put("../../etc", PDF)).status).toBe(404);

    const w = await legeUploadAdresseAn(k.akteur, { dateiname: "b.pdf" });
    await widerrufeApiKey(n.editor.sitzung, k.id);
    expect((await put(w.token, PDF)).status).toBe(404);
    expect(await db.eingangsDatei.count()).toBe(0);

    // Nach 20 Fehlversuchen: dieselbe Absage auch für ein gültiges Token (ohne es zu verbrauchen).
    const k2 = await keyAkteur(n.admin, "WRITE");
    const gut = await legeUploadAdresseAn(k2.akteur, { dateiname: "c.pdf" });
    for (let i = 0; i < 20; i++) await put("y".repeat(43), PDF);
    expect((await put(gut.token, PDF)).status).toBe(404);
    uploadFehlversuche.leeren();
    expect((await put(gut.token, PDF)).status).toBe(201);
  });

  it("nur Schreib-Keys: Sitzung, READ-Key und Betrachter mit WRITE-Key werden abgelehnt; höchstens 10 offene", async () => {
    const read = await keyAkteur(n.admin, "READ");
    const viewer = await keyAkteur(n.viewer, "WRITE");
    for (const a of [n.editor.sitzung, read.akteur, viewer.akteur]) {
      expect(await fehlerVon(legeUploadAdresseAn(a, { dateiname: "a.pdf" }))).toBeInstanceOf(VerbotenFehler);
    }
    const { akteur } = await keyAkteur(n.editor, "WRITE");
    for (let i = 0; i < MAX_OFFENE_UPLOAD_ADRESSEN; i++) await legeUploadAdresseAn(akteur, { dateiname: `a${i}.pdf` });
    expect(await fehlerVon(legeUploadAdresseAn(akteur, { dateiname: "zuviel.pdf" }))).toBeInstanceOf(RegelFehler);
    // Abgelaufene räumt der nächste Aufruf weg.
    await db.uploadAdresse.updateMany({ data: { laeuftAbAm: new Date(Date.now() - 1000) } });
    await legeUploadAdresseAn(akteur, { dateiname: "neu.pdf" });
    expect(await db.uploadAdresse.count()).toBe(1);
  });

  it("andere Methoden 405 ohne CORS; fremde Herkunft 403", async () => {
    const r = await route.OPTIONS();
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("PUT");
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
    const { akteur } = await keyAkteur(n.editor, "WRITE");
    const a = await legeUploadAdresseAn(akteur, { dateiname: "a.pdf" });
    expect((await put(a.token, PDF, { origin: "https://boese.example" })).status).toBe(403);
    expect((await put(a.token, PDF)).status).toBe(201); // nicht verbraucht
  });
});
