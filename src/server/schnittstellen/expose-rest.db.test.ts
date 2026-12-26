// REST /api/v1 für das Paket „Exposé“: Angaben lesen, anlegen und ändern (Cent außen, Version), Energieausweis am
// Gebäude, Fotos über den Dokument-Upload mit Kategorie FOTO, keine PDF-Erzeugung über Keys.

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { db } from "@/server/db";
import { MELDUNG_IM_ANGEBOT } from "./expose";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";

function anfrage(pfad: string, key: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
type Antwort = { daten: Record<string, unknown> & Record<string, unknown>[]; felder?: Record<string, string> };
const json = async (r: Response) => (await r.json()) as Antwort;
const lege = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const hole = (art: string, id: string, key: string) => einzel.GET(anfrage(`${art}/${id}`, key), ctx({ art, id }));
const aendere = (art: string, id: string, key: string, body: unknown) =>
  einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));

describe.skipIf(!hatTestDatenbank)("REST /api/v1 – Paket „Exposé“ (Datenbank)", () => {
  const n = mitNutzern();

  it("Exposé anlegen, lesen, ändern; Energieausweis; READ-Key nur lesen", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: lesen } = await neuerKey(n.editor, "READ");
    const objekt = (await json(await lege("wohnobjekte", key, { name: "Lindenhof", strasse: "Lindenweg 3", plz: "12345", ort: "Musterstadt", baujahr: 1994 }))).daten;
    const w = (await json(await lege("wohnungen", key, { wohnobjektId: objekt.id, bezeichnung: "WE 3", zimmer: 2 }))).daten;

    let x = (await json(await hole("exposes", w.id as string, key))).daten;
    expect(x).toMatchObject({ id: w.id, version: 0, vorhanden: false, energieausweis: { ort: "wohnobjekt", ortId: objekt.id, id: null } });

    // Miete, Kaution und „frei ab“ stehen seit dem Paket „neuvermietung“ im Angebot: mit klarem Wegweiser abgelehnt
    let r = await lege("exposes", key, { wohnungId: w.id, ueberschrift: "Helle Wohnung", kaltmieteCent: 80000 });
    expect(r.status).toBe(400);
    expect((await json(r)).felder).toMatchObject({ kaltmieteCent: MELDUNG_IM_ANGEBOT });
    const nv = await db.neuvermietung.create({ data: { wohnungId: w.id as string, begonnenAm: new Date("2026-12-01"), kaltmieteCent: 80000, freiAb: new Date("2099-01-01") } });
    r = await lege("exposes", key, { wohnungId: w.id, ueberschrift: "Helle Wohnung", merkmale: ["BALKON"] });
    expect(r.status).toBe(201);
    x = (await json(r)).daten;
    expect(x).toMatchObject({ version: 1, angebotQuelle: "OFFEN", neuvermietungId: nv.id, kaltmieteCent: 80000, merkmale: ["BALKON"], freiAb: "2099-01-01" });
    expect((await lege("exposes", lesen, { wohnungId: w.id })).status).toBe(403);

    r = await aendere("exposes", w.id as string, key, { base_version: 1, freiAb: null });
    expect((await json(r)).felder).toHaveProperty("freiAb");
    r = await aendere("exposes", w.id as string, key, { base_version: 1, rundgangUrl: "http://x.example.com" });
    expect((await json(r)).felder).toHaveProperty("rundgangUrl");
    r = await aendere("exposes", w.id as string, key, { base_version: 1, beschreibung: "Vom Assistenten vorgeschlagen." });
    expect((await json(r)).daten).toMatchObject({ version: 2, ueberschrift: "Helle Wohnung", beschreibung: "Vom Assistenten vorgeschlagen." });
    expect((await aendere("exposes", w.id as string, key, { base_version: 1, sonstiges: "x" })).status).toBe(409);
    expect((await json(await liste.GET(anfrage("exposes", lesen), ctx({ art: "exposes" })))).daten.eintraege).toHaveLength(1);

    r = await lege("energieausweise", key, { wohnobjektId: objekt.id, art: "VERBRAUCH", kennwert: 112.5, energietraeger: "Gas", baujahr: 1994 });
    expect(r.status).toBe(201);
    const a = (await json(r)).daten;
    expect(a).toMatchObject({ kennwert: 112.5, effizienzklasse: null, version: 1 });
    r = await aendere("energieausweise", a.id as string, key, { base_version: 1, effizienzklasse: "D" });
    expect((await json(r)).daten).toMatchObject({ kennwert: 112.5, energietraeger: "Gas", effizienzklasse: "D", version: 2 });
    expect((await json(await lege("energieausweise", key, { wohnungId: w.id }))).daten).toBeUndefined();
    x = (await json(await hole("exposes", w.id as string, lesen))).daten;
    expect(x).toMatchObject({ energieausweis: { id: a.id, fehlendePflichtangaben: [] } });
  });
});
