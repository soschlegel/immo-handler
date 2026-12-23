// Paket „einstieg2“: „Konto geführt ab“ und Anfangsstand am Mietverhältnis über REST (anlegen, ändern, Ausgabe) und
// über MCP (create_mietverhaeltnis und update_mietverhaeltnis mit einem Schreib-Key über die echte Route).

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as mcpRoute from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { heute } from "@/lib/datum";
import { db } from "@/server/db";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const monatsErsterVor = (n: number) => iso(new Date(Date.UTC(heute().getUTCFullYear(), heute().getUTCMonth() - n, 1)));

function anfrage(pfad: string, key: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
type Daten = Record<string, unknown>;
const json = async (r: Response) => (await r.json()) as { daten: Daten; felder?: Record<string, string> };
const lege = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const aendere = (art: string, id: string, key: string, body: unknown) =>
  einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));

async function anMcp(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return mcpRoute.POST(req);
  if (req.method === "DELETE") return mcpRoute.DELETE(req);
  return mcpRoute.GET(req);
}
type Inhalt = { content: { type: string; text: string }[]; structuredContent?: { daten?: Record<string, unknown> }; isError?: boolean };

describe.skipIf(!hatTestDatenbank)("REST und MCP – „Konto geführt ab“ (Paket „einstieg2“, Datenbank)", () => {
  const n = mitNutzern();

  it("REST: anlegen mit Startpunkt und Guthaben, Ausgabe, ändern ohne die Felder behält sie, null setzt zurück", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const objekt = (await json(await lege("wohnobjekte", key, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" }))).daten;
    const wohnung = (await json(await lege("wohnungen", key, { wohnobjektId: objekt.id, bezeichnung: "WE 1" }))).daten;
    let r = await lege("mietverhaeltnisse", key, {
      wohnungId: wohnung.id,
      beginn: monatsErsterVor(24),
      kaltmieteCent: 50_000,
      mieter: [{ name: "Nina" }],
      kontoAb: iso(heute()),
      kontoAnfangssaldoCent: -5_050,
    });
    expect(r.status).toBe(201);
    const mv = (await json(r)).daten;
    expect(mv).toMatchObject({ kontoAb: monatsErsterVor(0), kontoAnfangssaldoCent: -5_050, konto: { kontoAb: monatsErsterVor(0) } });

    // PATCH nur mit der Miete: Startpunkt und Anfangsstand bleiben
    r = await aendere("mietverhaeltnisse", mv.id as string, key, { base_version: mv.version, kaltmieteCent: 51_000 });
    let neu = (await json(r)).daten;
    expect(neu).toMatchObject({ kaltmieteCent: 51_000, kontoAb: monatsErsterVor(0), kontoAnfangssaldoCent: -5_050 });
    // falscher Typ: Feldfehler mit Außen-Namen
    r = await aendere("mietverhaeltnisse", mv.id as string, key, { base_version: neu.version, kontoAnfangssaldoCent: "viel" });
    expect(r.status).toBe(400);
    expect((await json(r)).felder).toHaveProperty("kontoAnfangssaldoCent");
    // null: ab Mietbeginn, Anfangsstand entfällt
    r = await aendere("mietverhaeltnisse", mv.id as string, key, { base_version: neu.version, kontoAb: null });
    neu = (await json(r)).daten;
    expect(neu).toMatchObject({ kontoAb: null, kontoAnfangssaldoCent: 0 });
    expect(await db.auditLog.count({ where: { objektId: mv.id as string, kanal: "KEY" } })).toBeGreaterThanOrEqual(3);
  });

  it("MCP: create_mietverhaeltnis mit kontoAb, update_mietverhaeltnis setzt einen Anfangsstand (Rückstand)", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anMcp, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const ruf = async (name: string, args: Record<string, unknown>) => {
      const r = (await client.callTool({ name, arguments: args })) as Inhalt;
      expect(r.isError, JSON.stringify(r.content)).toBeFalsy();
      return r.structuredContent?.daten as Record<string, unknown>;
    };
    const objekt = await ruf("create_wohnobjekt", { name: "Musterstraße 5", strasse: "Musterstraße 5", plz: "04109", ort: "Leipzig" });
    const wohnung = await ruf("create_wohnung", { wohnobjektId: objekt.id, bezeichnung: "Whg. 1" });
    const mv = await ruf("create_mietverhaeltnis", { wohnungId: wohnung.id, beginn: monatsErsterVor(30), kaltmieteCent: 60_000, mieter: [{ name: "Ben" }], kontoAb: monatsErsterVor(0) });
    expect(mv).toMatchObject({ kontoAb: monatsErsterVor(0), kontoAnfangssaldoCent: 0 });
    const konto = mv.konto as { saldoCent: number };
    // nur der laufende Monat zählt
    expect(konto.saldoCent).toBe(-60_000);
    const geaendert = await ruf("update_mietverhaeltnis", { id: mv.id, base_version: mv.version, kontoAnfangssaldoCent: 12_000 });
    expect(geaendert).toMatchObject({ kontoAb: monatsErsterVor(0), kontoAnfangssaldoCent: 12_000, konto: { saldoCent: -72_000 } });
    const tools = (await client.listTools()).tools;
    const schema = JSON.stringify(tools.find((t) => t.name === "create_mietverhaeltnis")?.inputSchema);
    expect(schema).toContain("kontoAb");
    expect(schema).toContain("kontoAnfangssaldoCent");
    await client.close();
  });
});
