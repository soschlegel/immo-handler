// CSV-Route des Steuer-Reports gegen DATABASE_URL_TEST: nur mit Web-Sitzung ab VIEWER. Ohne Sitzung 401 – auch mit
// gültigem API-Key im Bearer-Kopf –, als Mieter 403. Die Sitzung wird nachgebildet (wie verlangeAkteur).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NichtAngemeldetFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { akteur, hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { GET } from "./route";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));

vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    if (sitzung.akteur.nutzer.rolle === "MIETER") throw new VerbotenFehler();
    return sitzung.akteur;
  },
}));

const anfrage = (jahr: string, kopf: Record<string, string> = {}) =>
  GET(new Request(`http://localhost/api/finanzen/steuer-report?jahr=${jahr}`, { headers: kopf }));

describe.skipIf(!hatTestDatenbank)("CSV des Steuer-Reports (Datenbank)", () => {
  const n = mitNutzern();
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("liefert die CSV nur mit Sitzung; ohne Sitzung (auch mit API-Key) 401, als Mieter 403", async () => {
    const { wohnungA } = await finanzBestand(n.editor.sitzung);
    await legeBuchungAn(n.editor.sitzung, {
      wohnungId: wohnungA.id,
      art: "EINNAHME",
      kategorie: "MIETE",
      betrag: "1.234,56",
      datum: "2025-03-01",
      beschreibung: "=HYPERLINK(\"http://x\")",
    });
    const { key } = await neuerKey(n.admin, "WRITE");

    let r = await anfrage("2025");
    expect(r.status).toBe(401);
    r = await anfrage("2025", { authorization: `Bearer ${key}` });
    expect(r.status).toBe(401);
    sitzung.akteur = akteur("MIETER");
    expect((await anfrage("2025")).status).toBe(403);

    sitzung.akteur = n.viewer.sitzung;
    expect((await anfrage("25")).status).toBe(400);
    r = await anfrage("2025");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="steuer-report-2025.csv"');
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const bytes = new Uint8Array(await r.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes.slice(3));
    expect(text).toContain("Haus am See · WE 1;1234,56;0,00;0,00;1234,56");
    expect(text).toContain(`01.03.2025;Haus am See · WE 1;Einnahme;Miete;1234,56;"'=HYPERLINK(""http://x"")";;`);

    // Ein Key-Akteur bekommt den Report auch dann nicht, wenn er bis zur Route durchkäme.
    sitzung.akteur = akteur("ADMIN", "key");
    expect((await anfrage("2025")).status).toBe(403);
  });
});
