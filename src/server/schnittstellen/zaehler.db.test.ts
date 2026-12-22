// Zähler, Zählerstände und Übergabeprotokolle über REST (/api/v1/…) und MCP gegen DATABASE_URL_TEST: Lesen mit
// Filtern, Anlegen, Ändern mit base_version, Nebenwege (kein DELETE, READ-Key). Protokolle schreiben:
// uebergabe-mcp.db.test.ts.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import * as mcp from "@/app/api/mcp/route";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { hatTestDatenbank, mieterEingabe } from "@/server/dienste/test-hilfe";
import { legeUebergabeprotokollAn } from "@/server/dienste/uebergabeprotokolle";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";

function anfrage(pfad: string, key: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
type Antwort = { daten: Record<string, unknown> & Record<string, unknown>[] & { eintraege: Record<string, unknown>[] }; fehler?: string; felder?: Record<string, string> };
const json = async (r: Response) => (await r.json()) as Antwort;
const holeListe = (art: string, key: string, abfrage = "") => liste.GET(anfrage(`${art}${abfrage}`, key), ctx({ art }));
const lege = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const hole = (art: string, id: string, key: string) => einzel.GET(anfrage(`${art}/${id}`, key), ctx({ art, id }));
const aendere = (art: string, id: string, key: string, body: unknown) =>
  einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));

type Inhalt = { content: { type: string; text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };

async function verbinde(key: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), {
    fetch: async (input, init) => {
      const req = new Request(input, init);
      return req.method === "POST" ? mcp.POST(req) : req.method === "DELETE" ? mcp.DELETE(req) : mcp.GET(req);
    },
    requestInit: { headers: { Authorization: `Bearer ${key}` } },
  });
  await client.connect(transport);
  return client;
}

describe.skipIf(!hatTestDatenbank)("Zähler und Übergabeprotokolle über REST und MCP (Datenbank)", () => {
  const n = mitNutzern();

  async function bestand() {
    const objekt = await legeWohnobjektAn(n.editor.sitzung, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(n.editor.sitzung, objekt.id, { bezeichnung: "WE 1", zimmer: "2" });
    const mv = await legeMietverhaeltnisAn(n.editor.sitzung, wohnung.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
    return { objekt, wohnung, mv };
  }

  it("REST: Zähler und Stände anlegen, lesen, ändern; Nebenwege", async () => {
    const { objekt, wohnung } = await bestand();
    const { key } = await neuerKey(n.editor, "WRITE");
    const lesen = await neuerKey(n.admin, "READ");

    let r = await lege("zaehler", key, { wohnungId: wohnung.id, art: "WASSER_WARM", nummer: "WW-7", lage: "Bad" });
    expect(r.status).toBe(201);
    const z = (await json(r)).daten;
    expect(z).toMatchObject({ einheit: "m³", wohnungId: wohnung.id, version: 1, letzterStand: null });
    expect((await lege("zaehler", key, { wohnobjektId: objekt.id, art: "STROM", nummer: "A-1" })).status).toBe(201);
    expect((await json(await lege("zaehler", key, { wohnungId: wohnung.id, art: "WASSER_WARM", nummer: "WW-7" }))).felder?.nummer).toMatch(/schon/);
    expect((await lege("zaehler", key, { wohnungId: wohnung.id, wohnobjektId: objekt.id, art: "GAS", nummer: "X" })).status).toBe(400);

    r = await lege("zaehlerstaende", key, { zaehlerId: z.id, datum: "2024-01-01", stand: 12.5, quelle: "ABLESUNG" });
    expect(r.status).toBe(201);
    const s1 = (await json(r)).daten;
    expect(s1).toMatchObject({ stand: "12.5", quelle: "ABLESUNG", datum: "2024-01-01" });
    await lege("zaehlerstaende", key, { zaehlerId: z.id, datum: "2024-07-01", stand: "20,25" });
    const niedriger = await lege("zaehlerstaende", key, { zaehlerId: z.id, datum: "2024-09-01", stand: "3" });
    expect(niedriger.status).toBe(400);
    expect((await json(niedriger)).felder?.notiz).toMatch(/niedriger/);
    expect((await lege("zaehlerstaende", key, { zaehlerId: z.id, datum: "2024-10-01", stand: "30", quelle: "UEBERGABE" })).status).toBe(400);

    const staende = (await json(await holeListe("zaehlerstaende", key, `?zaehler=${z.id}`))).daten.eintraege as unknown as Record<string, unknown>[];
    expect(staende.map((s) => [s.stand, s.verbrauchSeitVorher])).toEqual([
      ["20.25", "7.75"],
      ["12.5", null],
    ]);
    expect((await holeListe("zaehlerstaende", key)).status).toBe(400);
    const zl = (await json(await holeListe("zaehler", lesen.key, `?wohnung=${wohnung.id}`))).daten.eintraege as unknown as Record<string, unknown>[];
    expect(zl[0]).toMatchObject({ nummer: "WW-7", letzterStand: { stand: "20.25", datum: "2024-07-01" } });
    expect((await holeListe("zaehler", key)).status).toBe(400);
    const einzelZ = (await json(await hole("zaehler", z.id as string, lesen.key))).daten;
    expect((einzelZ.staende as unknown[]).length).toBe(2);

    // PATCH mit base_version; fehlende Felder bleiben.
    r = await aendere("zaehler", z.id as string, key, { base_version: 1, ausgebautAm: "2025-01-01" });
    expect(r.status).toBe(200);
    expect((await json(r)).daten).toMatchObject({ nummer: "WW-7", lage: "Bad", ausgebautAm: "2025-01-01", version: 2 });
    expect((await aendere("zaehler", z.id as string, key, { ausgebautAm: null })).status).toBe(400);
    expect((await aendere("zaehler", z.id as string, key, { base_version: 1, lage: "Keller" })).status).toBe(409);
    r = await aendere("zaehlerstaende", s1.id as string, key, { base_version: 1, notiz: "geschätzt" });
    expect((await json(r)).daten).toMatchObject({ stand: "12.5", notiz: "geschätzt", version: 2 });

    // READ-Key schreibt nicht; kein DELETE.
    expect((await lege("zaehlerstaende", lesen.key, { zaehlerId: z.id, datum: "2024-12-01", stand: "40" })).status).toBe(403);
    expect((await aendere("zaehler", z.id as string, lesen.key, { base_version: 2, lage: "X" })).status).toBe(403);
    expect((await einzel.DELETE()).status).toBe(405);
  });

  it("REST: Übergabeprotokolle lesen, ohne Bilddaten; READ-Key schreibt nicht", async () => {
    const { mv } = await bestand();
    const { key } = await neuerKey(n.editor, "WRITE");
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, mv.id, { art: "EINZUG", datum: "2024-01-01" });
    const l = (await json(await holeListe("uebergabeprotokolle", key, `?mietverhaeltnis=${mv.id}`))).daten.eintraege as unknown as Record<string, unknown>[];
    expect(l).toEqual([expect.objectContaining({ id: p.id, art: "EINZUG", status: "ENTWURF", datum: "2024-01-01", fotos: 0 })]);
    expect((await holeListe("uebergabeprotokolle", key)).status).toBe(400);
    const e = (await json(await hole("uebergabeprotokolle", p.id, key))).daten;
    expect(e).toMatchObject({ status: "ENTWURF", unterschriftMieter: { name: null, vorhanden: false }, zaehlerstaende: [] });
    expect((e.raeume as unknown[]).length).toBe(5);
    expect(JSON.stringify(e)).not.toMatch(/sha|Sha/);
    const lesen = await neuerKey(n.editor, "READ");
    expect((await lege("uebergabeprotokolle", lesen.key, { mietverhaeltnisId: mv.id, art: "AUSZUG" })).status).toBe(403);
    expect((await aendere("uebergabeprotokolle", p.id, lesen.key, { base_version: 1, bemerkungen: "x" })).status).toBe(403);
  });

  it("MCP: Werkzeuge für Zähler und Stände; Protokolle lesen und als Entwurf schreiben", async () => {
    const { wohnung, mv } = await bestand();
    const { key } = await neuerKey(n.editor, "WRITE");
    const lesen = await neuerKey(n.admin, "READ");
    const client = await verbinde(key);
    const namen = (await client.listTools()).tools.map((t) => t.name);
    for (const w of [
      "liste_zaehler",
      "get_zaehler",
      "create_zaehler",
      "update_zaehler",
      "liste_zaehlerstaende",
      "create_zaehlerstand",
      "liste_uebergabeprotokolle",
      "get_uebergabeprotokoll",
    ]) {
      expect(namen).toContain(w);
    }
    expect(namen.filter((t) => t.includes("uebergabe")).sort()).toEqual(
      ["liste_uebergabeprotokolle", "get_uebergabeprotokoll", "create_uebergabeprotokoll", "update_uebergabeprotokoll"].sort(),
    );
    expect(namen.filter((t) => t.startsWith("delete_"))).toEqual([]);
    const lesNamen = (await (await verbinde(lesen.key)).listTools()).tools.map((t) => t.name);
    expect(lesNamen.filter((t) => /zaehler/.test(t)).sort()).toEqual(["get_zaehler", "get_zaehlerstand", "liste_zaehler", "liste_zaehlerstaende"]);

    const z = (await client.callTool({ name: "create_zaehler", arguments: { wohnungId: wohnung.id, art: "STROM", nummer: "1ESY" } })) as Inhalt;
    expect(z.isError).toBeFalsy();
    const zid = (z.structuredContent?.daten as { id: string }).id;
    const s = (await client.callTool({ name: "create_zaehlerstand", arguments: { zaehlerId: zid, datum: "2024-01-01", stand: "100" } })) as Inhalt;
    expect(s.isError).toBeFalsy();
    const u = (await client.callTool({ name: "update_zaehler", arguments: { id: zid, base_version: 1, lage: "Flur" } })) as Inhalt;
    expect((u.structuredContent?.daten as { lage: string }).lage).toBe("Flur");
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, mv.id, { art: "EINZUG" });
    const g = (await client.callTool({ name: "get_uebergabeprotokoll", arguments: { id: p.id } })) as Inhalt;
    expect((g.structuredContent?.daten as { status: string }).status).toBe("ENTWURF");
    const lesClient = await verbinde(lesen.key);
    const verboten = (await lesClient
      .callTool({ name: "update_uebergabeprotokoll", arguments: { id: p.id, base_version: 1 } })
      .catch((e: unknown) => ({ isError: true, content: [{ type: "text", text: String(e) }] }))) as Inhalt;
    expect(verboten.isError).toBe(true);
  });
});
