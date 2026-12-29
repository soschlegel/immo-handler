// Datenbank-Tests des Pakets „schluessel“: Schlüssel an der Einheit pflegen (Rechte, Grenzen), Vorschlag für Vertragsbedingungen, Mietvertrag und
// Übergabeprotokoll samt Rangfolge, Übernahme aus Protokoll bzw. Vertrag, Feld über REST und MCP. Alle Angaben erfunden.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as mcp from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { EingabeFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { holeMietvertragsentwurf, legeMietvertragsentwurfAn } from "./mietvertraege";
import { beginneNeuvermietung } from "./neuvermietungen";
import { holeSchluesselVorschlag } from "./schluessel-vorschlag";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { holeUebergabeprotokoll, legeUebergabeprotokollAn } from "./uebergabeprotokolle";
import { holeVertragsbedingungen, speichereVertragsbedingungen } from "./vertragsbedingungen";
import { legeWohnobjektAn } from "./wohnobjekte";
import { aendereWohnung, holeWohnung, legeWohnungAn } from "./wohnungen";

const SCHLUESSEL = [{ art: "Haustürschlüssel", anzahl: 2 }, { art: "Kellerschlüssel", anzahl: 1 }];
const ALS_TEXT = SCHLUESSEL.map((s) => ({ ...s, anzahl: String(s.anzahl) }));

type Inhalt = { structuredContent?: Record<string, unknown>; isError?: boolean };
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

describe.skipIf(!hatTestDatenbank)("Schlüssel der Einheit (Datenbank)", () => {
  const n = mitNutzern();
  const objekt = (ed: Akteur) => legeWohnobjektAn(ed, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  async function bestand(schluessel?: unknown) {
    const ed = n.editor.sitzung;
    const o = await objekt(ed);
    const w = await legeWohnungAn(ed, o.id, { bezeichnung: "WE 1", zimmer: "2", ...(schluessel === undefined ? {} : { schluessel }) });
    return { ed, o, w };
  }
  const mietverhaeltnis = (ed: Akteur, wohnungId: string) => legeMietverhaeltnisAn(ed, wohnungId, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
  async function erzeugterVertrag(ed: Akteur, mvId: string, schluessel: { art: string; anzahl: string }[]) {
    const e = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mvId)).id);
    e.angaben.mietsache.schluessel = schluessel;
    await db.mietvertragsentwurf.update({ where: { id: e.id }, data: { angaben: e.angaben, status: "ERZEUGT", erzeugtAm: new Date("2024-01-02") } });
  }

  it("anlegen, ändern, leeren; andere Änderungen lassen die Liste stehen; Grenzen und Rechte", async () => {
    const { ed, w } = await bestand(ALS_TEXT);
    const stand = async () => (await holeWohnung(n.viewer.sitzung, w.id)).schluessel;
    expect(await stand()).toEqual(SCHLUESSEL);
    await aendereWohnung(ed, w.id, 1, { lage: "EG" });
    expect(await stand()).toEqual(SCHLUESSEL);
    const fehler = await aendereWohnung(ed, w.id, 2, { schluessel: [{ art: "Tor", anzahl: "0" }, { art: "", anzahl: "1" }] }).catch((e: unknown) => e);
    expect(fehler).toBeInstanceOf(EingabeFehler);
    expect(Object.keys((fehler as EingabeFehler).feldFehler)).toEqual(["schluessel.0.anzahl", "schluessel.1.art"]);
    const viele = Array.from({ length: 21 }, (_, i) => ({ art: `Tür ${i}`, anzahl: 1 }));
    await expect(aendereWohnung(ed, w.id, 2, { schluessel: viele })).rejects.toMatchObject({ feldFehler: { schluessel: "Höchstens 20 Schlüsselarten." } });
    await expect(aendereWohnung(n.viewer.sitzung, w.id, 2, { schluessel: [] })).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await stand()).toEqual(SCHLUESSEL);
    // So schickt das Formular eine leere Liste.
    await aendereWohnung(ed, w.id, 2, { schluessel: [{ art: "" }] });
    expect(await stand()).toEqual([]);
  });

  it("Vertragsbedingungen: Einheit vor letztem Vertrag, Gespeichertes bleibt; Mietvertrag ohne Bedingungen ebenso", async () => {
    const { ed, w } = await bestand();
    const mv = await mietverhaeltnis(ed, w.id);
    await erzeugterVertrag(ed, mv.id, [{ art: "Haustür", anzahl: "3" }]);
    const { id: nv } = await beginneNeuvermietung(ed, w.id, { kaltmiete: "600" });
    // nichts gepflegt: wie bisher aus dem letzten Vertrag
    let b = await holeVertragsbedingungen(ed, nv);
    expect(b).toMatchObject({ gespeichert: false, schluesselDerEinheit: [], angaben: { mietsache: { schluessel: [{ art: "Haustür", anzahl: "3" }] } } });
    await aendereWohnung(ed, w.id, 1, { schluessel: SCHLUESSEL });
    b = await holeVertragsbedingungen(ed, nv);
    expect(b.angaben.mietsache.schluessel).toEqual(ALS_TEXT);
    expect((await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mv.id)).id)).angaben.mietsache.schluessel).toEqual(ALS_TEXT);
    // Gespeicherte Bedingungen ohne Schlüssel bleiben leer; das Formular bietet den Stand der Einheit an.
    b.angaben.mietsache.schluessel = [];
    await speichereVertragsbedingungen(ed, nv, b.version, b.angaben);
    b = await holeVertragsbedingungen(ed, nv);
    expect(b).toMatchObject({ gespeichert: true, schluesselDerEinheit: ALS_TEXT });
    expect(b.angaben.mietsache.schluessel).toEqual([]);
  });

  it("angelegter Vertragsentwurf: bekommt später gepflegte Schlüssel angeboten, aber nie von selbst", async () => {
    const { ed, w } = await bestand();
    const mv = await mietverhaeltnis(ed, w.id);
    const { id } = await legeMietvertragsentwurfAn(ed, mv.id);
    const vorher = await holeMietvertragsentwurf(ed, id);
    expect(vorher.schluesselDerEinheit).toEqual([]);
    await aendereWohnung(ed, w.id, 1, { schluessel: SCHLUESSEL });
    const nachher = await holeMietvertragsentwurf(ed, id);
    expect(nachher.schluesselDerEinheit).toEqual(ALS_TEXT);
    expect(nachher.angaben).toEqual(vorher.angaben);
  });

  it("Übergabeprotokoll: Vorschlag der Einheit; per Key ohne Anzahl; angegebene Schlüssel gehen vor", async () => {
    const { ed, w } = await bestand(SCHLUESSEL);
    const mv = await mietverhaeltnis(ed, w.id);
    const schluessel = async (a: Akteur, eingabe: object) => (await holeUebergabeprotokoll(ed, (await legeUebergabeprotokollAn(a, mv.id, eingabe)).id)).schluessel;
    expect(await schluessel(ed, { art: "EINZUG" })).toEqual(SCHLUESSEL.map((s) => ({ ...s, notiz: null })));
    const key: Akteur = { art: "key", nutzer: ed.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    expect(await schluessel(key, { art: "AUSZUG" })).toEqual(SCHLUESSEL.map((s) => ({ art: s.art, anzahl: 0, notiz: null })));
    expect(await schluessel(ed, { art: "AUSZUG", schluessel: [{ art: "Haustür", anzahl: 1 }] })).toEqual([{ art: "Haustür", anzahl: 1, notiz: null }]);
  });

  it("Vorschlag an der leeren Einheit: abgeschlossenes Protokoll vor erzeugtem Vertrag, Entwürfe zählen nicht", async () => {
    const { ed, w } = await bestand();
    expect(await holeSchluesselVorschlag(ed, w.id)).toBeNull();
    const mv = await mietverhaeltnis(ed, w.id);
    const p = await legeUebergabeprotokollAn(ed, mv.id, { art: "EINZUG", datum: "2024-01-01", schluessel: [{ art: "Keller", anzahl: 1 }] });
    expect(await holeSchluesselVorschlag(ed, w.id)).toBeNull();
    await erzeugterVertrag(ed, mv.id, [{ art: "Haustür", anzahl: "3" }, { art: "Briefkasten", anzahl: "" }]);
    expect(await holeSchluesselVorschlag(ed, w.id)).toMatchObject({ quelle: "vertrag", schluessel: [{ art: "Haustür", anzahl: 3 }] });
    await db.uebergabeprotokoll.update({ where: { id: p.id }, data: { status: "ABGESCHLOSSEN", abgeschlossenAm: new Date("2024-01-01"), papierUnterschriftAm: new Date("2024-01-01"), papierUnterschriftHinweis: "Original im Ordner" } });
    expect(await holeSchluesselVorschlag(ed, w.id)).toMatchObject({ quelle: "protokoll", vom: new Date("2024-01-01"), schluessel: [{ art: "Keller", anzahl: 1 }] });
    await expect(holeSchluesselVorschlag(n.viewer.sitzung, w.id)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("MCP und REST: lesen, anlegen, ändern, leeren; fehlt = bleibt; Fehler nennen die Zeile", async () => {
    const { o } = await bestand();
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const rufe = async (name: string, args: Record<string, unknown>) => {
      const r = (await client.callTool({ name, arguments: args })) as Inhalt;
      return { fehler: r.isError === true, text: JSON.stringify(r), daten: r.structuredContent?.daten as Record<string, unknown> };
    };
    let id: string;
    try {
      const neu = await rufe("create_wohnung", { wohnobjektId: o.id, bezeichnung: "WE 2", schluessel: SCHLUESSEL });
      expect(neu.daten).toMatchObject({ version: 1 });
      id = neu.daten.id as string;
      const zahlen = (d: Record<string, unknown>) => (d.schluessel as { anzahl: number }[]).map((s) => s.anzahl);
      expect(zahlen((await rufe("get_wohnung", { id })).daten)).toEqual([2, 1]);
      expect(zahlen((await rufe("update_wohnung", { id, base_version: 1, lage: "EG" })).daten)).toEqual([2, 1]);
      const falsch = await rufe("update_wohnung", { id, base_version: 2, schluessel: [{ art: "Tor", anzahl: 100 }] });
      expect(falsch.fehler).toBe(true);
      expect(falsch.text).toContain("schluessel.0.anzahl");
      expect(zahlen((await rufe("update_wohnung", { id, base_version: 2, schluessel: [{ art: "Tor", anzahl: 4 }] })).daten)).toEqual([4]);
    } finally {
      await client.close();
    }
    const kopf = { authorization: `Bearer ${key}`, "content-type": "application/json" };
    const patch = (body: unknown) =>
      einzel.PATCH(new Request(`http://localhost/api/v1/wohnungen/${id}`, { method: "PATCH", headers: kopf, body: JSON.stringify(body) }), { params: Promise.resolve({ art: "wohnungen", id }) });
    expect((await (await patch({ base_version: 3, schluessel: SCHLUESSEL })).json()).daten.schluessel).toEqual(SCHLUESSEL);
    const falsch = await patch({ base_version: 4, schluessel: [{ art: "Tor", anzahl: "2" }] });
    expect(falsch.status).toBe(400);
    expect((await patch({ base_version: 4, schluessel: null })).status).toBe(200);
    const alle = await liste.GET(new Request("http://localhost/api/v1/wohnungen", { headers: kopf }), { params: Promise.resolve({ art: "wohnungen" }) });
    expect(((await alle.json()).daten.eintraege as { id: string; schluessel: unknown }[]).find((x) => x.id === id)?.schluessel).toEqual([]);
  });
});
