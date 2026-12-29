// Wächter (Paket „unterschrift“): Nur die Web-Oberfläche kommt an das Unterschriftsbild. Bündelt Worker, REST, MCP und die übrigen API-Routen
// und prüft, dass keiner davon die Dienste dazu auch nur lädt; dazu, wer sie sonst benutzt.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

const GESPERRT = /src\/server\/(dienste\/unterschrift(sbild|-einsetzen)|unterschrift\/bild)\.ts$/;

async function geladen(eingaenge: string[]): Promise<string[]> {
  const r = await build({ entryPoints: eingaenge, bundle: true, write: false, metafile: true, platform: "node", format: "esm", outdir: "unbenutzt", logLevel: "silent", external: ["pg-native", "sharp", "next", "next/*"], loader: { ".node": "empty", ".ttf": "empty" } });
  return Object.keys(r.metafile.inputs).map((p) => p.replaceAll("\\", "/"));
}

function dateien(ordner: string, endung: RegExp): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) => {
    const pfad = join(ordner, e.name);
    return e.isDirectory() ? (e.name === "generated" ? [] : dateien(pfad, endung)) : endung.test(e.name) ? [pfad] : [];
  });
}

const nutzt = (muster: RegExp) =>
  dateien("src", /\.tsx?$/)
    .filter((p) => !/\.test\.tsx?$|test-hilfe\.ts$/.test(p) && muster.test(readFileSync(p, "utf8")))
    .map((p) => relative(process.cwd(), p).replaceAll("\\", "/"))
    .sort();

describe("Unterschriftsbild nur aus der Web-Oberfläche", { timeout: 60_000 }, () => {
  it("der Worker lädt weder das Bild noch den Einsetzer", async () => {
    const alle = await geladen(["src/worker/index.ts"]);
    expect(alle.length).toBeGreaterThan(100);
    expect(alle.filter((p) => GESPERRT.test(p))).toEqual([]);
  });

  it("REST, MCP und die übrigen API-Routen laden weder das Bild noch den Einsetzer", async () => {
    const routen = dateien("src/app/api", /^route\.tsx?$/).filter((p) => !p.includes("nextauth"));
    const alle = await geladen(routen);
    expect(alle.some((p) => p.endsWith("src/server/schnittstellen/mcp/server.ts"))).toBe(true);
    expect(alle.some((p) => p.endsWith("src/server/dienste/mahnwesen.ts"))).toBe(true); // liest den Verlauf; das Bild kommt trotzdem nie mit
    expect(alle.filter((p) => GESPERRT.test(p))).toEqual([]);
  });

  it("den Einsetzer bauen nur Server Actions, und nur von Schreiben, die das Bild tragen dürfen", () => {
    expect(nutzt(/\b(einsetzerAusFormular|einsetzerAusWerten|unterschriftEinsetzer)\(/)).toEqual([
      "src/app/(app)/abrechnungen/nebenkosten-aktionen.ts",
      "src/app/(app)/interessenten/aktionen.ts",
      "src/app/(app)/mietverhaeltnisse/kaution-aktionen.ts",
      "src/app/(app)/mietverhaeltnisse/kuendigung-aktionen.ts",
      "src/app/(app)/mietverhaeltnisse/mieterhoehung-aktionen.ts",
      "src/app/(app)/mietverhaeltnisse/wohnungsgeber-aktionen.ts",
      "src/app/(app)/mietvertraege/aktionen.ts",
      "src/app/(app)/schaeden/aktionen.ts",
      "src/server/dienste/unterschrift-einsetzen.ts",
    ]);
    // Der Dienst des Mietvertrags kennt nur den Typ; das Bild bekommt er allein aus der Server Action.
    expect(readFileSync("src/server/dienste/mietvertraege.ts", "utf8").match(/^import.*nterschrift\/einsetzer.*$/m)?.[0]).toMatch(/^import type /);
    // Aufhebungsvertrag und Protokoll kennen den Einsetzer nicht.
    for (const datei of ["aufhebungsvertraege", "uebergabe-pdf", "uebergabe-abschluss"]) {
      expect(readFileSync(`src/server/dienste/${datei}.ts`, "utf8"), datei).not.toMatch(/einsetzer/i);
    }
  });

  it("die Tabelle lesen nur Pflege, Einsetzen, Löschen des Eigentümers und Ablage; REST und MCP nennen sie nicht", () => {
    expect(nutzt(/\.unterschriftsbild\b/)).toEqual([
      "src/server/dienste/dokument-ablage.ts",
      "src/server/dienste/eigentuemer.ts",
      "src/server/dienste/unterschrift-einsetzen.ts",
      "src/server/dienste/unterschriftsbild.ts",
      "src/server/wartung/ablage.ts",
    ]);
    expect(nutzt(/nterschriftsbild/).filter((p) => p.startsWith("src/server/schnittstellen/") || p.startsWith("src/app/api/"))).toEqual([]);
  });
});
