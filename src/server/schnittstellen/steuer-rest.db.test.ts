// Paket „steuer“ über REST und MCP gegen DATABASE_URL_TEST: Abschreibungsreihen (lesen, anlegen, ändern, echte
// MCP-Aufrufe per Key), Rücklage an der Hausgeld-Abrechnung, Verteilung an der Buchung (abwärtsverträglich).

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import * as mcp from "@/app/api/mcp/route";
import { db } from "@/server/db";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";

function anfrage(pfad: string, key: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
type Antwort = { daten: Record<string, unknown> & { eintraege: Record<string, unknown>[] }; fehler?: string; felder?: Record<string, string> };
const json = async (r: Response) => (await r.json()) as Antwort;
const holeListe = (art: string, key: string, abfrage = "") => liste.GET(anfrage(`${art}${abfrage}`, key), ctx({ art }));
const lege = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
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
const daten = (r: Inhalt) => r.structuredContent?.daten as Record<string, unknown> & { eintraege?: Record<string, unknown>[] };

describe.skipIf(!hatTestDatenbank)("Paket „steuer“ über REST und MCP (Datenbank)", () => {
  const n = mitNutzern();

  it("Paket „steuer2“ – REST: bewegliches Wirtschaftsgut (Art fest, satzBp null), Entfernung am Wohnobjekt, Anfahrt", async () => {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(n.editor.sitzung);
    const { key } = await neuerKey(n.editor, "WRITE");
    let r = await lege("abschreibungen", key, { wohnungId: wohnungA.id, art: "BEWEGLICH", bezeichnung: "Einbauküche", bemessungCent: 200_000, nutzungsdauerJahre: 10, beginn: "2023-10-15" });
    expect(r.status).toBe(201);
    const a = (await json(r)).daten;
    expect(a).toMatchObject({ art: "BEWEGLICH", nutzungsdauerJahre: 10, satzBp: null, dokumentId: null });
    r = await aendere("abschreibungen", a.id as string, key, { base_version: 1, ende: "2026-06-30" });
    expect((await json(r)).daten).toMatchObject({ art: "BEWEGLICH", nutzungsdauerJahre: 10, ende: "2026-06-30", version: 2 });
    r = await aendere("abschreibungen", a.id as string, key, { base_version: 2, art: "GEBAEUDE", satzBp: 200, nutzungsdauerJahre: null });
    expect((await json(r)).felder).toHaveProperty("art");
    r = await lege("abschreibungen", key, { wohnungId: wohnungA.id, art: "BEWEGLICH", bezeichnung: "x", bemessungCent: 100, satzBp: 200, beginn: "2024-01-01" });
    expect(Object.keys((await json(r)).felder!).sort()).toEqual(["nutzungsdauerJahre", "satzBp"]);

    r = await aendere("wohnobjekte", objekt.id, key, { base_version: 1, entfernungKm: 23.4 });
    expect((await json(r)).daten).toMatchObject({ entfernungKm: 23.4 });
    r = await aendere("wohnobjekte", objekt.id, key, { base_version: 2, notiz: "x" });
    expect((await json(r)).daten).toMatchObject({ entfernungKm: 23.4 });
    r = await aendere("wohnobjekte", objekt.id, key, { base_version: 3, entfernungKm: 23.45 });
    expect((await json(r)).felder).toHaveProperty("entfernungKm");

    const fahrt = (k: string, id: string, body: unknown) =>
      unterpfad.POST(anfrage(`wohnungen/${id}/anfahrt`, k, { method: "POST", body: JSON.stringify(body) }), ctx({ art: "wohnungen", id, unterpfad: "anfahrt" }));
    r = await fahrt(key, wohnungA.id, { datum: "2026-03-10", grund: "BESICHTIGUNG", entfernungKm: 10, weitereWohnungIds: [wohnungB.id] });
    expect(r.status).toBe(201);
    expect((await json(r)).daten).toMatchObject({ betragCent: 600, buchungen: [{ wohnungId: wohnungA.id, betragCent: 300 }, { wohnungId: wohnungB.id, betragCent: 300 }] });
    r = await fahrt(key, wohnungA.id, { datum: "2026-03-10", grund: "BESICHTIGUNG", entfernungKm: 0 });
    expect((await json(r)).felder).toHaveProperty("entfernungKm");
    const { key: lesen } = await neuerKey(n.editor, "READ");
    expect((await fahrt(lesen, wohnungA.id, { datum: "2026-03-10", grund: "BESICHTIGUNG" })).status).toBe(403);
    expect((await fahrt(key, "gibtsnicht", { datum: "2026-03-10", grund: "BESICHTIGUNG" })).status).toBe(404);
  });

  it("Paket „steuer2“ – MCP: erfasse_anfahrt und create_abschreibung mit echtem Key; Lese-Key sieht das Werkzeug nicht", async () => {
    const { wohnungA } = await finanzBestand(n.editor.sitzung);
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const r = (await client.callTool({ name: "erfasse_anfahrt", arguments: { wohnungId: wohnungA.id, datum: "2026-03-10", grund: "UEBERGABE", entfernungKm: 23, entfernungSpeichern: true } })) as Inhalt;
    expect(r.isError).toBeFalsy();
    expect(daten(r)).toMatchObject({ betragCent: 1_380, entfernungGespeichert: true, hinweis: null });
    expect(await db.buchung.findFirstOrThrow({ where: { wohnungId: wohnungA.id } })).toMatchObject({ kategorie: "FAHRTKOSTEN", betragCent: 1_380 });
    // Paket „kaution2“: Folgejahr ohne eingetragenen Satz → übernommen, mit Hinweis
    const folge = (await client.callTool({ name: "erfasse_anfahrt", arguments: { wohnungId: wohnungA.id, datum: "2027-01-04", grund: "UEBERGABE" } })) as Inhalt;
    expect(daten(folge)).toMatchObject({ betragCent: 1_380, hinweis: "Satz aus 2026 übernommen – bitte prüfen" });
    const k = (await client.callTool({ name: "create_abschreibung", arguments: { wohnungId: wohnungA.id, art: "BEWEGLICH", bezeichnung: "Möbel", bemessungCent: 130_000, nutzungsdauerJahre: 13, beginn: "2024-01-01" } })) as Inhalt;
    expect(daten(k)).toMatchObject({ art: "BEWEGLICH", nutzungsdauerJahre: 13 });
    await client.close();
    const { key: lesen } = await neuerKey(n.editor, "READ");
    const leser = await verbinde(lesen);
    expect((await leser.listTools()).tools.map((t) => t.name)).not.toContain("erfasse_anfahrt");
    await leser.close();
  });

  it("REST Abschreibungen: anlegen in Cent und Basispunkten, Liste mit Ortsfilter, Teiländerung, Ort fest", async () => {
    const { objekt, wohnungA } = await finanzBestand(n.editor.sitzung);
    const { key, praefix } = await neuerKey(n.editor, "WRITE");
    let r = await lege("abschreibungen", key, { wohnungId: wohnungA.id, bezeichnung: "Kauf 2024", bemessungCent: 20_000_000, satzBp: 250, beginn: "2024-04-15" });
    expect(r.status).toBe(201);
    const a = (await json(r)).daten;
    expect(a).toMatchObject({ bezeichnung: "Kauf 2024", bemessungCent: 20_000_000, satzBp: 250, beginn: "2024-04-15", ende: null, wohnungId: wohnungA.id, version: 1 });
    await lege("abschreibungen", key, { wohnobjektId: objekt.id, bezeichnung: "Dach", bemessungCent: 100, satzBp: 200, beginn: "2025-01-01" });
    expect((await json(await holeListe("abschreibungen", key, `?wohnung=${wohnungA.id}`))).daten.eintraege.map((x) => x.bezeichnung)).toEqual(["Kauf 2024"]);
    expect((await json(await holeListe("abschreibungen", key, `?wohnobjekt=${objekt.id}`))).daten).toMatchObject({ gesamt: 1 });

    r = await aendere("abschreibungen", a.id as string, key, { base_version: 1, satzBp: 300, ende: "2030-06-30" });
    expect((await json(r)).daten).toMatchObject({ satzBp: 300, ende: "2030-06-30", bemessungCent: 20_000_000, version: 2 });
    r = await aendere("abschreibungen", a.id as string, key, { base_version: 2, satzBp: 0 });
    expect(r.status).toBe(400);
    r = await aendere("abschreibungen", a.id as string, key, { base_version: 2, wohnobjektId: objekt.id });
    expect((await json(r)).felder).toEqual({ wohnobjektId: "Unbekanntes Feld." });
    r = await aendere("abschreibungen", a.id as string, key, { base_version: 2, ende: "2020-01-01" });
    expect((await json(r)).felder).toHaveProperty("ende");
    const audit = await db.auditLog.findMany({ where: { objektArt: "Abschreibung", objektId: a.id as string } });
    expect(audit.map((x) => [x.aktion, x.kanal, x.keyPraefix])).toEqual([
      ["anlegen", "KEY", praefix],
      ["aendern", "KEY", praefix],
    ]);
    const { key: lesen } = await neuerKey(n.editor, "READ");
    expect((await lege("abschreibungen", lesen, { wohnungId: wohnungA.id, bezeichnung: "x", bemessungCent: 1, satzBp: 1, beginn: "2024-01-01" })).status).toBe(403);
  });

  it("MCP: liste_abschreibungen, get_abschreibung, create_abschreibung und update_abschreibung mit echtem Aufruf per Key", async () => {
    const { wohnungA } = await finanzBestand(n.editor.sitzung);
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    try {
      const neu = (await client.callTool({
        name: "create_abschreibung",
        arguments: { wohnungId: wohnungA.id, bezeichnung: "Kauf", bemessungCent: 15_000_000, satzBp: 200, beginn: "2023-07-01" },
      })) as Inhalt;
      expect(neu.isError).toBeFalsy();
      const id = daten(neu).id as string;
      const geaendert = (await client.callTool({ name: "update_abschreibung", arguments: { id, base_version: 1, notiz: "laut Kaufvertrag" } })) as Inhalt;
      expect(daten(geaendert)).toMatchObject({ notiz: "laut Kaufvertrag", satzBp: 200, version: 2 });
      expect(daten((await client.callTool({ name: "get_abschreibung", arguments: { id } })) as Inhalt)).toMatchObject({ bemessungCent: 15_000_000 });
      const l = daten((await client.callTool({ name: "liste_abschreibungen", arguments: { wohnung: wohnungA.id } })) as Inhalt);
      expect(l.eintraege?.map((x) => x.id)).toEqual([id]);
    } finally {
      await client.close();
    }
  });

  it("Paket „hinweise“: ohneAbschreibung lesbar, über update_wohnung (MCP per Key) und REST setzbar; fehlt = bleibt", async () => {
    const { wohnungA, wohnungB } = await finanzBestand(n.editor.sitzung);
    const { key, praefix } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    try {
      const vorher = daten((await client.callTool({ name: "get_wohnung", arguments: { id: wohnungA.id } })) as Inhalt);
      expect(vorher).toMatchObject({ ohneAbschreibung: false, ohneAbschreibungGrund: null, version: 1 });
      const gesetzt = (await client.callTool({
        name: "update_wohnung",
        arguments: { id: wohnungA.id, base_version: 1, ohneAbschreibung: true, ohneAbschreibungGrund: "Stellplatz ohne Gebäudeanteil" },
      })) as Inhalt;
      expect(gesetzt.isError).toBeFalsy();
      expect(daten(gesetzt)).toMatchObject({ ohneAbschreibung: true, ohneAbschreibungGrund: "Stellplatz ohne Gebäudeanteil", version: 2 });
      const notiz = (await client.callTool({ name: "update_wohnung", arguments: { id: wohnungA.id, base_version: 2, notiz: "Tiefgarage" } })) as Inhalt;
      expect(daten(notiz)).toMatchObject({ ohneAbschreibung: true, ohneAbschreibungGrund: "Stellplatz ohne Gebäudeanteil", notiz: "Tiefgarage" });
      const falsch = (await client.callTool({ name: "update_wohnung", arguments: { id: wohnungA.id, base_version: 3, ohneAbschreibung: "ja" } })) as Inhalt;
      expect(falsch.isError).toBe(true);
      const liste = daten((await client.callTool({ name: "liste_wohnungen", arguments: { wohnobjekt: wohnungA.wohnobjektId } })) as Inhalt);
      expect(liste.eintraege?.find((x) => x.id === wohnungA.id)).toMatchObject({ ohneAbschreibung: true });
    } finally {
      await client.close();
    }
    const audit = await db.auditLog.findMany({ where: { objektArt: "Wohnung", objektId: wohnungA.id, aktion: "aendern" } });
    expect(audit.every((x) => x.kanal === "KEY" && x.keyPraefix === praefix)).toBe(true);
    // REST: mit Reihe am Objekt abgelehnt
    await lege("abschreibungen", key, { wohnobjektId: wohnungB.wohnobjektId, bezeichnung: "Dach", bemessungCent: 100, satzBp: 200, beginn: "2025-01-01" });
    const r = await aendere("wohnungen", wohnungB.id, key, { base_version: 1, ohneAbschreibung: true });
    expect(r.status).toBe(422);
    expect((await db.wohnung.findUnique({ where: { id: wohnungA.id } }))?.ohneAbschreibung).toBe(false);
  });

  it("REST Abrechnung: Rücklage nur an Hausgeld; REST Buchung: Verteilung nur bei Instandhaltung; fehlt = bleibt", async () => {
    const { wohnungA, mvA } = await finanzBestand(n.editor.sitzung);
    const { key } = await neuerKey(n.editor, "WRITE");
    let r = await lege("abrechnungen", key, { wohnungId: wohnungA.id, art: "HAUSGELD", jahr: 2025, ruecklageZufuehrungCent: 78_000, ruecklageEntnahmeCent: 115_000 });
    expect(r.status).toBe(201);
    const hg = (await json(r)).daten;
    expect(hg).toMatchObject({ ruecklageZufuehrungCent: 78_000, ruecklageEntnahmeCent: 115_000, ruecklageStandCent: null });
    r = await aendere("abrechnungen", hg.id as string, key, { base_version: hg.version, notiz: "geprüft" });
    expect((await json(r)).daten).toMatchObject({ ruecklageZufuehrungCent: 78_000, notiz: "geprüft" });
    r = await lege("abrechnungen", key, { wohnungId: wohnungA.id, art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: mvA.id, ruecklageZufuehrungCent: 1 });
    expect(r.status).toBe(400);
    expect((await json(r)).felder).toHaveProperty("ruecklageZufuehrungCent");

    r = await lege("buchungen", key, { wohnungId: wohnungA.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betragCent: 900_000, datum: "2025-06-01", verteilungJahre: 3 });
    expect(r.status).toBe(201);
    const b = (await json(r)).daten;
    expect(b).toMatchObject({ verteilungJahre: 3, restAnsetzenJahr: null });
    r = await aendere("buchungen", b.id as string, key, { base_version: 1, beschreibung: "Dach" });
    expect((await json(r)).daten).toMatchObject({ verteilungJahre: 3, beschreibung: "Dach" });
    r = await aendere("buchungen", b.id as string, key, { base_version: 2, restAnsetzenJahr: 2025 });
    expect((await json(r)).felder).toHaveProperty("restAnsetzenJahr");
    // Paket „sperre2“: Jahr der Zahlung abgelaufen → nur mit Bestätigung
    r = await aendere("buchungen", b.id as string, key, { base_version: 2, restAnsetzenJahr: 2026 });
    expect(r.status).toBe(422);
    expect((await json(r)).fehler).toMatch(/Bitte ausdrücklich bestätigen: Die Verteilung läuft seit 2025/);
    r = await aendere("buchungen", b.id as string, key, { base_version: 2, restAnsetzenJahr: 2026, verteilungBestaetigt: true });
    expect((await json(r)).daten).toMatchObject({ restAnsetzenJahr: 2026 });
    r = await lege("buchungen", key, { wohnungId: wohnungA.id, art: "AUSGABE", kategorie: "VERWALTUNG", betragCent: 100, datum: "2025-06-01", verteilungJahre: 2 });
    expect((await json(r)).felder).toHaveProperty("verteilungJahre");
  });
});
