// Export-Route der Jahresmappe gegen DATABASE_URL_TEST: nur mit Web-Sitzung ab VIEWER. Ohne Sitzung 401 – auch mit
// gültigem API-Key im Bearer-Kopf –, als Mieter und als Key-Akteur 403. Die Sitzung wird nachgebildet.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NichtAngemeldetFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { belegBestand } from "@/server/belege/test-bestand";
import { akteur, hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { leseZip } from "@/server/zip/test-hilfe";
import { GET } from "./route";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));

vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    if (sitzung.akteur.nutzer.rolle === "MIETER") throw new VerbotenFehler();
    return sitzung.akteur;
  },
}));

const anfrage = (abfrage: string, kopf: Record<string, string> = {}) => GET(new Request(`http://localhost/api/belege/export?${abfrage}`, { headers: kopf }));

describe.skipIf(!hatTestDatenbank)("Export-Route der Jahresmappe (Datenbank)", () => {
  const n = mitNutzern();
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("liefert ZIP und PDF nur mit Sitzung, als Download ohne Cache", async () => {
    const b = await belegBestand(n.editor.sitzung);
    const { key } = await neuerKey(n.admin, "WRITE");
    const zip = `format=zip&jahr=2025&wohnung=${b.wohnungA.id}`;

    expect((await anfrage(zip)).status).toBe(401);
    expect((await anfrage(zip, { authorization: `Bearer ${key}` })).status).toBe(401);
    sitzung.akteur = akteur("MIETER");
    expect((await anfrage(zip)).status).toBe(403);
    sitzung.akteur = akteur("ADMIN", "key");
    expect((await anfrage(zip)).status).toBe(403);

    sitzung.akteur = n.viewer.sitzung;
    expect((await anfrage("format=doc&jahr=2025")).status).toBe(400);
    expect((await anfrage("format=zip")).status).toBe(400);
    let r = await anfrage(zip);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/zip");
    expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="Jahresmappe_2025_steuerlich_Haus_am_See___WE_1.zip"; filename\*=UTF-8''/);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const dateien = leseZip(Buffer.from(await r.arrayBuffer()));
    expect(dateien.has("Uebersicht.csv")).toBe(true);

    r = await anfrage(`format=pdf&jahr=2025&sicht=angefallen&wohnung=${b.wohnungA.id}&art=korrespondenz`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toMatch(/filename="Jahresmappe_2025_angefallen_/);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});
