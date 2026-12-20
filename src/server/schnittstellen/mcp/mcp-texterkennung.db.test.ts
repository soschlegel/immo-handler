// MCP-Werkzeug „starte_texterkennung“ (Paket „textki“) mit echtem SDK-Client gegen DATABASE_URL_TEST und
// nachgestellten Programmen der Texterkennung: Anstoß, Ergebnis über get_dokument, Ablehnungen, nur mit Schreib-Key.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import { db } from "@/server/db";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { testPdf } from "@/server/dienste/test-pdf";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { setzeAufrufer } from "@/server/texterkennung/aufrufer";
import { testAufrufer, tiffKopf, type TestProgramme } from "@/server/texterkennung/test-aufrufer";
import { vergissVerfuegbarkeit } from "@/server/texterkennung/verfuegbar";
import { mitNutzern, neuerKey } from "../test-hilfe";

type Inhalt = { content: { type: string; text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };

async function anRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return route.POST(req);
  if (req.method === "DELETE") return route.DELETE(req);
  return route.GET(req);
}

async function verbinde(key: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }),
  );
  return client;
}

async function rufe(client: Client, name: string, args: Record<string, unknown>) {
  return (await client.callTool({ name, arguments: args })) as Inhalt;
}

const daten = <T>(r: Inhalt) => r.structuredContent?.daten as T;

function programme(p: TestProgramme = {}) {
  setzeAufrufer(testAufrufer({ text: (n) => `Seite ${n}: Kündigung des Wartungsvertrags zum 31. März` , ...p }).aufrufer);
  vergissVerfuegbarkeit();
}

async function alleJobs() {
  for (let i = 0; i < 20; i++) if ((await bearbeiteNaechstenJob()) === "leer") break;
}

describe.skipIf(!hatTestDatenbank)("MCP: Texterkennung anstoßen (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-mcp-ocr-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => {
    setzeAufrufer();
    vergissVerfuegbarkeit();
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function dokument(name: string, inhalt: Buffer) {
    const o = await legeWohnobjektAn(n.admin.sitzung, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    return legeDokumentAn(n.admin.sitzung, { kategorie: "KORRESPONDENZ", wohnobjektId: o.id }, { name, inhalt });
  }

  it("Schreib-Key: anstoßen → 202-Daten mit Hinweis → Worker → get_dokument zeigt FERTIG und Text", async () => {
    // Zunächst ohne Programme: der Upload vermerkt „nicht verfügbar“.
    programme({ vorhanden: false });
    const a4 = { breite: 2480, hoehe: 3508 };
    const d = await dokument("scan.tif", tiffKopf([a4, a4]));
    await alleJobs();
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    expect(client.getInstructions()).toMatch(/starte_texterkennung/);
    const vorher = daten<{ texterkennung: { status: string } }>(await rufe(client, "get_dokument", { id: d.id }));
    expect(vorher.texterkennung.status).toBe("NICHT_VERFUEGBAR");
    // ohne Texterkennung auf dem Server: Fehler 409 mit Meldung
    const ohne = await rufe(client, "starte_texterkennung", { id: d.id });
    expect(ohne.isError).toBe(true);
    expect(ohne.content[0].text).toMatch(/Fehler 409: .*nicht installiert/);

    programme();
    const r = await rufe(client, "starte_texterkennung", { id: d.id });
    expect(r.isError).toBeFalsy();
    expect(daten(r)).toMatchObject({ dokumentId: d.id, ocrStatus: "AUSSTEHEND", hinweis: expect.stringContaining("get_dokument") });
    await alleJobs();
    const nachher = daten<{ texterkennung: { status: string; seiten: number }; textHinweis: string }>(
      await rufe(client, "get_dokument", { id: d.id, text: true }),
    );
    expect(nachher.texterkennung).toMatchObject({ status: "FERTIG", seiten: 2 });
    expect(nachher.textHinweis).toMatch(/Texterkennung/);
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "texterkennung", objektId: d.id } });
    expect(audit).toMatchObject({ kanal: "KEY" });
  });

  it("Ablehnungen: Textebene, ungeeigneter Typ, unbekannt; Lese-Key hat das Werkzeug nicht", async () => {
    programme();
    const textPdf = await dokument("brief.pdf", testPdf("Ein Brief mit genug Text auf der Seite, damit er als Textebene zählt."));
    const notiz = await dokument("notiz.txt", Buffer.from("Notiz"));
    await alleJobs();
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    expect((await rufe(client, "starte_texterkennung", { id: textPdf.id })).content[0].text).toMatch(/bereits eine Textebene/);
    expect((await rufe(client, "starte_texterkennung", { id: notiz.id })).content[0].text).toMatch(/keine Texterkennung \(nur PDF, JPEG, PNG, WebP, TIFF/);
    expect((await rufe(client, "starte_texterkennung", { id: "gibt-es-nicht" })).content[0].text).toMatch(/Fehler 404/);

    const lesen = await verbinde((await neuerKey(n.admin, "READ")).key);
    expect((await lesen.listTools()).tools.map((t) => t.name)).not.toContain("starte_texterkennung");
    expect(lesen.getInstructions()).not.toMatch(/starte_texterkennung/);
  });
});
