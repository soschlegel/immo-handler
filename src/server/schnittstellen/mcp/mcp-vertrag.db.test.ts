// MCP und REST für das Paket „vertrag“ mit echtem Key über die echten Routen: create_vertragsdokument (Verknüpfen eines
// hochgeladenen Dokuments), update_vertragsdokument, liste_/get_vertragsdokument, get_mietverhaeltnis mit „mietvertrag“;
// die Freigabe für Mieter gibt es dort nicht (unbekanntes Feld), ein Lese-Key sieht kein create.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { testPdf } from "@/server/dienste/test-pdf";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { keyBegrenzung } from "../begrenzung";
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

type Inhalt = { content: { type: string; text: string }[]; structuredContent?: { daten?: Record<string, unknown> & { eintraege?: Record<string, unknown>[] } }; isError?: boolean };
const BASIS = "http://localhost/api/v1";
const anfrage = (pfad: string, key: string, init: RequestInit = {}) => {
  keyBegrenzung.leeren();
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
};
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

describe.skipIf(!hatTestDatenbank)("MCP und REST – Paket „vertrag“ (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-vertrag-mcp-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Exemplar und Nachtrag verknüpfen, ändern, lesen; get_mietverhaeltnis zeigt den geltenden Vertrag", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn: "2019-03-01", kaltmiete: "600", mieter: [{ name: "Erika Muster" }] });
    const pdf = (t: string) => ({ name: `${t}.pdf`, inhalt: testPdf(t) });
    const scan = await legeDokumentAn(ed, { titel: "Mietvertrag 2019", kategorie: "MIETVERTRAG", mietverhaeltnisId: mv.id }, pdf("scan"));
    const nachtrag = await legeDokumentAn(ed, { titel: "Nachtrag 2023", kategorie: "MIETVERTRAG", mietverhaeltnisId: mv.id }, pdf("nachtrag"));

    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const ruf = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Inhalt;

    const ex = await ruf("create_vertragsdokument", { mietverhaeltnisId: mv.id, art: "VERTRAG", dokumentId: scan.id, unterschriebenAm: "2019-02-20", vermieterUnterschrieben: true, mieterUnterschrieben: false });
    expect(ex.isError).toBeFalsy();
    expect(ex.structuredContent?.daten).toMatchObject({ art: "VERTRAG", dokumentId: scan.id, vollstaendig: false, mietvertragsentwurfId: null });
    const id = ex.structuredContent?.daten?.id as string;
    const geaendert = await ruf("update_vertragsdokument", { id, base_version: 1, mieterUnterschrieben: true });
    expect(geaendert.isError).toBeFalsy();
    expect(geaendert.structuredContent?.daten).toMatchObject({ vollstaendig: true, unterschriebenAm: "2019-02-20", dokumentId: scan.id });

    const nt = await ruf("create_vertragsdokument", { mietverhaeltnisId: mv.id, art: "NACHTRAG", bezeichnung: "Mieterhöhung", dokumentId: nachtrag.id, unterschriebenAm: "2023-01-15", gueltigAb: "2023-03-01", vermieterUnterschrieben: true, mieterUnterschrieben: true });
    expect(nt.isError).toBeFalsy();
    // Freigabe für Mieter ist kein Feld; fehlende Pflicht und Zukunft abgelehnt
    const frei = await ruf("create_vertragsdokument", { mietverhaeltnisId: mv.id, art: "ANLAGE", bezeichnung: "X", dokumentId: nachtrag.id, unterschriebenAm: "2023-01-15", vermieterUnterschrieben: true, fuerMieter: true });
    expect(frei.isError).toBe(true);
    const zukunft = await ruf("create_vertragsdokument", { mietverhaeltnisId: mv.id, art: "ANLAGE", bezeichnung: "X", dokumentId: nachtrag.id, unterschriebenAm: "2099-01-01", vermieterUnterschrieben: true });
    expect(zukunft.isError).toBe(true);
    expect(await db.dokument.count({ where: { fuerMieter: true } })).toBe(0);

    const l = await ruf("liste_vertragsdokumente", { mietverhaeltnis: mv.id });
    expect(l.structuredContent?.daten?.eintraege?.map((e) => e.art)).toEqual(["VERTRAG", "NACHTRAG"]);
    expect((await ruf("get_vertragsdokument", { id })).structuredContent?.daten).toMatchObject({ id, art: "VERTRAG" });
    const mvAntwort = await ruf("get_mietverhaeltnis", { id: mv.id });
    expect(mvAntwort.structuredContent?.daten?.mietvertrag).toMatchObject({ geltend: { id, dokumentId: scan.id }, erzeugt: [], extern: { zustand: "unterschrieben" } });

    // REST mit Lese-Key: lesen ja, anlegen nein; MCP-Lese-Key ohne create
    const { key: leseKey } = await neuerKey(n.editor, "READ", "Lesen");
    const r = await einzel.GET(anfrage(`mietverhaeltnisse/${mv.id}`, leseKey), ctx({ art: "mietverhaeltnisse", id: mv.id }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { daten: { mietvertrag: { geltend: { id: string } } } }).daten.mietvertrag.geltend.id).toBe(id);
    const post = await liste.POST(anfrage("vertragsdokumente", leseKey, { method: "POST", body: JSON.stringify({ mietverhaeltnisId: mv.id, dokumentId: nachtrag.id, unterschriebenAm: "2023-01-01", vermieterUnterschrieben: true, art: "ANLAGE", bezeichnung: "X" }) }), ctx({ art: "vertragsdokumente" }));
    expect(post.status).toBe(403);
    const lese = await verbinde(leseKey);
    expect((await lese.listTools()).tools.map((t) => t.name)).not.toContain("create_vertragsdokument");
    // REST-Liste ohne Pflichtfilter
    expect((await liste.GET(anfrage("vertragsdokumente", leseKey), ctx({ art: "vertragsdokumente" }))).status).toBe(400);
  });
});
