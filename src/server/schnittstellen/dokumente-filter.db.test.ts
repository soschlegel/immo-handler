// Filter `jahr`, `ohneBelegdatum` und `fuerMieter` von liste_dokumente über REST und MCP (Paket „nachzug“): dieselbe Bedingung wie die
// Liste „Alle Dokumente“, geprüfte Werte, eingeschränkte Sicht bleibt eingeschränkt (DATABASE_URL_TEST).

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as mcp from "@/app/api/mcp/route";
import * as liste from "@/app/api/v1/[art]/route";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { bauePruefbestand, ernaAkteur } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { dokumente } from "./dokumente";
import { leseFilterWerte } from "./filter-werte";
import { mitNutzern, neuerKey } from "./test-hilfe";

type Seite = { eintraege: { id: string }[]; gesamt: number };
const ids = (s: Seite) => s.eintraege.map((d) => d.id).sort();
const tag = (t: string) => new Date(`${t}T00:00:00Z`);
let nr = 0;
const dok = (daten: Partial<Prisma.DokumentUncheckedCreateInput>) => {
  const n = ++nr;
  return db.dokument.create({ data: { titel: `Dokument ${n}`, kategorie: "RECHNUNG", dateiname: `d-${n}.pdf`, mimeTyp: "application/pdf", groesse: 1, sha256: String(n).padStart(64, "f"), ...daten } });
};
const rest = async (key: string, abfrage: string) => {
  const r = await liste.GET(new Request(`http://localhost/api/v1/dokumente?${abfrage}`, { headers: { authorization: `Bearer ${key}` } }), { params: Promise.resolve({ art: "dokumente" }) });
  const text = await r.text();
  return { status: r.status, text, seite: (JSON.parse(text) as { daten: Seite }).daten };
};
const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
  const req = new Request(input, init);
  return req.method === "POST" ? mcp.POST(req) : req.method === "DELETE" ? mcp.DELETE(req) : mcp.GET(req);
};

describe.skipIf(!hatTestDatenbank)("Filter von liste_dokumente (Datenbank)", () => {
  const n = mitNutzern();

  it("Jahr nach der Jahresmappe, ohne Belegdatum, für Mieter: REST und MCP gleich, auch zusammen", async () => {
    const o = await db.wohnobjekt.create({ data: { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Ort" } });
    const w = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: "WE 1" } });
    const abrechnung = await db.abrechnung.create({ data: { wohnungId: w.id, art: "HAUSGELD", jahr: 2024, zeitraumVon: tag("2024-01-01"), zeitraumBis: tag("2024-12-31") } });
    const mitDatum = await dok({ wohnungId: w.id, datum: tag("2025-12-31"), fuerMieter: true });
    const zurAbrechnung = await dok({ abrechnungId: abrechnung.id, datum: tag("2025-03-01") }); // zählt im Abrechnungsjahr 2024
    const ohneDatum = await dok({ wohnobjektId: o.id, erstelltAm: new Date("2025-05-01T10:00:00Z") }); // Jahr des Hochladens
    const freiOhneDatum = await dok({ wohnungId: w.id, fuerMieter: true, erstelltAm: new Date("2026-02-01T10:00:00Z") });
    const { key } = await neuerKey(n.viewer, "READ");
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const eigenschaften = (await client.listTools()).tools.find((t) => t.name === "liste_dokumente")!.inputSchema.properties ?? {};
    expect(Object.keys(eigenschaften)).toEqual(expect.arrayContaining(["jahr", "ohneBelegdatum", "fuerMieter"]));

    const faelle: [Record<string, string | boolean>, { id: string }[]][] = [
      [{ jahr: "2024" }, [zurAbrechnung]],
      [{ jahr: "2025" }, [mitDatum, ohneDatum]],
      [{ ohneBelegdatum: true }, [ohneDatum, freiOhneDatum]],
      [{ ohneBelegdatum: false, fuerMieter: false }, [mitDatum, zurAbrechnung, ohneDatum, freiOhneDatum]],
      [{ fuerMieter: true }, [mitDatum, freiOhneDatum]],
      [{ jahr: "2026", ohneBelegdatum: true, fuerMieter: true }, [freiOhneDatum]],
      [{ jahr: "2023" }, []],
    ];
    for (const [filter, erwartet] of faelle) {
      const name = JSON.stringify(filter);
      const soll = erwartet.map((d) => d.id).sort();
      const r = await rest(key, new URLSearchParams(Object.entries(filter).map(([k, v]) => [k, String(v)])).toString());
      expect(ids(r.seite), name).toEqual(soll);
      const m = (await client.callTool({ name: "liste_dokumente", arguments: filter })) as { structuredContent: { daten: Seite } };
      expect(ids(m.structuredContent.daten), name).toEqual(soll);
    }

    // Ungültiges Jahr antwortet nie still ungefiltert
    for (const jahr of ["0", "25", "abc", "9999"]) {
      const r = await rest(key, `jahr=${jahr}`);
      expect(r.status, jahr).toBe(400);
      expect(r.text, jahr).toContain("Bitte ein Jahr wie 2025 angeben.");
      expect(await client.callTool({ name: "liste_dokumente", arguments: { jahr } }), jahr).toMatchObject({ isError: true });
    }
    expect((await rest(key, "fuerMieter=ja")).status).toBe(400);
    await client.close();
  });

  it("eingeschränkte Sicht bleibt eingeschränkt: jeder Filter zeigt nur Eigenes, auch wenn Fremdes passt", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    for (const daten of [{ wohnungId: b.eigen.w3a.id }, { wohnungId: b.fremd.w2.id }, { mietverhaeltnisId: b.fremd.mv2.id }]) await dok({ ...daten, fuerMieter: true, erstelltAm: new Date("2025-05-01T10:00:00Z") });
    const erna = ernaAkteur(b.erna.nutzer.id, "key");
    const lies = async (a: Parameters<typeof dokumente.liste>[0], f: Record<string, unknown>) => (await dokumente.liste(a, leseFilterWerte([...dokumente.filter!], Object.entries(f)))) as unknown as Seite;
    const eigene = new Set(ids(await lies(erna, {})));
    for (const filter of [{ jahr: "2025" }, { ohneBelegdatum: true }, { fuerMieter: true }]) {
      const name = JSON.stringify(filter);
      const alle = ids(await lies(n.viewer.sitzung, filter));
      const ihre = ids(await lies(erna, filter));
      expect(ihre.length, name).toBeGreaterThan(0);
      expect(ihre, name).toEqual(alle.filter((id) => eigene.has(id)));
      expect(ihre.length, name).toBeLessThan(alle.length);
    }
  });
});
