// `umfang` bei Leerstand und Kaltmiete je m² kommt über REST und MCP an (Paket „nachzug“, DATABASE_URL_TEST).

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as mcp from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import { db } from "@/server/db";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const tag = (t: string) => new Date(`${t}T00:00:00Z`);

describe.skipIf(!hatTestDatenbank)("Auswertungen über die Schnittstelle (Datenbank)", () => {
  const n = mitNutzern();

  it("Leerstand und Kaltmiete je m² nennen über REST und MCP, für wie viele Einheiten sie gelten", async () => {
    const o = await db.wohnobjekt.create({ data: { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Ort" } });
    const einheit = (bezeichnung: string, daten: object = {}) => db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung, ...daten } });
    const vermietet = (wohnungId: string, beginn: string, kaltmieteCent: number) =>
      db.mietverhaeltnis.create({ data: { wohnungId, beginn: tag(beginn), kaltmieteCent, mietstufen: { create: { gueltigAb: tag(beginn), kaltmieteCent } } } });
    const a = await einheit("WE 1", { wohnflaecheQm: "50", kaufdatum: tag("2020-01-01") });
    const b = await einheit("WE 2", { kaufdatum: tag("2020-01-01") }); // ohne Wohnfläche
    const c = await einheit("WE 3"); // ohne Kaufdatum und Mietverhältnis
    await vermietet(a.id, "2025-07-01", 60_000);
    await vermietet(b.id, "2020-01-01", 90_000);

    const { key } = await neuerKey(n.viewer, "READ");
    const r = await einzel.GET(new Request("http://localhost/api/v1/auswertungen/ueberschuss?von=2025&bis=2025", { headers: { authorization: `Bearer ${key}` } }), { params: Promise.resolve({ art: "auswertungen", id: "ueberschuss" }) });
    expect(r.status).toBe(200);
    type Antwort = { daten: { jahre: Record<string, unknown>[] } };
    const rest = ((await r.json()) as Antwort).daten.jahre[0];

    const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
      const req = new Request(input, init);
      return req.method === "POST" ? mcp.POST(req) : req.method === "DELETE" ? mcp.DELETE(req) : mcp.GET(req);
    };
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const m = (await client.callTool({ name: "get_auswertung", arguments: { id: "ueberschuss", von: "2025", bis: "2025" } })) as { structuredContent: Antwort };
    await client.close();

    for (const [weg, jahr] of [["REST", rest], ["MCP", m.structuredContent.daten.jahre[0]]] as const) {
      // WE 1 181 Tage leer, WE 2 nie: 181 / 730
      expect(jahr.leerstandBp, weg).toEqual({ wert: 2479, fehlt: [], umfang: { ueber: 2, von: 3, ohne: [{ grund: "Kaufdatum oder Mietverhältnis", ort: "Lindenhof · WE 3", wohnungId: c.id }] } });
      expect(jahr.leerstandTage, weg).toBe(181);
      expect(jahr.kaltmieteJeQmCent, weg).toEqual({ wert: 1200, fehlt: [], umfang: { ueber: 1, von: 2, ohne: [{ grund: "Wohnfläche", ort: "Lindenhof · WE 2", wohnungId: b.id }] } });
    }
  });
});
