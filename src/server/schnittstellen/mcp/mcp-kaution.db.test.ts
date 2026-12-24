// MCP und REST für das Paket „kaution“ mit echtem Key über die echten Routen: create_kautionsbewegung (auch Einbehalt
// mit Buchung), get_kaution, liste_kautionen, liste_kautionsbewegungen, get_kautionsbewegung, liste_mahnschreiben,
// get_mahnschreiben; Lese-Key sieht kein create; dokumentId am Zählerstand über REST (Foto setzen, behalten, entfernen).

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as unter from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { heute } from "@/lib/datum";
import { db } from "@/server/db";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { erstelleMahnschreiben } from "@/server/dienste/mahnwesen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { legeZaehlerAn } from "@/server/dienste/zaehler";
import { testPng } from "@/server/pdf/test-hilfe";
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
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
};
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

describe.skipIf(!hatTestDatenbank)("MCP und REST – Paket „kaution“ (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-kaution-mcp-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Kaution lesen, Bewegung erfassen, Mahnverlauf lesen", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn: "2025-06-01", kaltmiete: "600", kaution: "1800", mieter: [{ name: "Erika Muster" }] });
    await erstelleMahnschreiben(ed, mv.id, { art: "ERINNERUNG" });

    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const ruf = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Inhalt;

    const neu = await ruf("create_kautionsbewegung", { mietverhaeltnisId: mv.id, datum: "2025-06-01", art: "EINZAHLUNG", betragCent: 60000, text: "1. Rate" });
    expect(neu.isError).toBeFalsy();
    expect(neu.structuredContent?.daten).toMatchObject({ art: "EINZAHLUNG", betragCent: 60000, buchungId: null });
    const einbehalt = await ruf("create_kautionsbewegung", { mietverhaeltnisId: mv.id, datum: "2026-12-01", art: "EINBEHALT", grund: "MIETE", betragCent: 10000, buchungAnlegen: true });
    expect(einbehalt.isError).toBeFalsy();
    expect(await db.buchung.count({ where: { mietverhaeltnisId: mv.id, kategorie: "MIETE", beschreibung: { startsWith: "Verrechnung mit der Kaution" } } })).toBe(1);
    const zuViel = await ruf("create_kautionsbewegung", { mietverhaeltnisId: mv.id, datum: "2026-12-02", art: "RUECKZAHLUNG", betragCent: 999999 });
    expect(zuViel.isError).toBe(true);

    const k = await ruf("get_kaution", { id: mv.id });
    expect(k.structuredContent?.daten).toMatchObject({ vereinbartCent: 180000, eingezahltCent: 60000, einbehaltenCent: 10000, guthabenCent: 50000, status: "offen" });
    const alle = await ruf("liste_kautionen", {});
    expect(alle.structuredContent?.daten?.eintraege?.map((e) => e.mietverhaeltnisId)).toEqual([mv.id]);
    const bew = await ruf("liste_kautionsbewegungen", { mietverhaeltnis: mv.id });
    expect(bew.structuredContent?.daten?.eintraege).toHaveLength(2);
    const eine = await ruf("get_kautionsbewegung", { id: String(neu.structuredContent?.daten?.id) });
    expect(eine.structuredContent?.daten).toMatchObject({ text: "1. Rate" });
    const mahn = await ruf("liste_mahnschreiben", { mietverhaeltnis: mv.id });
    const erstes = mahn.structuredContent?.daten?.eintraege?.[0];
    expect(erstes).toMatchObject({ art: "ERINNERUNG", erledigtDurchZahlungAm: null });
    const einzelnes = await ruf("get_mahnschreiben", { id: String(erstes?.id) });
    expect(einzelnes.structuredContent?.daten).toMatchObject({ art: "ERINNERUNG" });
    // Schreiben erzeugen gibt es über MCP nicht
    expect((await client.listTools()).tools.map((t) => t.name)).not.toContain("create_mahnschreiben");
    await client.close();
    expect(await db.auditLog.count({ where: { objektArt: "Kautionsbewegung", kanal: "KEY" } })).toBe(2);

    const { key: leseKey } = await neuerKey(n.viewer, "READ");
    const lesen = await verbinde(leseKey);
    const namen = (await lesen.listTools()).tools.map((t) => t.name);
    expect(namen).toContain("get_kaution");
    expect(namen).not.toContain("create_kautionsbewegung");
    await lesen.close();

    // REST: dieselbe Art
    const r = await einzel.GET(anfrage(`kautionen/${mv.id}`, leseKey), ctx({ art: "kautionen", id: mv.id }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { daten: Record<string, unknown> }).daten).toMatchObject({ guthabenCent: 50000 });
  });

  it("Paket „kaution2“: als erledigt markieren und zurücknehmen über MCP und REST; ohne Begründung 400, laufend 422, Lese-Key abgelehnt", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const anlegen = (beginn: string, ende: string) => legeMietverhaeltnisAn(ed, wohnung.id, { beginn, ende, kaltmiete: "600", kaution: "1800", mieter: [{ name: "Erika Muster" }] });
    const alt = await anlegen("2020-01-01", "2023-12-31");
    const laufend = await anlegen("2024-01-01", "");
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const ruf = async (args: Record<string, unknown>) => (await client.callTool({ name: "markiere_kaution_erledigt", arguments: args })) as Inhalt;
    expect((await ruf({ mietverhaeltnisId: alt.id, datum: "2024-01-05", grund: "bar zurückgegeben" })).structuredContent?.daten).toMatchObject({
      status: "erledigt",
      erledigt: { datum: "2024-01-05", grund: "bar zurückgegeben" },
      hinweise: { nochAbzurechnen: false },
    });
    expect((await ruf({ mietverhaeltnisId: alt.id, zuruecknehmen: true })).structuredContent?.daten).toMatchObject({ status: "offen", erledigt: null, hinweise: { nochAbzurechnen: true } });
    await client.close();

    const post = (id: string, k: string, body: unknown) =>
      unter.POST(anfrage(`kautionen/${id}/erledigt`, k, { method: "POST", body: JSON.stringify(body) }), ctx({ art: "kautionen", id, unterpfad: "erledigt" }));
    expect((await post(alt.id, key, { datum: "2024-01-05" })).status).toBe(400);
    expect((await post(laufend.id, key, { datum: "2024-01-05", grund: "x" })).status).toBe(422);
    const { key: leseKey } = await neuerKey(n.editor, "READ");
    expect((await post(alt.id, leseKey, { datum: "2024-01-05", grund: "x" })).status).toBe(403);
    const r = await post(alt.id, key, { datum: "2024-01-05", grund: "bar" });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { daten: Record<string, unknown> }).daten).toMatchObject({ status: "erledigt" });
  });

  it("Zählerstand mit Foto über REST: dokumentId setzen, behalten, entfernen; fremdes Dokument abgelehnt", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const andere = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 2" });
    const zaehler = await legeZaehlerAn(ed, { ort: `wohnung:${wohnung.id}`, art: "STROM", nummer: "Z-1" });
    const foto = await legeDokumentAn(ed, { titel: "Ablesung", kategorie: "PROTOKOLL", wohnungId: wohnung.id }, { name: "a.png", inhalt: testPng(40, 30) });
    const fremd = await legeDokumentAn(ed, { titel: "Fremd", kategorie: "PROTOKOLL", wohnungId: andere.id }, { name: "b.png", inhalt: testPng(40, 31) });
    const { key } = await neuerKey(n.editor, "WRITE");
    const post = (body: unknown) => liste.POST(anfrage("zaehlerstaende", key, { method: "POST", body: JSON.stringify(body) }), ctx({ art: "zaehlerstaende" }));
    const datum = heute().toISOString().slice(0, 10);
    expect((await post({ zaehlerId: zaehler.id, datum, stand: 10, dokumentId: fremd.id })).status).toBe(400);
    const r = await post({ zaehlerId: zaehler.id, datum, stand: 10, dokumentId: foto.id });
    expect(r.status).toBe(201);
    const stand = ((await r.json()) as { daten: { id: string; version: number; dokumentId: string } }).daten;
    expect(stand.dokumentId).toBe(foto.id);
    const patch = (body: unknown) => einzel.PATCH(anfrage(`zaehlerstaende/${stand.id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art: "zaehlerstaende", id: stand.id }));
    const behalten = (await (await patch({ base_version: 1, notiz: "geprüft" })).json()) as { daten: { dokumentId: string | null; version: number } };
    expect(behalten.daten.dokumentId).toBe(foto.id);
    const weg = (await (await patch({ base_version: behalten.daten.version, dokumentId: null })).json()) as { daten: { dokumentId: string | null } };
    expect(weg.daten.dokumentId).toBeNull();
    // das Dokument bleibt
    expect(await db.dokument.count({ where: { id: foto.id } })).toBe(1);
  });
});
