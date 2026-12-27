// Wächter (Paket „mailversand“): Nur die Web-Oberfläche kann senden. Bündelt Worker, REST und MCP und prüft, dass keiner davon den Versanddienst oder
// die Sendefunktionen auch nur lädt; dazu, dass die Sendefunktionen nirgends sonst aufgerufen werden.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

const GESPERRT = /src\/server\/(dienste\/mail-(versand|entwuerfe|entwuerfe-dokumente)|mail\/(smtp|entwurf)|gmail\/senden)\.ts$|node_modules\/nodemailer\//;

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

describe("Senden nur aus der Web-Oberfläche", { timeout: 60_000 }, () => {
  it("der Worker lädt keinen Versand", async () => {
    const alle = await geladen(["src/worker/index.ts"]);
    expect(alle.length).toBeGreaterThan(100);
    expect(alle.filter((p) => GESPERRT.test(p))).toEqual([]);
  });

  it("REST, MCP und die übrigen API-Routen laden keinen Versand", async () => {
    const routen = dateien("src/app/api", /^route\.tsx?$/).filter((p) => !p.includes("nextauth"));
    expect(routen.length).toBeGreaterThan(10);
    const alle = await geladen(routen);
    expect(alle.some((p) => p.endsWith("src/server/schnittstellen/mcp/server.ts"))).toBe(true);
    expect(alle.filter((p) => GESPERRT.test(p))).toEqual([]);
  });

  it("Sendefunktionen ruft nur der Versanddienst, ihn nur die Server Actions der Mail-Seiten", () => {
    const nutzt = (muster: RegExp) =>
      dateien("src", /\.tsx?$/)
        .filter((p) => !/\.test\.tsx?$/.test(p) && muster.test(readFileSync(p, "utf8")))
        .map((p) => relative(process.cwd(), p).replaceAll("\\", "/"))
        .sort();
    expect(nutzt(/\b(sendeSmtp|sendeGmail)\(/)).toEqual(["src/server/dienste/mail-versand.ts", "src/server/gmail/senden.ts", "src/server/mail/smtp.ts"]);
    expect(nutzt(/from "@\/server\/dienste\/mail-versand"/)).toEqual(["src/app/(app)/postfach/gesendet/aktionen.ts"]);
    expect(nutzt(/from "@\/server\/dienste\/mail-entwuerfe(-dokumente)?"/)).toEqual(["src/app/(app)/postfach/gesendet/aktionen.ts"]);
    // Paket „pdfversand“: Der Mieterbereich bietet das Senden nirgends an.
    expect(nutzt(/components\/mail\/|postfach\/gesendet\/aktionen|mail-listen/).filter((p) => /\/mein\/|mieterportal/.test(p))).toEqual([]);
    expect(nutzt(/from "nodemailer/)).toEqual(["src/server/mail/mime.ts", "src/server/mail/smtp.ts"]);
  });
});
