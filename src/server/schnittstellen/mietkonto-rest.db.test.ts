// REST /api/v1 für das Paket „mietkonto“: Mietstufen anlegen und ändern, Kurzfassung des Kontos am Mietverhältnis,
// Mietzahlung über den Unterpfad, Mietkonto lesen (Forderungen und Zahlungen geblättert), update_mietverhaeltnis
// ändert die heute gültige Stufe.

import { describe, expect, it } from "vitest";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { heute } from "@/lib/datum";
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
type Daten = Record<string, unknown> & { eintraege: Record<string, unknown>[] };
const json = async (r: Response) => (await r.json()) as { daten: Daten; felder?: Record<string, string> };
const lege = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const holeListe = (art: string, key: string, abfrage = "") => liste.GET(anfrage(`${art}${abfrage}`, key), ctx({ art }));
const hole = (art: string, id: string, key: string) => einzel.GET(anfrage(`${art}/${id}`, key), ctx({ art, id }));
const aendere = (art: string, id: string, key: string, body: unknown) =>
  einzel.PATCH(anfrage(`${art}/${id}`, key, { method: "PATCH", body: JSON.stringify(body) }), ctx({ art, id }));
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe.skipIf(!hatTestDatenbank)("REST /api/v1 – Paket „mietkonto“ (Datenbank)", () => {
  const n = mitNutzern();

  it("Stufen, Konto am Mietverhältnis, Mietzahlung, Mietkonto geblättert", async () => {
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: leseKey } = await neuerKey(n.viewer, "READ");
    const objekt = (await json(await lege("wohnobjekte", key, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" }))).daten;
    const wohnung = (await json(await lege("wohnungen", key, { wohnobjektId: objekt.id, bezeichnung: "WE 1" }))).daten;
    const h = heute();
    const beginn = iso(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() - 1, 1)));
    const mv = (await json(await lege("mietverhaeltnisse", key, { wohnungId: wohnung.id, beginn, kaltmieteCent: 80_000, nebenkostenVorauszahlungCent: 20_000, mieter: [{ name: "A" }] })))
      .daten;
    expect(mv.mietstufen).toMatchObject([{ gueltigAb: beginn, kaltmieteCent: 80_000, nebenkostenVorauszahlungCent: 20_000, grund: "VEREINBARUNG" }]);
    expect(mv.konto).toMatchObject({ saldoCent: -200_000 });

    // Erhöhung ab dem nächsten Monat über create_mietstufe; Fehler mit Außen-Namen
    const naechster = iso(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + 1, 1)));
    let r = await lege("mietstufen", key, { mietverhaeltnisId: mv.id, gueltigAb: naechster, kaltmieteCent: 85_000, nebenkostenVorauszahlungCent: 20_000, grund: "MIETSPIEGEL" });
    expect(r.status).toBe(201);
    const stufe = (await json(r)).daten;
    r = await lege("mietstufen", key, { mietverhaeltnisId: mv.id, gueltigAb: "2000-01-01" });
    expect((await json(r)).felder).toHaveProperty("kaltmieteCent");
    r = await aendere("mietstufen", stufe.id as string, key, { base_version: 1, notiz: "Schreiben vom 1.12." });
    expect((await json(r)).daten).toMatchObject({ kaltmieteCent: 85_000, notiz: "Schreiben vom 1.12.", version: 2 });
    expect((await json(await holeListe("mietstufen", leseKey, `?mietverhaeltnis=${mv.id}`))).daten.eintraege).toHaveLength(2);
    expect((await holeListe("mietstufen", leseKey)).status).toBe(400);

    // update_mietverhaeltnis mit kaltmieteCent korrigiert die heute gültige Stufe
    const v = ((await json(await hole("mietverhaeltnisse", mv.id as string, key))).daten.version) as number;
    r = await aendere("mietverhaeltnisse", mv.id as string, key, { base_version: v, kaltmieteCent: 81_000 });
    const nachher = (await json(r)).daten;
    expect(nachher.kaltmieteCent).toBe(81_000);
    const stufen = (await json(await holeListe("mietstufen", key, `?mietverhaeltnis=${mv.id}`))).daten.eintraege;
    expect(stufen.map((s) => s.kaltmieteCent)).toEqual([81_000, 85_000]);

    // Mietzahlung (Warmmiete in einer Summe), mit Lese-Key abgelehnt
    const zahlen = (k: string, body: unknown) =>
      unterpfad.POST(anfrage(`mietverhaeltnisse/${mv.id}/mietzahlung`, k, { method: "POST", body: JSON.stringify(body) }), ctx({ art: "mietverhaeltnisse", id: mv.id as string, unterpfad: "mietzahlung" }));
    expect((await zahlen(leseKey, { datum: beginn, betragCent: 100 })).status).toBe(403);
    r = await zahlen(key, { datum: beginn, betragCent: 0 });
    expect(r.status).toBe(400);
    r = await zahlen(key, { datum: beginn, betragCent: 150_000 });
    expect(r.status).toBe(201);
    expect((await json(r)).daten).toMatchObject({ mieteCent: 130_000, vorauszahlungCent: 20_000 });

    const konto = (await json(await hole("mietkonten", mv.id as string, leseKey))).daten;
    expect(konto).toMatchObject({ mietverhaeltnisId: mv.id, saldoCent: 150_000 - 101_000 - 101_000, zahlungen: 2 });
    const seite = (await json(await holeListe("mietkonten", leseKey, `?mietverhaeltnis=${mv.id}&anzahl=1`))).daten;
    expect(seite).toMatchObject({ gesamt: 2, weiter: 1 });
    expect(seite.eintraege[0]).toMatchObject({ art: "MIETE", zustand: "teilweise" });
    const zahlungen = (await json(await holeListe("mietkonten", leseKey, `?mietverhaeltnis=${mv.id}&inhalt=zahlungen`))).daten;
    expect(zahlungen.eintraege.map((z) => z.kategorie).sort()).toEqual(["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"]);
    const mvListe = (await json(await holeListe("mietverhaeltnisse", leseKey))).daten.eintraege;
    expect(mvListe[0]).toMatchObject({ konto: { saldoCent: -52_000 } });
  });
});
