// Wächter: Die Ordner des Mieter-Images kennt nur der Dienst „mieter-dateien“ (Paket „ablage“). App und Worker laden den Code nicht – ohne
// Mieter-Image läuft also nichts davon.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { eingangHinweis } from "@/lib/im-eingang";

describe("Dateiablage des Mieter-Images: Wege", () => {
  it("nur src/worker/mieter-dateien.ts lädt src/server/mieter-ablage/", () => {
    const laden = readdirSync("src", { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !e.name.endsWith(".test.ts"))
      .map((e) => `${e.parentPath}/${e.name}`.replaceAll("\\", "/"))
      .filter((p) => !p.startsWith("src/server/mieter-ablage/") && /(?:from|import\() ?"[^"]*mieter-ablage\//.test(readFileSync(p, "utf8")));
    expect(laden).toEqual(["src/worker/mieter-dateien.ts"]);
  });

  it("die gebündelten Dateien fürs Image lassen sich starten (Kopfzeile aus build:worker verträgt sich mit dem Bündel)", { timeout: 60_000 }, async () => {
    const skript = (JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts["build:worker"];
    const kopf = /"--banner:js=([^"]+)"/.exec(skript)![1];
    const eingaenge = Object.fromEntries([...skript.matchAll(/(\S+)=(src\/worker\/\S+\.ts)/g)].map((m) => [m[1], m[2]]));
    expect(Object.keys(eingaenge)).toEqual(["worker", "mieter-dateien"]);
    const ziel = mkdtempSync(join(tmpdir(), "immo-worker-"));
    try {
      await build({ entryPoints: eingaenge, bundle: true, platform: "node", target: "node24", format: "esm", outdir: ziel, outExtension: { ".js": ".mjs" }, external: ["pg-native"], banner: { js: kopf }, logLevel: "silent" });
      for (const name of Object.keys(eingaenge)) {
        const r = spawnSync(process.execPath, ["--check", join(ziel, `${name}.mjs`)], { encoding: "utf8" });
        expect(r.stderr, name).toBe("");
      }
      const start = spawnSync(process.execPath, [join(ziel, "mieter-dateien.mjs")], { cwd: ziel, encoding: "utf8", env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } as unknown as NodeJS.ProcessEnv });
      expect([start.status, start.stderr]).toEqual([1, expect.stringContaining("MIETER_DATA_DIR ist nicht gesetzt")]);
    } finally {
      rmSync(ziel, { recursive: true, force: true });
    }
  });

  it("Hinweis der Verwaltung: erst „wird übernommen“, nach fünf Minuten „konnte nicht“, danach keiner", () => {
    const erstelltAm = new Date("2026-01-01T10:00:00Z");
    const nach = (minuten: number, imEingang = true) => eingangHinweis({ imEingang, erstelltAm }, new Date(erstelltAm.getTime() + minuten * 60_000));
    expect(nach(1)).toMatch(/^wird übernommen/);
    expect(nach(6)).toMatch(/^konnte nicht übernommen werden/);
    expect(nach(6, false)).toBeNull();
  });
});
