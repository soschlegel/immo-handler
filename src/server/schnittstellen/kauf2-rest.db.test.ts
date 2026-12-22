// REST /api/v1 für das Paket „kauf2“: Exposé-Vorschlag als Assistent eintragen und lesen, Vergleichsmiete an
// Wohnobjekt und Einheit schreiben und lesen, Ergebnisgruppe „Miete im Vergleich“ in get szenarien, KI-Unterpfade
// am Dokument (ohne KI 409, mit Lese-Key 403).

import { describe, expect, it } from "vitest";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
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
type Antwort = { daten: Record<string, unknown> & Record<string, unknown>[]; felder?: Record<string, string>; fehler?: string };
const json = async (r: Response) => (await r.json()) as Antwort;
const lege = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const hole = (art: string, id: string, key: string) => einzel.GET(anfrage(`${art}/${id}`, key), ctx({ art, id }));
const aendere = (art: string, id: string, key: string, body: unknown) =>
  einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));

describe.skipIf(!hatTestDatenbank)("REST /api/v1 – Paket „kauf2“ (Datenbank)", () => {
  const n = mitNutzern();

  it("Exposé-Vorschlag: anlegen (neuer Kandidat), lesen; Lese-Key abgelehnt", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: lesen } = await neuerKey(n.editor, "READ", "Lesen");
    const daten = { kaufpreisCent: 19_900_000, wohnflaecheQm: 55.25, fundstellen: { kaufpreisCent: "Kaufpreis 199.000 €" } };
    expect((await lege("exposevorschlaege", lesen, { daten })).status).toBe(403);
    expect((await lege("exposevorschlaege", key, { daten: { kaufpreis: 1 } })).status).toBe(400);
    const r = await lege("exposevorschlaege", key, { daten });
    expect(r.status).toBe(201);
    const v = (await json(r)).daten;
    expect(v).toMatchObject({ quelle: "ASSISTENT", status: "OFFEN", neuerKandidat: true, daten: { kaufpreisCent: 19_900_000 } });
    const gelesen = (await json(await hole("exposevorschlaege", v.id as string, lesen))).daten;
    expect(gelesen).toMatchObject({ id: v.id, wohnobjektId: v.wohnobjektId, art: "EXPOSE" });
    const seite = (await json(await liste.GET(anfrage(`exposevorschlaege?wohnobjekt=${v.wohnobjektId}&offen=true`, lesen), ctx({ art: "exposevorschlaege" })))).daten as unknown as { gesamt: number };
    expect(seite.gesamt).toBe(1);
  });

  it("Vergleichsmiete an Wohnobjekt und Einheit; Szenario mit mieteVergleich", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const o = (await json(await lege("wohnobjekte", key, { name: "K", strasse: "W 1", plz: "12345", ort: "Leipzig", status: "ZU_PRUEFEN" }))).daten;
    const w = (await json(await lege("wohnungen", key, { wohnobjektId: o.id, bezeichnung: "WE 1", wohnflaecheQm: 80 }))).daten;
    const falsch = await aendere("wohnobjekte", o.id as string, key, { base_version: o.version, vergleichsmieteVonCent: 1200, vergleichsmieteBisCent: 900 });
    expect(falsch.status).toBe(400);
    const r = await aendere("wohnobjekte", o.id as string, key, {
      base_version: o.version,
      vergleichsmieteVonCent: 900,
      vergleichsmieteBisCent: 1200,
      vergleichsmieteMittelCent: 1050,
      vergleichsmieteQuelle: "Mietspiegel 2025",
      vergleichsmieteStand: "2025-01-01",
      mietpreisbremse: true,
    });
    expect(r.status).toBe(200);
    expect((await json(r)).daten).toMatchObject({ vergleichsmieteVonCent: 900, vergleichsmieteMittelCent: 1050, vergleichsmieteStand: "2025-01-01", mietpreisbremse: true, kappungsgrenze15: false });
    const we = await aendere("wohnungen", w.id as string, key, { base_version: w.version, vergleichsmieteVonCent: 1000, vergleichsmieteBisCent: 1000 });
    expect((await json(we)).daten).toMatchObject({ vergleichsmieteVonCent: 1000, vergleichsmieteBisCent: 1000, vergleichsmieteMittelCent: null });
    expect((await aendere("wohnungen", w.id as string, key, { base_version: 2, mietpreisbremse: true })).status).toBe(400);
    const sz = (await json(await lege("szenarien", key, { wohnobjektId: o.id, name: "A", eingaben: { kauf: { kaufpreisCent: 30_000_000 }, vermietung: { kaltmieteMonatCent: 100_000 }, miete: { erstbezugNach2014: false } } }))).daten;
    const voll = (await json(await hole("szenarien", sz.id as string, key))).daten as unknown as { ergebnis: { mieteVergleich: { bremse: { zulaessigCent: number } } } };
    expect(voll.ergebnis.mieteVergleich.bremse.zulaessigCent).toBe(92_400);
  });

  it("KI-Unterpfade am Dokument: Lese-Key 403, ohne KI 409", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: lesen } = await neuerKey(n.editor, "READ", "Lesen");
    const o = (await json(await lege("wohnobjekte", key, { name: "K", strasse: "W 1", plz: "12345", ort: "O", status: "ZU_PRUEFEN" }))).daten;
    const dok = await db.dokument.create({
      data: { titel: "Exposé", kategorie: "KAUFEXPOSE", wohnobjektId: o.id as string, dateiname: "e.txt", mimeTyp: "text/plain", groesse: 1, sha256: "5".repeat(64), text: "Kaufpreis" },
    });
    const post = (k: string, pfad: string, body = "{}") =>
      unterpfad.POST(anfrage(`dokumente/${dok.id}/${pfad}`, k, { method: "POST", body }), ctx({ art: "dokumente", id: dok.id, unterpfad: pfad }));
    expect((await post(lesen, "expose-auslesen")).status).toBe(403);
    const ohneKi = await post(key, "expose-auslesen");
    expect(ohneKi.status).toBe(409);
    expect((await post(key, "vergleichsmiete-vorschlagen")).status).toBe(409);
    const kaputt = await post(key, "vergleichsmiete-vorschlagen", "{kein json");
    expect(kaputt.status).toBe(400);
    expect((await json(kaputt)).fehler).toBe("Ungültiges JSON.");
  });
});
