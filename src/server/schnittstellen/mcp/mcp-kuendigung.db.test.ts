// MCP und REST für das Paket „kuendigung“ mit echtem Key über die echten Routen: pruefe_kuendigungsfrist (auch Lese-Key),
// create_/update_/get_/liste_kuendigung und GET …/kuendigungsfrist; Bestätigen, Zurücknehmen, Schreiben und
// Aufhebungsvertrag gibt es dort nicht.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { bestaetigeKuendigung } from "@/server/dienste/kuendigung-ablauf";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { keyBegrenzung } from "../begrenzung";
import { mitNutzern, neuerKey } from "../test-hilfe";

async function verbinde(key: string) {
  const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    return req.method === "POST" ? route.POST(req) : req.method === "DELETE" ? route.DELETE(req) : route.GET(req);
  };
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}

type Inhalt = { content: { type: string; text: string }[]; structuredContent?: { daten?: Record<string, unknown> & { eintraege?: Record<string, unknown>[] } }; isError?: boolean };
const anfrage = (pfad: string, key: string, init: RequestInit = {}) => {
  keyBegrenzung.leeren();
  return new Request(`http://localhost/api/v1/${pfad}`, { ...init, headers: { authorization: `Bearer ${key}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
};
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

describe.skipIf(!hatTestDatenbank)("MCP und REST – Paket „kuendigung“ (Datenbank)", () => {
  const n = mitNutzern();

  it("Frist prüfen, erfassen, ändern, lesen; das Mietende bleibt; nach dem Bestätigen nur Notiz", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn: "2018-04-01", kaltmiete: "600", mieter: [{ name: "Erika Muster" }] });
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: leseKey } = await neuerKey(n.editor, "READ", "Lesen");
    const client = await verbinde(key);
    const lese = await verbinde(leseKey);
    const ruf = async (name: string, args: Record<string, unknown>, c = client) => (await c.callTool({ name, arguments: args })) as Inhalt;

    const frist = await ruf("pruefe_kuendigungsfrist", { mietverhaeltnisId: mv.id, von: "VERMIETER", zugangAm: "2027-02-02" }, lese);
    expect(frist.structuredContent?.daten).toMatchObject({ berechnetesEnde: "2027-10-31", fristMonate: 9, vorschrift: "§ 573c Abs. 1 BGB" });
    const rest = async (suche: string, k = leseKey) => unterpfad.GET(anfrage(`mietverhaeltnisse/${mv.id}/kuendigungsfrist${suche}`, k), ctx({ art: "mietverhaeltnisse", id: mv.id, unterpfad: "kuendigungsfrist" }));
    const r = await rest("?von=MIETER&zugangAm=2027-02-02");
    expect([r.status, ((await r.json()) as { daten: { berechnetesEnde: string } }).daten.berechnetesEnde]).toEqual([200, "2027-04-30"]);
    expect((await rest("?von=MIETER")).status).toBe(400);
    expect((await rest("?von=MIETER&zugangAm=2027-02-02&foo=1")).status).toBe(400);
    expect(await db.kuendigung.count()).toBe(0);

    const eingabe = { mietverhaeltnisId: mv.id, von: "MIETER", art: "ORDENTLICH", form: "E_MAIL", zugangAm: "2026-08-03" };
    const neu = await ruf("create_kuendigung", eingabe);
    expect(neu.structuredContent?.daten).toMatchObject({ status: "ERFASST", berechnetesEnde: "2026-10-31", mietende: "2026-10-31" });
    const id = neu.structuredContent?.daten?.id as string;
    expect((await ruf("create_kuendigung", eingabe)).isError).toBe(true);
    const ohneGrund = await ruf("update_kuendigung", { id, base_version: 1, festgelegtesEnde: "2026-09-30" });
    expect([ohneGrund.isError, ohneGrund.content[0].text]).toEqual([true, expect.stringContaining("abweichungBegruendung")]);
    const mit = await ruf("update_kuendigung", { id, base_version: 1, festgelegtesEnde: "2026-09-30", abweichungBegruendung: "Einigung" });
    expect(mit.structuredContent?.daten).toMatchObject({ mietende: "2026-09-30", form: "E_MAIL", zugangAm: "2026-08-03" });
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id } })).ende).toBeNull();
    expect((await ruf("liste_kuendigungen", { mietverhaeltnis: mv.id }, lese)).structuredContent?.daten?.eintraege?.map((k) => k.id)).toEqual([id]);
    expect((await liste.GET(anfrage("kuendigungen", leseKey), ctx({ art: "kuendigungen" }))).status).toBe(400);

    await bestaetigeKuendigung(ed, id, 2, {});
    const patch = (body: object) => einzel.PATCH(anfrage(`kuendigungen/${id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 3, ...body }) }), ctx({ art: "kuendigungen", id }));
    expect((await patch({ zugangAm: "2026-07-01" })).status).toBe(422);
    expect((await patch({ status: "ZURUECKGENOMMEN" })).status).toBe(400);
    expect((await patch({ notiz: "Original im Ordner" })).status).toBe(200);
    expect((await ruf("get_kuendigung", { id }, lese)).structuredContent?.daten).toMatchObject({ status: "BESTAETIGT", notiz: "Original im Ordner", mietende: "2026-09-30" });

    // zweite Kündigung der anderen Seite: erfassen wie die erste, das Mietende bleibt
    const zweite = await ruf("create_kuendigung", { mietverhaeltnisId: mv.id, von: "VERMIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2026-08-03" });
    expect(zweite.structuredContent?.daten).toMatchObject({ status: "ERFASST", mietende: "2027-04-30", bestimmtMietende: false });
    expect((await ruf("create_kuendigung", eingabe)).isError).toBe(true);
    const beide = (await (await liste.GET(anfrage(`kuendigungen?mietverhaeltnis=${mv.id}`, leseKey), ctx({ art: "kuendigungen" }))).json()) as { daten: { eintraege: { von: string; bestimmtMietende: boolean }[] } };
    expect(beide.daten.eintraege.map((k) => [k.von, k.bestimmtMietende]).sort()).toEqual([["MIETER", true], ["VERMIETER", false]]);

    const namen = (await client.listTools()).tools.map((t) => t.name);
    expect(namen.filter((x) => /kuendigung|aufhebung|auszug/.test(x) && x !== "lese_kontoauszug_ein").sort()).toEqual(["create_kuendigung", "get_kuendigung", "liste_kuendigungen", "pruefe_kuendigungsfrist", "update_kuendigung"]);
    expect((await lese.listTools()).tools.map((t) => t.name)).not.toContain("create_kuendigung");
  });
});
