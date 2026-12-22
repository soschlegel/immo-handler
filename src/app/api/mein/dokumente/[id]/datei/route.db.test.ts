// Verkleinerte Vorschau (`?klein=1`) über die Datei-Routen gegen DATABASE_URL_TEST: dieselben Rechte wie das Original.
// Mieter ohne Freigabe und fremde Mietverhältnisse → 404, Mieter auf der Verwaltungs-Route → 403. Die Sitzung wird
// nachgebildet (wie verlangeAkteur bzw. verlangeSitzungsAkteur).

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NichtAngemeldetFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "@/server/dienste/mieter-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { GET as verwaltung } from "../../../../dokumente/[id]/datei/route";
import { GET as mein } from "./route";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));

vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    if (sitzung.akteur.nutzer.rolle === "MIETER") throw new VerbotenFehler();
    return sitzung.akteur;
  },
  verlangeSitzungsAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    return sitzung.akteur;
  },
}));

const params = (id: string) => ({ params: Promise.resolve({ id }) });
type Route = (request: Request, kontext: never) => Promise<Response>;
const klein = (route: Route, id: string) => route(new Request(`http://localhost/x/${id}/datei?klein=1`), params(id) as never);

describe.skipIf(!hatTestDatenbank)("Vorschau über die Datei-Routen (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-vorschau-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("Mieter: eigene freigegebene Fotos klein, ohne Freigabe und fremde 404; Verwaltung wie beim Original", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const jpg = new Uint8Array(await readFile(join(process.cwd(), "src/server/beispieldaten/scan-beispiel.jpg")));
    const foto = (titel: string, mvId: string, frei: boolean) =>
      legeDokumentAn(n.editor.sitzung, { titel, kategorie: "SONSTIGES", fuerMieter: frei ? "ja" : "nein", mietverhaeltnisId: mvId }, { name: `${titel}.jpg`, inhalt: jpg });
    const frei = await foto("frei", b.mvA.id, true);
    const intern = await foto("intern", b.mvA.id, false);
    const fremd = await foto("fremd", b.mvB.id, true);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);

    expect((await klein(mein, frei.id)).status).toBe(401);
    sitzung.akteur = anna;
    const r = await klein(mein, frei.id);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/^image\/jpeg/);
    expect(r.headers.get("cache-control")).toBe("private, no-cache");
    expect((await r.arrayBuffer()).byteLength).toBeLessThanOrEqual(jpg.length);
    expect((await klein(mein, intern.id)).status).toBe(404);
    expect((await klein(mein, fremd.id)).status).toBe(404);
    expect((await klein(mein, "gibt-es-nicht")).status).toBe(404);
    // Mieter auf der Verwaltungs-Route: abgelehnt wie beim Original
    expect((await klein(verwaltung, frei.id)).status).toBe(403);

    sitzung.akteur = n.viewer.sitzung;
    expect((await klein(verwaltung, intern.id)).status).toBe(200);
    expect((await klein(verwaltung, "gibt-es-nicht")).status).toBe(404);
  });
});
