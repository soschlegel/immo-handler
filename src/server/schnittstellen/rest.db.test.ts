// Route-Handler /api/v1 gegen DATABASE_URL_TEST: Ablauf und Fehlerfälle 401/403/404/405/409/429.

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import * as uebersicht from "@/app/api/v1/uebersicht/route";
import { db } from "@/server/db";
import { widerrufeApiKey } from "@/server/dienste/api-keys";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { ANFRAGEN_JE_MINUTE } from "./begrenzung";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";

function anfrage(pfad: string, key: string | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (key) headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}

const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

async function holeListe(art: string, key: string | null, abfrage = "") {
  return liste.GET(anfrage(`${art}${abfrage}`, key), ctx({ art }));
}
async function lege(art: string, key: string, body: unknown) {
  return liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
}
async function hole(art: string, id: string, key: string | null) {
  return einzel.GET(anfrage(`${art}/${id}`, key), ctx({ art, id }));
}
async function aendere(art: string, id: string, key: string, body: unknown) {
  return einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));
}
const json = async (r: Response) => (await r.json()) as { daten: Record<string, unknown> & Record<string, unknown>[] & { eintraege: Record<string, unknown>[] }; fehler?: string; felder?: Record<string, string> };

describe.skipIf(!hatTestDatenbank)("REST /api/v1 (Datenbank)", () => {
  const n = mitNutzern();

  it("Stammdaten anlegen, lesen, filtern und ändern mit Schreib-Key", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");

    let r = await lege("hausverwaltungen", key, { name: "HV Nord", email: "info@hv.de" });
    expect(r.status).toBe(201);
    const hv = (await json(r)).daten;
    expect(r.headers.get("location")).toBe(`/api/v1/hausverwaltungen/${hv.id}`);

    r = await lege("wohnobjekte", key, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin", baujahr: 1998, hausverwaltungId: hv.id });
    const objekt = (await json(r)).daten;
    expect(objekt).toMatchObject({ baujahr: 1998, hausverwaltungId: hv.id, version: 1 });

    r = await lege("wohnungen", key, { wohnobjektId: objekt.id, bezeichnung: "WE 1", wohnflaecheQm: 65.5, kaufpreisCent: 18900050, kaufdatum: "2019-05-01" });
    expect(r.status).toBe(201);
    const wohnung = (await json(r)).daten;
    expect(wohnung).toMatchObject({ wohnflaecheQm: 65.5, kaufpreisCent: 18900050, kaufdatum: "2019-05-01" });

    r = await lege("mietverhaeltnisse", key, {
      wohnungId: wohnung.id,
      beginn: "2020-01-01",
      kaltmieteCent: 85000,
      nebenkostenVorauszahlungCent: 20000,
      mieter: [{ name: "Erika Muster", email: "erika@example.com" }],
    });
    expect(r.status).toBe(201);
    const mv = (await json(r)).daten;
    expect(mv).toMatchObject({ beginn: "2020-01-01", ende: null, kaltmieteCent: 85000, aktuell: true });

    // Lesen und Filter
    expect((await json(await holeListe("wohnungen", key, `?wohnobjekt=${objekt.id}`))).daten.eintraege).toHaveLength(1);
    expect((await json(await holeListe("wohnungen", key, "?wohnobjekt=unbekannt"))).daten).toMatchObject({ eintraege: [], gesamt: 0, weiter: null });
    expect((await json(await holeListe("mietverhaeltnisse", key, `?wohnung=${wohnung.id}&aktuell=true`))).daten.eintraege).toHaveLength(1);
    expect((await json(await holeListe("mietverhaeltnisse", key, "?aktuell=false"))).daten.eintraege).toHaveLength(0);
    const objektDetail = (await json(await hole("wohnobjekte", objekt.id as string, key))).daten;
    expect((objektDetail.wohnungen as { aktuellesMietverhaeltnis: { kaltmieteCent: number } }[])[0].aktuellesMietverhaeltnis.kaltmieteCent).toBe(85000);
    const ue = (await json(await uebersicht.GET(anfrage("uebersicht", key), ctx({})))).daten;
    expect(ue).toEqual({ wohnobjekte: 1, wohnungen: 1, vermietet: 1, selbstGenutzt: 0, leer: 0, kaltmieteCentJeMonat: 85000 });

    // Teiländerung: übrige Felder bleiben, Mieter bleiben
    r = await aendere("hausverwaltungen", hv.id as string, key, { base_version: 1, telefon: "030 1" });
    expect((await json(r)).daten).toMatchObject({ name: "HV Nord", email: "info@hv.de", telefon: "030 1", version: 2 });
    const mieterVorher = (await json(await hole("mietverhaeltnisse", mv.id as string, key))).daten.mieter as { id: string }[];
    r = await aendere("mietverhaeltnisse", mv.id as string, key, { base_version: 1, ende: "2030-12-31", kaltmieteCent: 90000 });
    expect(r.status).toBe(200);
    const mv2 = (await json(r)).daten;
    expect(mv2).toMatchObject({ ende: "2030-12-31", kaltmieteCent: 90000, nebenkostenVorauszahlungCent: 20000, version: 2 });
    const mieterNachher = (await json(await hole("mietverhaeltnisse", mv.id as string, key))).daten.mieter as { id: string }[];
    expect(mieterNachher).toHaveLength(1);
    // Mieter behalten ihre Id (Mieter-Zugang hängt daran); mit Id lassen sie sich gezielt ändern.
    expect(mieterNachher[0].id).toBe(mieterVorher[0].id);
    r = await aendere("mietverhaeltnisse", mv.id as string, key, {
      base_version: 2,
      mieter: [{ id: mieterNachher[0].id, name: "Erika Muster-Neu", email: "erika@example.com" }, { name: "Max Muster" }],
    });
    expect(r.status).toBe(200);
    const mieter3 = (await json(await hole("mietverhaeltnisse", mv.id as string, key))).daten.mieter as { id: string; name: string }[];
    expect(mieter3.map((m) => m.name)).toEqual(["Erika Muster-Neu", "Max Muster"]);
    expect(mieter3[0].id).toBe(mieterNachher[0].id);
    r = await aendere("wohnungen", wohnung.id as string, key, { base_version: 1, notar: "Dr. X" });
    expect((await json(r)).daten).toMatchObject({ notar: "Dr. X", kaufpreisCent: 18900050, version: 2 });

    // AuditLog: Kanal KEY mit Präfix, nie der Key
    const audit = await db.auditLog.findMany({ where: { kanal: "KEY" } });
    expect(audit).toHaveLength(8);
    expect(new Set(audit.map((a) => a.keyPraefix))).toEqual(new Set([key.slice(0, 13)]));
    expect(JSON.stringify(audit)).not.toContain(key);
  });

  it("409 bei veralteter base_version, 400 ohne base_version oder mit falschen Feldern", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const hv = (await json(await lege("hausverwaltungen", key, { name: "A" }))).daten;
    expect((await aendere("hausverwaltungen", hv.id as string, key, { base_version: 1, name: "B" })).status).toBe(200);
    const konflikt = await aendere("hausverwaltungen", hv.id as string, key, { base_version: 1, name: "C" });
    expect(konflikt.status).toBe(409);
    expect((await json(konflikt)).fehler).toMatch(/inzwischen geändert/);

    const ohne = await aendere("hausverwaltungen", hv.id as string, key, { name: "C" });
    expect(ohne.status).toBe(400);
    expect((await json(ohne)).felder).toEqual({ base_version: expect.any(String) });
    const falsch = await lege("wohnobjekte", key, { name: "X", plz: 12345, unbekannt: 1 });
    expect(falsch.status).toBe(400);
    expect((await json(falsch)).felder).toEqual({ unbekannt: "Unbekanntes Feld." });
    const pflicht = await lege("mietverhaeltnisse", key, { wohnungId: "x", beginn: "2020-01-01", mieter: [] });
    expect((await json(pflicht)).felder).toMatchObject({ kaltmieteCent: expect.any(String), mieter: expect.any(String) });
    const kaputt = await liste.POST(anfrage("hausverwaltungen", key, { method: "POST", body: "{kein json" }), ctx({ art: "hausverwaltungen" }));
    expect(kaputt.status).toBe(400);
    expect((await holeListe("wohnungen", key, "?filter=x")).status).toBe(400);
  });

  it("401 ohne Key, mit unbekanntem, widerrufenem oder abgelaufenem Key und mit Sitzungs-Cookie statt Key", async () => {
    const k = await neuerKey(n.admin, "WRITE");
    const sitzung = await db.session.create({
      data: { sessionToken: "token-admin", userId: n.admin.id, expires: new Date(Date.now() + 86_400_000) },
    });

    const ohne = await holeListe("hausverwaltungen", null);
    expect(ohne.status).toBe(401);
    expect(ohne.headers.get("www-authenticate")).toMatch(/^Bearer/);
    const meldung = (await json(ohne)).fehler;

    const mitCookie = await liste.GET(
      new Request(`${BASIS}/hausverwaltungen`, { headers: { cookie: `authjs.session-token=${sitzung.sessionToken}` } }),
      ctx({ art: "hausverwaltungen" }),
    );
    expect(mitCookie.status).toBe(401);
    const falsch = await holeListe("hausverwaltungen", `immo_${"x".repeat(43)}`);
    expect(falsch.status).toBe(401);
    expect((await json(falsch)).fehler).toBe(meldung);

    await db.apiKey.update({ where: { id: k.id }, data: { laeuftAbAm: new Date(Date.now() - 1) } });
    const abgelaufen = await holeListe("hausverwaltungen", k.key);
    expect(abgelaufen.status).toBe(401);
    expect((await json(abgelaufen)).fehler).toBe(meldung);

    const k2 = await neuerKey(n.admin, "WRITE");
    expect((await holeListe("hausverwaltungen", k2.key)).status).toBe(200);
    await widerrufeApiKey(n.admin.sitzung, k2.id);
    const widerrufen = await holeListe("hausverwaltungen", k2.key);
    expect(widerrufen.status).toBe(401);
    expect((await json(widerrufen)).fehler).toBe(meldung);
    // Auch Cookie zusätzlich zum widerrufenen Key macht keine Sitzung daraus.
    const beides = await liste.GET(
      new Request(`${BASIS}/hausverwaltungen`, {
        headers: { authorization: `Bearer ${k2.key}`, cookie: `authjs.session-token=${sitzung.sessionToken}` },
      }),
      ctx({ art: "hausverwaltungen" }),
    );
    expect(beides.status).toBe(401);
  });

  it("403 Schreiben mit READ-Key (auch ADMIN) und mit WRITE-Key eines Betrachters; 404; 405", async () => {
    const adminRead = await neuerKey(n.admin, "READ");
    const viewerWrite = await neuerKey(n.viewer, "WRITE");
    expect((await lege("hausverwaltungen", adminRead.key, { name: "A" })).status).toBe(403);
    expect((await lege("hausverwaltungen", viewerWrite.key, { name: "A" })).status).toBe(403);
    expect((await holeListe("hausverwaltungen", viewerWrite.key)).status).toBe(200);

    expect((await hole("wohnungen", "gibt-es-nicht", adminRead.key)).status).toBe(404);
    // Eingang gibt es seit 0.2.22 über die API, aber nur mit Schreib-Key.
    expect((await holeListe("eingang", adminRead.key)).status).toBe(403);
    expect((await holeListe("api-keys", adminRead.key)).status).toBe(404);

    const loeschen = await einzel.DELETE();
    expect(loeschen.status).toBe(405);
    expect(loeschen.headers.get("allow")).toBe("GET, PATCH");
    expect((await liste.DELETE()).status).toBe(405);
    expect((await liste.PUT()).status).toBe(405);
    expect(await db.auditLog.count()).toBe(2); // nur die beiden Key-Anlagen
  });

  it("429 mit Retry-After nach der Grenze je Minute; andere Keys unberührt", async () => {
    const a = await neuerKey(n.viewer, "READ", "A");
    const b = await neuerKey(n.viewer, "READ", "B");
    for (let i = 0; i < ANFRAGEN_JE_MINUTE; i++) {
      const r = await uebersicht.GET(anfrage("uebersicht", a.key), ctx({}));
      expect(r.status).toBe(200);
    }
    const zuViel = await uebersicht.GET(anfrage("uebersicht", a.key), ctx({}));
    expect(zuViel.status).toBe(429);
    expect(Number(zuViel.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await uebersicht.GET(anfrage("uebersicht", b.key), ctx({}))).status).toBe(200);
  });
});
