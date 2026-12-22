// Claude API mit nachgestelltem fetch: keine Wiederholung im SDK (die Job-Schicht wiederholt), 413 endgültig mit
// verständlicher Meldung, 5xx zum Zurückstellen.

import { afterEach, describe, expect, it, vi } from "vitest";
import { EndgueltigerFehler, ZurueckstellenFehler } from "@/server/jobs/registry";
import { anthropicAufruf } from "./anthropic";
import type { AufrufEndpunkt } from "./endpunkt";

const ENDPUNKT: AufrufEndpunkt = { name: "Test", art: "ANTHROPIC", basisUrl: null, modell: "claude-test", apiKey: "sk-ant-test", kannDateien: true };
const DATEI = { inhalt: Buffer.from("Text"), mimeTyp: "text/plain", text: null };

function antwortMit(status: number) {
  const aufrufe: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request) => {
      aufrufe.push(String(url));
      return new Response(JSON.stringify({ type: "error", error: { type: "fehler", message: "nachgestellt" } }), {
        status,
        headers: { "content-type": "application/json", "retry-after": "0" },
      });
    }),
  );
  return aufrufe;
}

describe("anthropicAufruf", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("413: endgültig mit Hinweis auf die Dateigröße, ein einziger Aufruf", async () => {
    const aufrufe = antwortMit(413);
    const fehler = await anthropicAufruf(DATEI, ENDPUNKT).catch((e: unknown) => e);
    expect(fehler).toBeInstanceOf(EndgueltigerFehler);
    expect((fehler as Error).message).toMatch(/zu groß für die KI/);
    expect(aufrufe).toHaveLength(1);
  });

  it("5xx: zurückstellen ohne Wiederholung im SDK", async () => {
    const aufrufe = antwortMit(529);
    expect(await anthropicAufruf(DATEI, ENDPUNKT).catch((e: unknown) => e)).toBeInstanceOf(ZurueckstellenFehler);
    expect(aufrufe).toHaveLength(1);
  });
});
