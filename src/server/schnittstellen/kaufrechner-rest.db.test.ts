// REST /api/v1 für das Paket „kaufrechner“: Kaufkandidat als Wohnobjekt mit Status, Filter, kein Weg in den Bestand
// über Keys, Szenario anlegen/ändern und Ergebnis (nötige Miete) im Einzelabruf.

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

describe.skipIf(!hatTestDatenbank)("REST /api/v1 – Paket „kaufrechner“ (Datenbank)", () => {
  const n = mitNutzern();

  it("Kandidat anlegen, filtern, Status ändern; BESTAND nur in der Web-Oberfläche; Szenario mit Ergebnis", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const objekt = (
      await json(
        await lege("wohnobjekte", key, { name: "Kandidat REST", strasse: "Weg 1", plz: "12345", ort: "Berlin", status: "ZU_PRUEFEN", bundesland: "BE", angebotspreisCent: 30_000_000, anzeigeUrl: "https://www.example.com/x" }),
      )
    ).daten;
    expect(objekt).toMatchObject({ status: "ZU_PRUEFEN", bundesland: "BE", angebotspreisCent: 30_000_000 });
    expect((await json(await holeListe("wohnobjekte", key))).daten.eintraege.map((w) => w.id)).not.toContain(objekt.id);
    expect((await json(await holeListe("wohnobjekte", key, "?status=kandidaten"))).daten.eintraege.map((w) => w.id)).toEqual([objekt.id]);
    // BESTAND ist über REST kein gültiger Wert (Feld fehlt) …
    const r = await aendere("wohnobjekte", objekt.id as string, key, { base_version: 1, status: "BESTAND" });
    expect(r.status).toBe(400);
    expect((await json(r)).felder).toHaveProperty("status");
    // … und es gibt keinen Unterpfad dafür
    expect((await aendere("wohnobjekte", objekt.id as string, key, { base_version: 1, status: "BESICHTIGT" })).status).toBe(200);

    await lege("wohnungen", key, { wohnobjektId: objekt.id, bezeichnung: "WE 1", wohnflaecheQm: 75 });
    const sz = (
      await json(
        await lege("szenarien", key, {
          wohnobjektId: objekt.id,
          name: "Angebot",
          eingaben: {
            kauf: { kaufpreisCent: 30_000_000 },
            finanzierung: { eigenkapitalCent: 6_000_000, darlehen: [{ name: "Bank", betragCent: 26_000_000, sollzinsBp: 380 }] },
            vermietung: { kaltmieteMonatCent: 100_000 },
          },
        }),
      )
    ).daten;
    expect(sz.hauptszenario).toBe(true);
    const voll = (await json(await hole("szenarien", sz.id as string, key))).daten as unknown as { ergebnis: { umkehr: { noetigeMieteNachSteuern: { status: string } } } };
    expect(voll.ergebnis.umkehr.noetigeMieteNachSteuern.status).toBe("ok");
    const falsch = await aendere("szenarien", sz.id as string, key, { base_version: 1, eingaben: { kauf: { unbekannt: 1 } } });
    expect(falsch.status).toBe(400);
    expect((await aendere("szenarien", sz.id as string, key, { base_version: 1, eingaben: { kauf: { maklerBp: 357 } } })).status).toBe(200);
  });
});
