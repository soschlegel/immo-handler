// Blättern über REST und MCP mit mehr als 200 Dokumenten (DATABASE_URL_TEST): nichts fehlt, nichts doppelt,
// Gesamtzahl und Hinweis; Filter Zeitraum, ohne Text, aus E-Mail, Suche.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as mcp from "@/app/api/mcp/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
const ANZAHL = 431;

type Seite = { eintraege: { id: string; titel: string }[]; gesamt: number; offset: number; anzahl: number; weiter: number | null; hinweis: string | null };

async function bestand() {
  const objekt = await db.wohnobjekt.create({ data: { name: "WEG Groß", strasse: "Weg 1", plz: "12345", ort: "Berlin" } });
  const email = await db.email.create({
    data: { gmailId: "g1", threadId: "t", von: "a@b.de", vonAdresse: "a@b.de", an: "ich@x.de", betreff: "Mail", datum: new Date(), text: "" },
  });
  // Viele Dokumente mit gleichem Datum und gleichem Erstellzeitpunkt: Nur die Id als letzter Schlüssel hält die Reihenfolge stabil.
  const jetzt = new Date("2026-06-01T10:00:00Z");
  await db.dokument.createMany({
    data: Array.from({ length: ANZAHL }, (_, i) => ({
      titel: i % 50 === 0 ? `Protokoll ${i}` : `Dokument ${i}`,
      kategorie: "KORRESPONDENZ" as const,
      datum: i < 30 ? new Date(Date.UTC(2025, 0, 1 + i)) : new Date(Date.UTC(2026, 0, 1)),
      dateiname: `d${i}.pdf`,
      mimeTyp: "application/pdf",
      groesse: 100,
      sha256: i.toString(16).padStart(64, "0"),
      text: i % 3 === 0 ? null : "Text",
      wohnobjektId: objekt.id,
      emailId: i % 7 === 0 ? email.id : null,
      erstelltAm: jetzt,
    })),
  });
  return { objekt };
}

describe.skipIf(!hatTestDatenbank)("Blättern über REST und MCP (Datenbank)", () => {
  const n = mitNutzern();

  it(`REST: ${ANZAHL} Dokumente in Seiten, Gesamtzahl, Hinweis, keine Lücken; Filter`, async () => {
    const b = await bestand();
    const { key } = await neuerKey(n.viewer, "READ");
    const lies = async (abfrage: string) => {
      const r = await liste.GET(
        new Request(`http://localhost/api/v1/dokumente?${abfrage}`, { headers: { authorization: `Bearer ${key}` } }),
        ctx({ art: "dokumente" }),
      );
      return { status: r.status, seite: ((await r.json()) as { daten: Seite }).daten };
    };

    // Ohne neue Parameter: erste Seite wie bisher (200), jetzt mit Gesamtzahl und Hinweis.
    const erste = (await lies(`wohnobjekt=${b.objekt.id}`)).seite;
    expect(erste).toMatchObject({ gesamt: ANZAHL, offset: 0, anzahl: 200, weiter: 200 });
    expect(erste.eintraege).toHaveLength(200);
    expect(erste.hinweis).toContain(`1–200 von ${ANZAHL}`);
    expect(erste.hinweis).toContain("offset=200");

    const ids: string[] = [];
    let offset: number | null = 0;
    let seiten = 0;
    while (offset !== null) {
      const s: Seite = (await lies(`wohnobjekt=${b.objekt.id}&offset=${offset}&anzahl=150`)).seite;
      ids.push(...s.eintraege.map((d) => d.id));
      offset = s.weiter;
      if (offset === null) expect(s.hinweis).toBeNull();
      seiten++;
    }
    expect(seiten).toBe(3);
    expect(ids).toHaveLength(ANZAHL);
    expect(new Set(ids).size).toBe(ANZAHL);

    expect((await lies(`offset=1000`)).seite).toMatchObject({ eintraege: [], gesamt: ANZAHL, weiter: null, hinweis: expect.stringContaining("hinter dem Ende") });
    expect((await lies("anzahl=201")).status).toBe(400);
    expect((await lies("bis=2025-02-30")).status).toBe(400);

    expect((await lies("von=2025-01-01&bis=2025-01-10")).seite.gesamt).toBe(10);
    expect((await lies("ohneText=true")).seite.gesamt).toBe(Math.ceil(ANZAHL / 3));
    expect((await lies("ausEmail=true")).seite.gesamt).toBe(Math.ceil(ANZAHL / 7));
    expect((await lies("suche=protokoll")).seite.eintraege.map((d) => d.titel).sort()).toEqual(
      Array.from({ length: Math.ceil(ANZAHL / 50) }, (_, i) => `Protokoll ${i * 50}`).sort(),
    );
    expect((await lies("suche=100%25")).seite.gesamt).toBe(0); // % ist kein Platzhalter
  });

  it("MCP: liste_dokumente mit offset/anzahl, Beschreibung nennt die Antwortform", async () => {
    await bestand();
    const { key } = await neuerKey(n.viewer, "READ");
    const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
      const req = new Request(input, init);
      return req.method === "POST" ? mcp.POST(req) : req.method === "DELETE" ? mcp.DELETE(req) : mcp.GET(req);
    };
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const werkzeug = (await client.listTools()).tools.find((t) => t.name === "liste_dokumente")!;
    expect(werkzeug.description).toContain("gesamt");
    expect(Object.keys(werkzeug.inputSchema.properties ?? {})).toEqual(expect.arrayContaining(["offset", "anzahl", "suche", "von", "bis", "ohneText"]));
    const r = (await client.callTool({ name: "liste_dokumente", arguments: { anzahl: 50, offset: 400 } })) as { structuredContent: { daten: Seite } };
    expect(r.structuredContent.daten).toMatchObject({ gesamt: ANZAHL, offset: 400, weiter: null, hinweis: null });
    expect(r.structuredContent.daten.eintraege).toHaveLength(ANZAHL - 400);
    const ohne = (await client.callTool({ name: "liste_dokumente", arguments: {} })) as { structuredContent: { daten: Seite } };
    expect(ohne.structuredContent.daten.hinweis).toContain("offset=200");
    await client.close();
  });
});
