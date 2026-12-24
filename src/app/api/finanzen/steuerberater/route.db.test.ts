// Route „PDF für den Steuerberater“ gegen DATABASE_URL_TEST: nur mit Web-Sitzung (401 ohne, auch mit API-Key; 403 als
// Mieter), PDF und ZIP (mit PDF vorneweg und Pfaden im Belegverzeichnis), Platz für Exporte wird immer frei.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NichtAngemeldetFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { akteur, hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { plaetze } from "@/server/last/plaetze";
import { lesePdf } from "@/server/pdf/test-hilfe";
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

const anfrage = (abfrage: string, kopf: Record<string, string> = {}) => GET(new Request(`http://localhost/api/finanzen/steuerberater?${abfrage}`, { headers: kopf }));

describe.skipIf(!hatTestDatenbank)("PDF für den Steuerberater: Route (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-stb-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("Rechte, Eingaben, PDF und ZIP", async () => {
    const { wohnungA, objekt } = await finanzBestand(n.editor.sitzung);
    const dok = await legeDokumentAn(n.editor.sitzung, { kategorie: "RECHNUNG", wohnungId: wohnungA.id, titel: "Rechnung Dach", datum: "2025-03-01" }, { name: "dach.txt", inhalt: new TextEncoder().encode("Dach") });
    await legeBuchungAn(n.editor.sitzung, { wohnungId: wohnungA.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "500", datum: "2025-03-02", dokumentId: dok.id });
    const { key } = await neuerKey(n.admin, "WRITE");
    expect((await anfrage("jahr=2025")).status).toBe(401);
    expect((await anfrage("jahr=2025", { authorization: `Bearer ${key}` })).status).toBe(401);
    sitzung.akteur = akteur("MIETER");
    expect((await anfrage("jahr=2025")).status).toBe(403);

    sitzung.akteur = n.viewer.sitzung;
    const frei = plaetze.export.frei;
    expect((await anfrage("jahr=25")).status).toBe(400);
    expect((await anfrage("jahr=2025&format=doc")).status).toBe(400);
    expect((await anfrage("jahr=2025&wohnobjekt=gibtsnicht")).status).toBe(404);
    expect((await anfrage("jahr=2025&eigentuemer=gibtsnicht")).status).toBe(404);
    const pdf = await anfrage(`jahr=2025&wohnobjekt=${objekt.id}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toContain("Steuerberater_2025_Haus_am_See.pdf");
    expect(pdf.headers.get("cache-control")).toBe("private, no-store");
    expect((await lesePdf(new Uint8Array(await pdf.arrayBuffer()))).text).toContain("Rechnung Dach");

    const zip = await anfrage("jahr=2025&format=zip");
    expect(zip.headers.get("content-type")).toBe("application/zip");
    const roh = Buffer.from(await zip.arrayBuffer()).toString("latin1");
    for (const name of ["Steuerberater.pdf", "Uebersicht.pdf", "Uebersicht.csv", "Rechnungen/2025-03-01_Rechnung_Dach.txt"]) expect(roh).toContain(name);
    expect(plaetze.export.frei).toBe(frei);

    // volle Plätze: lesbarer Text statt Fehlerseite
    const belegt = Array.from({ length: frei }, () => plaetze.export.belege());
    const voll = await anfrage("jahr=2025");
    expect([voll.status, voll.headers.get("content-type")]).toEqual([429, "text/plain; charset=utf-8"]);
    belegt.forEach((f) => f());
  });
});
