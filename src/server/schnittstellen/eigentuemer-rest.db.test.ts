// REST /api/v1/eigentuemer (Paket „eigentuemer“): nur lesen, ohne Steuer-ID; Schreiben über Keys abgelehnt;
// wirksame Eigentümer in get_wohnobjekt / get_wohnung; Suche findet Name, nie Steuer-ID oder IBAN.

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import type { Akteur } from "@/server/access/regeln";
import { setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { aendereEigentuemer, legeEigentuemerAn } from "@/server/dienste/eigentuemer";
import { suche } from "@/server/dienste/suche";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
const anfrage = (pfad: string, key: string, init: RequestInit = {}) =>
  new Request(`${BASIS}/${pfad}`, { ...init, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" } });
const json = async (r: Response) => (await r.json()) as { daten: Record<string, unknown>; fehler?: string };

describe.skipIf(!hatTestDatenbank)("REST /api/v1/eigentuemer (Datenbank)", () => {
  const n = mitNutzern();

  it("lesen mit Lese-Key ohne Steuer-ID; Anteile in Wohnobjekt und Einheit; Schreiben abgelehnt", async () => {
    const admin = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(admin, { name: "Haus Süd", strasse: "Weg 1", plz: "12345", ort: "Ort" });
    const w = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 1" });
    const vater = await legeEigentuemerAn(admin, { name: "Vater Velten", anschrift: "Altweg 1", steuerId: "98765432109", iban: "DE89 3704 0044 0532 0130 00" });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    const { key } = await neuerKey(n.viewer, "READ");

    let r = await liste.GET(anfrage("eigentuemer", key), ctx({ art: "eigentuemer" }));
    expect(r.status).toBe(200);
    const seite = (await json(r)).daten;
    expect(seite).toMatchObject({ gesamt: 1, weiter: null, eintraege: [{ id: vater.id, name: "Vater Velten", iban: "DE89370400440532013000", anzahlAnteile: 1 }] });
    r = await einzel.GET(anfrage(`eigentuemer/${vater.id}`, key), ctx({ art: "eigentuemer", id: vater.id }));
    const detail = (await json(r)).daten;
    expect(detail).toMatchObject({ name: "Vater Velten", anteile: [{ wohnobjektId: objekt.id, anteilProzent: 100 }] });
    const alles = JSON.stringify([seite, detail]);
    expect(alles).not.toContain("98765432109");
    expect(alles).not.toMatch(/steuer/i);

    r = await einzel.GET(anfrage(`wohnungen/${w.id}`, key), ctx({ art: "wohnungen", id: w.id }));
    expect((await json(r)).daten.eigentuemer).toEqual({ herkunft: "objekt", anteile: [{ eigentuemerId: vater.id, name: "Vater Velten", anteilProzent: 100 }] });
    r = await einzel.GET(anfrage(`wohnobjekte/${objekt.id}`, key), ctx({ art: "wohnobjekte", id: objekt.id }));
    expect((await json(r)).daten.eigentuemer).toMatchObject({ herkunft: "objekt" });

    // Schreiben: REST kennt kein Anlegen/Ändern, der Dienst lehnt jeden Key ab (auch Schreib-Key eines Admins).
    const schreib = await neuerKey(n.admin, "WRITE");
    r = await liste.POST(anfrage("eigentuemer", schreib.key, { method: "POST", body: JSON.stringify({ name: "X", anschrift: "Y" }) }), ctx({ art: "eigentuemer" }));
    expect(r.status).toBeGreaterThanOrEqual(400);
    r = await einzel.PATCH(
      anfrage(`eigentuemer/${vater.id}`, schreib.key, { method: "PATCH", body: JSON.stringify({ base_version: 1, name: "X" }) }),
      ctx({ art: "eigentuemer", id: vater.id }),
    );
    expect(r.status).toBeGreaterThanOrEqual(400);
    const keyAkteur: Akteur = { art: "key", nutzer: admin.nutzer, scope: "WRITE", keyPraefix: "test" };
    await expect(aendereEigentuemer(keyAkteur, vater.id, 1, { name: "X", anschrift: "Y" })).rejects.toThrow(VerbotenFehler);
    await expect(setzeEigentumsanteile(keyAkteur, { wohnungId: w.id }, "", [])).rejects.toThrow(VerbotenFehler);

    // Jahresmappe je Eigentümer (REST belege): Eigentümer im Kopf, Anteil je Eintrag
    await db.buchung.create({ data: { wohnungId: w.id, art: "EINNAHME", kategorie: "MIETE", betragCent: 1001, datum: new Date("2025-02-01"), steuerrelevant: true } });
    r = await liste.GET(anfrage(`belege?jahr=2025&eigentuemer=${vater.id}`, key), ctx({ art: "belege" }));
    expect(r.status).toBe(200);
    expect((await json(r)).daten).toMatchObject({
      eigentuemer: { id: vater.id, name: "Vater Velten" },
      summen: { einnahmenCent: 1001 },
      eintraege: [{ typ: "buchung", betragCent: 1001, anteilProzent: 100 }],
    });
    r = await liste.GET(anfrage("belege?jahr=2025&eigentuemer=gibt-es-nicht", key), ctx({ art: "belege" }));
    expect(r.status).toBe(404);

    // Suche: Name und Anschrift ja, Steuer-ID und IBAN nie
    const treffer = await suche(n.viewer.sitzung, { q: "Velten" });
    expect(treffer.gruppen.find((g) => g.quelle === "eigentuemer")?.treffer.map((t) => t.id)).toEqual([vater.id]);
    expect(JSON.stringify(treffer)).not.toContain("98765432109");
    expect((await suche(n.viewer.sitzung, { q: "98765432109" })).gruppen.find((g) => g.quelle === "eigentuemer")).toBeUndefined();
    expect((await suche(n.viewer.sitzung, { q: "DE89370400440532013000" })).gruppen.find((g) => g.quelle === "eigentuemer")).toBeUndefined();
  });
});
