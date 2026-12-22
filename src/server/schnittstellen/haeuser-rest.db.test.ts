// REST /api/v1 für das Paket „Häuser“: Art und Grundstücksfläche der Einheit, WEG am Wohnobjekt, Selbstnutzung,
// Nutzung in Liste und Übersicht, § 35a an Abrechnungsposten.

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import * as uebersicht from "@/app/api/v1/uebersicht/route";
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
type Antwort = { daten: Record<string, unknown> & Record<string, unknown>[] & { eintraege: Record<string, unknown>[] }; felder?: Record<string, string>; fehler?: string };
const json = async (r: Response) => (await r.json()) as Antwort;
const lege = (art: string, key: string, body: unknown) =>
  liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const holeListe = (art: string, key: string, abfrage = "") => liste.GET(anfrage(`${art}${abfrage}`, key), ctx({ art }));
const hole = (art: string, id: string, key: string) => einzel.GET(anfrage(`${art}/${id}`, key), ctx({ art, id }));
const aendere = (art: string, id: string, key: string, body: unknown) =>
  einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));

describe.skipIf(!hatTestDatenbank)("REST /api/v1 – Paket „Häuser“ (Datenbank)", () => {
  const n = mitNutzern();

  it("Haus ohne WEG, Selbstnutzung anlegen und ändern, Nutzung in Liste und Übersicht, § 35a an Posten", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const objekt = (await json(await lege("wohnobjekte", key, { name: "Haus am Waldrand", strasse: "Försterweg 2", plz: "21465", ort: "Reinbek", weg: false }))).daten;
    expect(objekt.weg).toBe(false);
    let r = await lege("wohnungen", key, { wohnobjektId: objekt.id, art: "HAUS", bezeichnung: "Haus", grundstuecksflaecheQm: 720.5 });
    expect(r.status).toBe(201);
    const haus = (await json(r)).daten;
    expect(haus).toMatchObject({ art: "HAUS", grundstuecksflaecheQm: 720.5 });
    expect((await json(await lege("wohnungen", key, { wohnobjektId: objekt.id, art: "GEWERBE", bezeichnung: "X" }))).felder).toHaveProperty("art");

    r = await lege("selbstnutzungen", key, { wohnungId: haus.id, beginn: "2024-01-01" });
    expect(r.status).toBe(201);
    const s = (await json(r)).daten;
    expect(s).toMatchObject({ wohnungId: haus.id, beginn: "2024-01-01", ende: null, version: 1 });
    r = await lege("mietverhaeltnisse", key, { wohnungId: haus.id, beginn: "2025-01-01", kaltmieteCent: 100000, mieter: [{ name: "A" }] });
    expect(r.status).toBe(422);

    r = await aendere("selbstnutzungen", s.id as string, key, { base_version: 1, ende: "2024-12-31" });
    expect((await json(r)).daten).toMatchObject({ beginn: "2024-01-01", ende: "2024-12-31", version: 2 });
    expect((await json(await holeListe("selbstnutzungen", key, `?wohnung=${haus.id}`))).daten.eintraege).toHaveLength(1);

    const detail = (await json(await hole("wohnungen", haus.id as string, key))).daten;
    expect(detail).toMatchObject({ nutzung: "leer", selbstnutzungen: [{ id: s.id }] });
    await lege("selbstnutzungen", key, { wohnungId: haus.id, beginn: "2025-01-01" });
    expect((await json(await holeListe("wohnungen", key))).daten.eintraege[0]).toMatchObject({ nutzung: "selbst" });
    const ue = (await json(await uebersicht.GET(anfrage("uebersicht", key), ctx({})))).daten;
    expect(ue).toMatchObject({ wohnungen: 1, vermietet: 0, selbstGenutzt: 1, leer: 0 });

    // Ohne WEG keine Hausgeld-Abrechnung; mit WEG und § 35a
    expect((await lege("abrechnungen", key, { wohnungId: haus.id, art: "HAUSGELD", jahr: 2025 })).status).toBe(400);
    await aendere("wohnobjekte", objekt.id as string, key, { base_version: 1, weg: true });
    r = await lege("abrechnungen", key, {
      wohnungId: haus.id,
      art: "HAUSGELD",
      jahr: 2025,
      posten: [{ bezeichnung: "Gartenpflege", betragCent: 30000, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteilCent: 24000 }],
    });
    expect(r.status).toBe(201);
    const a = (await json(await hole("abrechnungen", (await json(r)).daten.id as string, key))).daten;
    expect(a.posten).toEqual([expect.objectContaining({ steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteilCent: 24000 })]);
    const fehler = await json(
      await lege("abrechnungen", key, {
        wohnungId: haus.id,
        art: "HAUSGELD",
        jahr: 2024,
        posten: [{ bezeichnung: "Dach", betragCent: 100, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteilCent: 200 }],
      }),
    );
    expect(fehler.felder).toHaveProperty("posten.0.lohnanteilCent");
  });
});
