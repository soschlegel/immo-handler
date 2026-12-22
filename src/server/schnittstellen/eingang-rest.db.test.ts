// REST /api/v1/eingang (Paket „MCP-Upload“) gegen DATABASE_URL_TEST: Ablegen (multipart), Liste, Einzelabruf mit
// Textauszug, Zuordnen über den Unterpfad, Rechte (READ-Key 403, fremde Einträge 404, kein DELETE).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as unter from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { testPdf } from "@/server/dienste/test-pdf";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

function anfrage(pfad: string, key: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (typeof init.body === "string") headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}

const json = async (r: Response) => (await r.json()) as { daten: any; fehler?: string; felder?: Record<string, string> }; // eslint-disable-line @typescript-eslint/no-explicit-any

function ablegen(key: string, felder: Record<string, string>, datei: { name: string; inhalt: Uint8Array }) {
  const f = new FormData();
  f.append("datei", new Blob([new Uint8Array(datei.inhalt)]), datei.name);
  for (const [k, v] of Object.entries(felder)) f.append(k, v);
  return liste.POST(anfrage("eingang", key, { method: "POST", body: f }), ctx({ art: "eingang" }));
}

describe.skipIf(!hatTestDatenbank)("REST /api/v1/eingang (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-eingang-rest-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("ablegen, lesen mit Text, zuordnen; READ-Key 403, fremd 404, kein DELETE", async () => {
    const objekt = await db.wohnobjekt.create({ data: { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" } });
    const { key } = await neuerKey(n.editor, "WRITE");
    const lesen = await neuerKey(n.admin, "READ");
    const fremd = await neuerKey(n.admin, "WRITE");
    const pdf = { name: "Grundsteuer.pdf", inhalt: new Uint8Array(testPdf("Grundsteuerbescheid 2025")) };

    expect((await ablegen(lesen.key, {}, pdf)).status).toBe(403);
    const mitOrt = await ablegen(key, { wohnobjektId: objekt.id }, pdf);
    expect(mitOrt.status).toBe(400);

    const r = await ablegen(key, { titel: "Bescheid" }, pdf);
    expect(r.status).toBe(201);
    const neu = (await json(r)).daten;
    expect(r.headers.get("location")).toBe(`/api/v1/eingang/${neu.id}`);
    expect(neu).toMatchObject({ dateiname: "Grundsteuer.pdf", titel: "Bescheid", textLesbar: true });

    const l = await liste.GET(anfrage("eingang", key), ctx({ art: "eingang" }));
    const seite = (await json(l)).daten;
    expect(seite).toMatchObject({ gesamt: 1, weiter: null, hinweis: null });
    expect(seite.eintraege.map((e: { id: string }) => e.id)).toEqual([neu.id]);
    expect((await liste.GET(anfrage("eingang", lesen.key), ctx({ art: "eingang" }))).status).toBe(403);
    expect((await json(await liste.GET(anfrage("eingang", fremd.key), ctx({ art: "eingang" })))).daten.eintraege).toEqual([]);

    const e = await einzel.GET(anfrage(`eingang/${neu.id}?text=true`, key), ctx({ art: "eingang", id: neu.id }));
    expect((await json(e)).daten.text).toContain("Grundsteuerbescheid 2025");
    expect((await einzel.GET(anfrage(`eingang/${neu.id}`, fremd.key), ctx({ art: "eingang", id: neu.id }))).status).toBe(404);

    const zuordnen = (k: string, body: unknown) =>
      unter.POST(anfrage(`eingang/${neu.id}/zuordnen`, k, { method: "POST", body: JSON.stringify(body) }), ctx({ art: "eingang", id: neu.id, unterpfad: "zuordnen" }));
    expect((await zuordnen(key, { wohnobjektId: objekt.id, kategorie: "SONSTIGES", fuerMieter: true })).status).toBe(400);
    expect((await zuordnen(lesen.key, { wohnobjektId: objekt.id, kategorie: "SONSTIGES" })).status).toBe(403);
    const z = await zuordnen(key, { wohnobjektId: objekt.id, kategorie: "SONSTIGES", titel: "Grundsteuer 2025" });
    expect(z.status).toBe(201);
    const dok = (await json(z)).daten;
    expect(dok).toMatchObject({ titel: "Grundsteuer 2025", wohnobjektId: objekt.id, fuerMieter: false });
    expect(z.headers.get("location")).toBe(`/api/v1/dokumente/${dok.id}`);
    expect(await db.eingangsDatei.count()).toBe(0);

    expect((await einzel.DELETE()).status).toBe(405);
  });
});
