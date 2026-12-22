// MCP-Werkzeug „erfasse_mietzahlung“ mit Schreib-Key über die echte Route (Paket „mietkonto“): Buchungen entstehen,
// Aufteilung Monat für Monat, AuditLog mit Kanal KEY; Lese-Key sieht das Werkzeug nicht.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import { db } from "@/server/db";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { hatTestDatenbank, mieterEingabe } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { heute } from "@/lib/datum";
import { mitNutzern, neuerKey } from "../test-hilfe";

async function anRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return route.POST(req);
  if (req.method === "DELETE") return route.DELETE(req);
  return route.GET(req);
}

async function verbinde(key: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}

type Inhalt = { content: { type: string; text: string }[]; structuredContent?: { daten?: Record<string, unknown> }; isError?: boolean };

describe.skipIf(!hatTestDatenbank)("MCP erfasse_mietzahlung (Datenbank)", () => {
  const n = mitNutzern();

  it("Schreib-Key erfasst eine Zahlung über zwei Monate; Lese-Key hat das Werkzeug nicht", async () => {
    const objekt = await legeWohnobjektAn(n.editor.sitzung, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(n.editor.sitzung, objekt.id, { bezeichnung: "WE 1" });
    const h = heute();
    const beginn = new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), 1)).toISOString().slice(0, 10);
    const mv = await legeMietverhaeltnisAn(n.editor.sitzung, wohnung.id, { beginn, kaltmiete: "640", nebenkostenVorauszahlung: "130", mieter: mieterEingabe });

    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const r = (await client.callTool({
      name: "erfasse_mietzahlung",
      arguments: { mietverhaeltnisId: mv.id, datum: h.toISOString().slice(0, 10), betragCent: 154_000, beschreibung: "Miete zwei Monate" },
    })) as Inhalt;
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent?.daten).toMatchObject({ mieteCent: 128_000, vorauszahlungCent: 26_000, monate: [expect.anything(), expect.anything()] });
    const b = await db.buchung.findMany({ where: { mietverhaeltnisId: mv.id }, orderBy: { kategorie: "asc" } });
    expect(b.map((x) => [x.kategorie, x.betragCent, x.beschreibung])).toEqual([
      ["MIETE", 128_000, "Miete zwei Monate"],
      ["NEBENKOSTEN_VORAUSZAHLUNG", 26_000, "Miete zwei Monate"],
    ]);
    expect(await db.auditLog.count({ where: { aktion: "mietzahlung", objektId: mv.id, kanal: "KEY" } })).toBe(1);
    await client.close();

    const { key: leseKey } = await neuerKey(n.viewer, "READ");
    const lesen = await verbinde(leseKey);
    expect((await lesen.listTools()).tools.map((t) => t.name)).not.toContain("erfasse_mietzahlung");
    await lesen.close();
  });
});
