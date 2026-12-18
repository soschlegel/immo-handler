// Route-Handler des Teilen-Ziels gegen DATABASE_URL_TEST: ohne Sitzung, fremde Herkunft, Rollen, falscher Typ,
// Grenzen. Die Sitzung wird nachgebildet (ladeSitzungsStand), alles andere läuft echt bis in die Datenbank.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SitzungsStand } from "@/server/anmeldung/sitzungs-stand";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { testPdf } from "@/server/dienste/test-pdf";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { POST } from "./route";

const sitzung = vi.hoisted(() => ({ stand: { stand: "keine" } as SitzungsStand }));
vi.mock("@/server/access/akteur", () => ({ ladeSitzungsStand: async () => sitzung.stand }));

const BASIS = "http://localhost:3010";
const pdf = testPdf("Geteilt");

function anfrage(
  dateien: { name: string; inhalt: Uint8Array | Buffer; typ?: string }[],
  kopf: Record<string, string> = { "sec-fetch-site": "none" },
  felder: Record<string, string> = {},
): Request {
  const f = new FormData();
  for (const d of dateien) f.append("dateien", new File([new Uint8Array(d.inhalt)], d.name, { type: d.typ ?? "application/octet-stream" }));
  for (const [k, v] of Object.entries(felder)) f.set(k, v);
  return new Request(`${BASIS}/api/teilen`, { method: "POST", body: f, headers: kopf });
}

function angemeldet(a: Akteur) {
  sitzung.stand = { stand: "ok", akteur: a };
}

describe.skipIf(!hatTestDatenbank)("POST /api/teilen (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-teilen-"));
    process.env.DATA_DIR = ablage;
    process.env.AUTH_URL = BASIS;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  beforeEach(() => {
    sitzung.stand = { stand: "keine" };
  });

  it("mit Sitzung (Bearbeiter): legt im Eingang ab und leitet mit 303 auf /eingang", async () => {
    angemeldet(n.editor.sitzung);
    const r = await POST(anfrage([{ name: "Brief.pdf", inhalt: pdf, typ: "application/pdf" }], { "sec-fetch-site": "none" }, { title: "Betreff", text: "Hallo" }));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/eingang?status=ok&angenommen=1");
    const e = await db.eingangsDatei.findFirstOrThrow();
    expect(e).toMatchObject({ nutzerId: n.editor.id, dateiname: "Brief.pdf", mimeTyp: "application/pdf", titel: "Betreff", text: "Hallo" });

    // Aus der eigenen Seite (Knopf auf /eingang): same-origin.
    const r2 = await POST(anfrage([{ name: "b.txt", inhalt: Buffer.from("Text") }], { "sec-fetch-site": "same-origin", origin: BASIS }));
    expect(r2.headers.get("location")).toBe("/eingang?status=ok&angenommen=1");
    // Werkzeug ohne Fetch-Metadaten und ohne Origin (z. B. curl mit Cookie).
    const r3 = await POST(anfrage([{ name: "c.txt", inhalt: Buffer.from("Text 3") }], {}));
    expect(r3.headers.get("location")).toBe("/eingang?status=ok&angenommen=1");
    expect(await db.eingangsDatei.count({ where: { nutzerId: n.editor.id } })).toBe(3);
  });

  it("ohne Sitzung: zur Anmeldung mit Hinweis, nichts gespeichert; ausstehender zweiter Faktor ebenso", async () => {
    const r = await POST(anfrage([{ name: "Brief.pdf", inhalt: pdf }]));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/anmelden?fehler=teilen-abgemeldet");
    sitzung.stand = { stand: "zweiter-faktor", userId: n.editor.id };
    const r2 = await POST(anfrage([{ name: "Brief.pdf", inhalt: pdf }]));
    expect(r2.headers.get("location")).toBe("/anmelden/zweiter-faktor");
    expect(await db.eingangsDatei.count()).toBe(0);
  });

  it("fremde Herkunft mit gültiger Sitzung: 403, nichts gespeichert", async () => {
    angemeldet(n.admin.sitzung);
    for (const kopf of <Record<string, string>[]>[
      { "sec-fetch-site": "cross-site", origin: "https://boese.example" },
      { "sec-fetch-site": "same-site", origin: "https://andere.localhost:3010" },
      { origin: "https://boese.example" },
      { origin: "null" },
    ]) {
      const r = await POST(anfrage([{ name: "Brief.pdf", inhalt: pdf }], kopf));
      expect(r.status).toBe(403);
      expect(await r.text()).toContain("Nicht angenommen");
    }
    expect(await db.eingangsDatei.count()).toBe(0);
    expect(await db.auditLog.count({ where: { objektArt: "EingangsDatei" } })).toBe(0);
  });

  it("Betrachter und Mieter: verständliche Ablehnung (403), nichts gespeichert", async () => {
    angemeldet(n.viewer.sitzung);
    const r = await POST(anfrage([{ name: "Brief.pdf", inhalt: pdf }]));
    expect(r.status).toBe(403);
    expect(await r.text()).toContain("erst ab der Rolle Bearbeiter");
    angemeldet({ art: "sitzung", nutzer: { ...n.viewer.sitzung.nutzer, rolle: "MIETER" } });
    const r2 = await POST(anfrage([{ name: "Brief.pdf", inhalt: pdf }]));
    expect(r2.status).toBe(403);
    expect(await r2.text()).toContain("Mieter-Zugang");
    expect(await db.eingangsDatei.count()).toBe(0);
  });

  it("falscher Typ, leer, zu viele, kein Formular: Meldung auf /eingang, nichts gespeichert", async () => {
    angemeldet(n.editor.sitzung);
    const exe = await POST(anfrage([{ name: "setup.exe", inhalt: new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0]) }]));
    expect(exe.headers.get("location")).toBe("/eingang?status=abgelehnt&abgelehnt=1");
    const getarnt = await POST(anfrage([{ name: "foto.jpg", inhalt: pdf, typ: "image/jpeg" }]));
    expect(getarnt.headers.get("location")).toBe("/eingang?status=abgelehnt&abgelehnt=1");
    const nurText = await POST(anfrage([], { "sec-fetch-site": "none" }, { text: "nur ein Text" }));
    expect(nurText.headers.get("location")).toBe("/eingang?status=leer");
    const elf = Array.from({ length: 11 }, (_, i) => ({ name: `t${i}.txt`, inhalt: Buffer.from(`Text ${i}`) }));
    expect((await POST(anfrage(elf))).headers.get("location")).toBe("/eingang?status=anzahl");
    const kaputt = new Request(`${BASIS}/api/teilen`, {
      method: "POST",
      body: "titel=x",
      headers: { "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "none" },
    });
    expect((await POST(kaputt)).headers.get("location")).toBe("/eingang?status=ungueltig");
    const zuGross = new Request(`${BASIS}/api/teilen`, {
      method: "POST",
      body: "x",
      headers: { "content-type": "multipart/form-data; boundary=abc", "content-length": String(61 * 1024 * 1024), "sec-fetch-site": "none" },
    });
    expect((await POST(zuGross)).headers.get("location")).toBe("/eingang?status=zu-gross");
    expect(await db.eingangsDatei.count()).toBe(0);

    const teilweise = await POST(anfrage([{ name: "ok.txt", inhalt: Buffer.from("gut") }, { name: "x.png", inhalt: Buffer.from("kein Bild") }]));
    expect(teilweise.headers.get("location")).toBe("/eingang?status=teilweise&angenommen=1&abgelehnt=1");
  });
});
