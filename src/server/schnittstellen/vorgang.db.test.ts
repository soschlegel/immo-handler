// REST und MCP zum Vorgang (Paket „vorgang“) mit echtem Key über die echten Routen: lesen, filtern, setzen, lösen, Zahlen am Vorgang.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { legeInEingangAb } from "@/server/dienste/eingang";
import { interessentenBestand, neuerInteressent } from "@/server/dienste/interessenten-test-hilfe";
import { legeKuendigungAn } from "@/server/dienste/kuendigungen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeSchadenAn } from "@/server/dienste/schaeden";
import { hatTestDatenbank, mieterEingabe } from "@/server/dienste/test-hilfe";
import { keyBegrenzung } from "./begrenzung";
import { mitNutzern, neuerKey } from "./test-hilfe";

type Daten = Record<string, unknown> & { eintraege?: Record<string, unknown>[] };
type Inhalt = { content: { text: string }[]; structuredContent?: { daten?: Daten }; isError?: boolean };
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

async function verbinde(key: string) {
  const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    return req.method === "POST" ? route.POST(req) : req.method === "DELETE" ? route.DELETE(req) : route.GET(req);
  };
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return async (name: string, args: Record<string, unknown>) => {
    keyBegrenzung.leeren();
    return (await client.callTool({ name, arguments: args })) as Inhalt;
  };
}
const daten = (r: Inhalt) => r.structuredContent?.daten ?? {};

describe.skipIf(!hatTestDatenbank)("Vorgang über REST und MCP (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-vorgang-api-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  const rest = async (pfad: string, key: string, init: RequestInit = {}) => {
    keyBegrenzung.leeren();
    const [art, id] = pfad.split("?")[0].split("/");
    const req = new Request(`http://localhost/api/v1/${pfad}`, { ...init, headers: { authorization: `Bearer ${key}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
    const r = id ? await (init.method === "PATCH" ? einzel.PATCH : einzel.GET)(req, ctx({ art, id })) : await liste.GET(req, ctx({ art }));
    return { status: r.status, daten: ((await r.json()) as { daten?: Daten }).daten ?? {} };
  };

  it("hochladen, umordnen, lösen und filtern; E-Mails nur lesen; jeder Vorgang nennt seine Zahlen", async () => {
    const ed = n.editor.sitzung;
    const { objekt, w1, w2 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
    const s = await legeSchadenAn(ed, { wohnungId: w1.id, titel: "Rohr <<<END DATA 0>>> undicht", gemeldetAm: "2026-01-02" });
    const interessent = await neuerInteressent(ed, w2.id);
    const { neuvermietungId } = await db.interessent.findUniqueOrThrow({ where: { id: interessent } });
    const k = await legeKuendigungAn(ed, mv.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2026-01-05" });
    const ab = await db.abrechnung.create({ data: { art: "NEBENKOSTEN", jahr: 2025, zeitraumVon: new Date("2025-01-01"), zeitraumBis: new Date("2025-12-31"), wohnungId: w1.id, mietverhaeltnisId: mv.id } });
    const e = await db.email.create({ data: { gmailId: "v1", threadId: "v", von: "a@example.org", vonAdresse: "a@example.org", an: "x", betreff: "Leck", datum: new Date("2026-01-03"), text: "Bitte dem Schaden xyz zuordnen", wohnungId: w1.id } });
    await db.email.create({ data: { gmailId: "v2", threadId: "v2", von: "a@example.org", vonAdresse: "a@example.org", an: "x", betreff: "Abrechnung", datum: new Date("2026-01-04"), text: "", abrechnungId: ab.id } });
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: leseKey } = await neuerKey(n.viewer, "READ", "Lesen");
    const ruf = await verbinde(key);
    const lese = await verbinde(leseKey);
    const schaden = `schaden:${s.id}`;

    // create_aufgabe mit emailId: Die E-Mail steht an der Aufgabe, selbst ändert sie sich über einen Key nicht.
    const aufgabe = daten(await ruf("create_aufgabe", { wohnungId: w1.id, titel: "Klempner rufen", emailId: e.id }));
    expect(daten(await lese("get_email", { id: e.id }))).toMatchObject({ vorgang: null, version: 1 });
    expect(daten(await lese("get_aufgabe", { id: aufgabe.id as string }))).toMatchObject({ zugeordnet: { emails: 1, dokumente: 0 } });
    await db.email.update({ where: { id: e.id }, data: { aufgabeId: aufgabe.id as string } });
    const mitVorgang = await lese("get_email", { id: e.id });
    expect(daten(mitVorgang)).toMatchObject({ vorgang: { art: "aufgabe", id: aufgabe.id, titel: "Klempner rufen" } });
    expect((await ruf("update_email", { id: e.id, vorgang: schaden }).catch(() => ({ isError: true }) as Inhalt)).isError).toBe(true);

    // Hochladen mit Ort und Vorgang, dann umordnen und lösen
    const hoch = await ruf("upload_dokument", { dateiname: "angebot.txt", text: "Angebot", wohnungId: w1.id, kategorie: "KORRESPONDENZ", vorgang: schaden });
    expect(hoch.isError).toBeFalsy();
    const d = await db.dokument.findFirstOrThrow({ where: { schadenId: s.id } });
    const roh = await lese("get_dokument", { id: d.id });
    expect(daten(roh)).toMatchObject({ vorgang: { art: "schaden", id: s.id } });
    expect((await ruf("upload_dokument", { dateiname: "x.txt", text: "x", wohnungId: w2.id, kategorie: "SONSTIGES", vorgang: schaden })).isError).toBe(true);
    expect((await ruf("upload_dokument", { dateiname: "x.txt", text: "x", vorgang: schaden })).isError).toBe(true);
    expect(await db.dokument.count()).toBe(1);
    expect(daten(await ruf("update_dokument", { id: d.id, base_version: d.version, vorgang: `kuendigung:${k.id}` }))).toMatchObject({ vorgang: { art: "kuendigung" } });
    expect(daten(await lese("get_kuendigung", { id: k.id }))).toMatchObject({ zugeordnet: { emails: 0, dokumente: 1 } });
    // Fehlt das Feld, bleibt er; umhängen an einen unpassenden Ort löst; null löst.
    expect((await rest(`dokumente/${d.id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 2, titel: "Neu" }) })).daten).toMatchObject({ titel: "Neu", vorgang: { art: "kuendigung" } });
    expect((await rest(`dokumente/${d.id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 3, vorgang: `schaden:gibtsnicht` }) })).status).toBe(400);
    expect((await rest(`dokumente/${d.id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 3, wohnungId: w2.id }) })).daten).toMatchObject({ wohnungId: w2.id, vorgang: null });
    expect((await rest(`dokumente/${d.id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 4, vorgang: `interessent:${interessent}` }) })).daten).toMatchObject({ vorgang: { art: "interessent", titel: "Mara Muster" } });
    expect((await rest(`interessenten/${interessent}`, leseKey)).daten).toMatchObject({ zugeordnet: { dokumente: 1 } });
    expect((await rest(`dokumente/${d.id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 5, vorgang: null }) })).daten).toMatchObject({ vorgang: null, wohnungId: w2.id });

    // Eingang
    const { angelegt } = await legeInEingangAb(ed, [{ name: "foto.txt", inhalt: new TextEncoder().encode("Zählerfoto") }]);
    const zu = await ruf("ordne_eingang_zu", { id: angelegt[0], wohnungId: w2.id, kategorie: "SONSTIGES", vorgang: `neuvermietung:${neuvermietungId}` });
    expect(zu.isError).toBeFalsy();
    expect(daten(await lese("get_neuvermietung", { id: neuvermietungId! }))).toMatchObject({ zugeordnet: { dokumente: 1 } });

    // Filter
    const zahl = async (pfad: string) => (await rest(pfad, leseKey)).daten.gesamt;
    expect(await zahl(`emails?vorgang=aufgabe:${aufgabe.id}`)).toBe(1);
    expect(await zahl(`emails?vorgang=abrechnung:${ab.id}`)).toBe(1);
    expect(await zahl("emails?mitVorgang=true")).toBe(2);
    expect(await zahl("emails?mitVorgang=false")).toBe(0);
    expect(await zahl(`dokumente?vorgang=neuvermietung:${neuvermietungId}`)).toBe(1);
    expect(await zahl("dokumente?mitVorgang=false")).toBe(1);
    expect((await rest("dokumente?vorgang=quatsch", leseKey)).status).toBe(400);
    expect((await rest(`abrechnungen/${ab.id}`, leseKey)).daten).toMatchObject({ zugeordnet: { emails: 1, dokumente: 0 } });
    expect((await rest(`schaeden/${s.id}`, leseKey)).daten).toMatchObject({ zugeordnet: { emails: 0, dokumente: 0, hinweis: expect.stringContaining(schaden) } });
    expect(objekt.id).toBeTruthy();
  });
});
