// MCP und REST für das Paket „mieterhoehung“ mit echtem Key über die echten Routen: pruefe_mieterhoehung (speichert nichts),
// liste_mieterhoehungen, get_mieterhoehung, neue Felder an Mietverhältnis und Wohnobjekt; kein Weg zum Schreiben.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as unter from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import { db } from "@/server/db";
import { setzeDaempfung, setzeMietanpassung } from "@/server/dienste/mietanpassung";
import { erstelleVerlangen } from "@/server/dienste/mieterhoehungen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { mitNutzern, neuerKey } from "../test-hilfe";

type Inhalt = { content: { text: string }[]; structuredContent?: { daten?: Record<string, unknown> & { eintraege?: Record<string, unknown>[] } }; isError?: boolean };
const anfrage = (pfad: string, key: string) => new Request(`http://localhost/api/v1/${pfad}`, { headers: { authorization: `Bearer ${key}` } });
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

describe.skipIf(!hatTestDatenbank)("MCP und REST – Paket „mieterhoehung“ (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-mieterhoehung-mcp-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("prüfen ohne zu speichern, Verlauf lesen; Lese-Key genügt, Schreiben gibt es nicht", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, {
      name: "Lindenhof",
      strasse: "Weg 1",
      plz: "12345",
      ort: "Berlin",
      vergleichsmieteVon: "11",
      vergleichsmieteBis: "11",
      vergleichsmieteQuelle: "Mietspiegel Musterstadt 2026",
      vergleichsmieteBegruendung: "MIETSPIEGEL",
      kappungsgrenze15: "ja",
      kappungsgrenzeQuelle: "Musterverordnung",
      kappungsgrenzeBis: "2030-12-31",
    });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1", wohnflaecheQm: "80" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn: "2019-01-01", kaltmiete: "800", mieter: [{ name: "Erika Muster" }] });
    const v = await erstelleVerlangen(ed, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL" });

    const { key } = await neuerKey(n.viewer, "READ");
    const client = new Client({ name: "test", version: "1.0.0" });
    const anRoute = (input: string | URL | Request, init?: RequestInit) => {
      const req = new Request(input, init);
      return req.method === "POST" ? route.POST(req) : req.method === "DELETE" ? route.DELETE(req) : route.GET(req);
    };
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: async (i, o) => anRoute(i, o), requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const ruf = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Inhalt;

    const p = await ruf("pruefe_mieterhoehung", { mietverhaeltnisId: mv.id, zugang: "2027-01-18", neueKaltmieteCent: 90_001 });
    expect(p.isError).toBeFalsy();
    expect(p.structuredContent?.daten).toMatchObject({
      verfahren: "VERGLEICHSMIETE",
      zugang: "2027-01-18",
      ergebnis: { wirksamAb: "2027-04-01", fristBis: "2027-03-31", bisherCent: 80_000, hoechstCent: 88_000, kappung: { grenzeBp: 1500, hoechstCent: 92_000 } },
      einwaende: [{ feld: "neueMiete" }],
    });
    expect((await ruf("liste_mieterhoehungen", { mietverhaeltnis: mv.id })).structuredContent?.daten?.eintraege).toEqual([expect.objectContaining({ id: v.id, zustand: "erzeugt", neueKaltmieteCent: 88_000 })]);
    expect((await ruf("get_mieterhoehung", { id: v.id })).structuredContent?.daten).toMatchObject({ art: "VERGLEICHSMIETE", dokumentId: v.dokumentId, ergebnis: null });
    expect((await ruf("get_mietverhaeltnis", { id: mv.id })).structuredContent?.daten).toMatchObject({ mietanpassung: { art: "VERGLEICHSMIETE", index: null } });
    expect((await ruf("get_wohnobjekt", { id: objekt.id })).structuredContent?.daten).toMatchObject({ kappungsgrenzeQuelle: "Musterverordnung", kappungsgrenzeBis: "2030-12-31", vergleichsmieteBegruendung: "MIETSPIEGEL" });

    await setzeMietanpassung(ed, mv.id, 0, { art: "INDEXMIETE", indexMonat: "2025-11", indexWert: "100", indexBasisjahr: "2020" });
    expect((await ruf("pruefe_mieterhoehung", { mietverhaeltnisId: mv.id })).isError).toBe(true);
    expect((await ruf("pruefe_mieterhoehung", { mietverhaeltnisId: mv.id, indexMonat: "2026-11", indexWert: "102,5" })).structuredContent?.daten).toMatchObject({ verfahren: "INDEX", ergebnis: { neuCent: 82_000 } });
    // Begrenzung über 3 % (Paket „luecken“): Die Antwort nennt fehlende Monate; mit ihnen rechnet sie wie das Formular.
    await setzeDaempfung(n.admin.sitzung, { daempfungAb: "2026-12-01" });
    const lang = { mietverhaeltnisId: mv.id, zugang: "2027-01-18", indexMonat: "2027-05", indexWert: "110" };
    expect((await ruf("pruefe_mieterhoehung", lang)).structuredContent?.daten).toMatchObject({ fehlendeIndexstaende: ["2026-11"], ergebnis: { neuCent: null, ungedaempftCent: 88_000, daempfung: "zwischenwerte-fehlen" } });
    expect((await ruf("pruefe_mieterhoehung", { ...lang, indexZwischenwerte: [{ monat: "2026-11", wert: "108,0" }] })).structuredContent?.daten).toMatchObject({ fehlendeIndexstaende: [], ergebnis: { neuCent: 85_814, daempfung: "angewendet" } });
    expect((await ruf("pruefe_mieterhoehung", { ...lang, indexZwischenwerte: [{ monat: "2026-11", wert: "viel" }] })).isError).toBe(true);
    await client.close();
    // Auch ein Schreib-Key bekommt keinen Weg zum Erzeugen oder zum Status.
    const { key: schreibKey } = await neuerKey(n.editor, "WRITE");
    const r = await einzel.PATCH(new Request(`http://localhost/api/v1/mieterhoehungen/${v.id}`, { method: "PATCH", headers: { authorization: `Bearer ${schreibKey}`, "content-type": "application/json" }, body: JSON.stringify({ base_version: 1, ergebnis: "ZUGESTIMMT" }) }), ctx({ art: "mieterhoehungen", id: v.id }));
    expect(r.status).toBeGreaterThanOrEqual(400);

    const rest = (abfrage: string) => unter.GET(anfrage(`mietverhaeltnisse/${mv.id}/mieterhoehung-pruefen?${abfrage}`, key), ctx({ art: "mietverhaeltnisse", id: mv.id, unterpfad: "mieterhoehung-pruefen" }));
    const gut = await rest("indexMonat=2026-11&indexWert=102,5&zugang=2027-01-18");
    expect(gut.status).toBe(200);
    expect(((await gut.json()) as { daten: unknown }).daten).toMatchObject({ ergebnis: { neuCent: 82_000, wirksamAb: "2027-03-01" } });
    const mit = await rest("indexMonat=2027-05&indexWert=110&zugang=2027-01-18&indexZwischenwerte=2026-11:108,0");
    expect(((await mit.json()) as { daten: unknown }).daten).toMatchObject({ fehlendeIndexstaende: [], ergebnis: { neuCent: 85_814 } });
    for (const falsch of ["2026-11", "2026-11:", "2026-11:108,0;", "Mai:108,0"]) expect((await rest(`indexMonat=2027-05&indexWert=110&indexZwischenwerte=${falsch}`)).status, falsch).toBe(400);
    expect((await rest("unbekannt=1")).status).toBe(400);
    expect(await db.mieterhoehung.count()).toBe(1);
    expect(await db.mieterhoehung.findUniqueOrThrow({ where: { id: v.id } })).toMatchObject({ version: 1, ergebnis: null });
  });
});
