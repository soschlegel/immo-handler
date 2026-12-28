// Wächter (Paket „nachweis“): Nachweise von Interessenten lädt und entfernt nur die Web-Oberfläche (Verwaltung und öffentlicher Link).
// Bündelt Worker, REST, MCP und die übrigen API-Routen und prüft, dass keiner davon die Dienste dazu lädt (Muster unterschrift/wege.test.ts).

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

const GESPERRT = /src\/server\/(dienste\/(interessenten-nachweise|interessentenportal)|interessenten\/(ablage|unterlagen))\.ts$/;

async function geladen(eingaenge: string[]): Promise<string[]> {
  const r = await build({ entryPoints: eingaenge, bundle: true, write: false, metafile: true, platform: "node", format: "esm", outdir: "unbenutzt", logLevel: "silent", external: ["pg-native", "sharp", "next", "next/*"], loader: { ".node": "empty", ".ttf": "empty" } });
  return Object.keys(r.metafile.inputs).map((p) => p.replaceAll("\\", "/"));
}

const routen = (ordner: string): string[] =>
  readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name.includes("nextauth") ? [] : routen(join(ordner, e.name))) : /^route\.tsx?$/.test(e.name) ? [join(ordner, e.name)] : []));

describe("Nachweise der Interessenten nur aus der Web-Oberfläche", { timeout: 60_000 }, () => {
  it("der Worker lädt keinen Weg zum Hochladen", async () => {
    const alle = await geladen(["src/worker/index.ts"]);
    expect(alle.length).toBeGreaterThan(100);
    expect(alle.filter((p) => GESPERRT.test(p))).toEqual([]);
  });

  it("REST, MCP und die übrigen API-Routen laden keinen Weg zum Hochladen", async () => {
    const alle = await geladen(routen("src/app/api"));
    expect(alle.some((p) => p.endsWith("src/server/schnittstellen/mcp/server.ts"))).toBe(true);
    expect(alle.some((p) => p.endsWith("src/server/dienste/interessenten-loeschen.ts"))).toBe(true); // Abruf eines Nachweises
    expect(alle.filter((p) => GESPERRT.test(p))).toEqual([]);
  });
});
