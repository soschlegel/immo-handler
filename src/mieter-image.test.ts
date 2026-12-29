// Wächter für das Mieter-Image und Interessenten (mieter-image/): am Quelltext, ohne Build, bei jedem Testlauf. Den fertigen
// Build prüft mieter-image/pruefen.mjs am Ende von `npm run build:mieter` (Dockerfile, Workflow, Gruppe „mieter“ des Browser-Durchlaufs).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { beforeAll, describe, expect, it } from "vitest";
import { APP_ORDNER, gehoertInsMieterImage, gesperrtWeil, ROUTEN } from "../mieter-image/inhalt.mjs";

const dateien = (ordner: string) =>
  readdirSync(ordner, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => `${e.parentPath}/${e.name}`.replaceAll("\\", "/"));

const appDateien = [...dateien("src/app").filter(gehoertInsMieterImage), ...dateien("mieter-image/app")];

/** Adresse einer Seite oder Route, wie Next sie bildet; null für alle anderen Dateien. */
function adresse(datei: string): string | null {
  const ab = datei.replace(/^(src|mieter-image)\/app\//, "");
  if (ab === "not-found.tsx") return "/_not-found";
  if (ab === "manifest.ts") return "/manifest.webmanifest";
  if (/^(apple-icon\.png|icon\.svg)$/.test(ab)) return `/${ab}`;
  const m = /^(?:(.*)\/)?(?:page\.tsx|route\.ts)$/.exec(ab);
  return m && `/${(m[1] ?? "").split("/").filter((t) => t && !/^\(.*\)$/.test(t)).join("/")}`;
}

describe("Mieter-Image: Inhalt", () => {
  it("hat genau die Adressen aus ROUTEN – eine neue Seite für Mieter dort eintragen, eine Seite der Verwaltung nie", () => {
    expect(appDateien.map(adresse).filter((a) => a !== null).sort()).toEqual([...ROUTEN].sort());
    for (const ordner of APP_ORDNER) expect(existsSync(`src/app/${ordner}`), ordner).toBe(true);
  });

  it("jeder gesperrte Bereich trifft vorhandene Dateien; Verwaltung, Schnittstellen und Versand sind gesperrt", () => {
    // Wird ein Ordner umbenannt, greift sein Muster nicht mehr – das fällt hier auf.
    const gruende = new Set(dateien("src").map(gesperrtWeil).filter(Boolean));
    expect([...gruende].sort()).toEqual(
      [
        "Abruf fremder Adressen und Push-Versand",
        "Auswertungen",
        "Bank und Kontoabgleich",
        "Dateiansicht der Verwaltung",
        "Einrichten des Mieter-Images durch die Verwaltung",
        "E-Mail-Abruf",
        "E-Mail-Versand",
        "KI",
        "Oberfläche und Server Actions der Verwaltung",
        "REST, MCP und API-Keys",
        "Schnittstellen und Datei-Routen der Verwaltung",
        "Steuer",
        "Suche der Verwaltung",
        "Tests und Testhilfen",
        "Texterkennung",
        "Unterschriftsbild",
        "Worker und Arten der Hintergrundarbeit",
      ].sort(),
    );
    for (const datei of [
      "src/app/(app)/mietvertraege/aktionen.ts",
      "src/app/(app)/page.tsx",
      "src/app/(datei)/datei/[art]/[...ids]/page.tsx",
      "src/app/(druck)/uebergaben/[id]/drucken/page.tsx",
      "src/app/api/auth/[...nextauth]/route.ts",
      "src/app/api/mcp/route.ts",
      "src/app/api/v1/[art]/route.ts",
      "src/server/abruf/transport.ts",
      "src/server/auswertungen/pdf.ts",
      "src/server/bank",
      "src/server/dienste/auswertungen.ts",
      "src/server/dienste/dokument-ki.ts",
      "src/server/dienste/emails.ts",
      "src/server/dienste/gmail-verbindung.ts",
      "src/server/dienste/kontoabgleich.ts",
      "src/server/dienste/mail-versand.ts",
      "src/server/dienste/steuer-report.ts",
      "src/server/dienste/unterschrift-einsetzen.ts",
      "src/server/dienste/unterschriftsbild.ts",
      "src/server/erinnerungen/push.ts",
      "src/server/ki/aufruf.ts",
      "src/server/mail/smtp.ts",
      "src/server/schnittstellen/mcp/server.ts",
      "src/server/unterschrift/bild.ts",
    ]) {
      expect(existsSync(datei), datei).toBe(true);
      expect(gesperrtWeil(datei.endsWith("bank") ? `${datei}/x.ts` : datei), datei).not.toBeNull();
    }
  });
});

describe("Mieter-Image: Importe", { timeout: 60_000 }, () => {
  let geladen: string[] = [];
  const extern = new Set<string>();

  beforeAll(async () => {
    const r = await build({
      entryPoints: [...appDateien.filter((d) => /\.tsx?$/.test(d)), "src/proxy.ts", "src/instrumentation.ts"],
      bundle: true,
      write: false,
      metafile: true,
      platform: "node",
      format: "esm",
      outdir: "unbenutzt",
      logLevel: "silent",
      packages: "external",
      loader: { ".css": "empty", ".woff2": "empty" },
    });
    geladen = Object.keys(r.metafile.inputs).map((p) => p.replaceAll("\\", "/"));
    for (const eingabe of Object.values(r.metafile.inputs)) for (const i of eingabe.imports) if (i.external) extern.add(i.path);
  }, 60_000);

  it("die Seiten laden ihre Dienste, aber nichts Gesperrtes", () => {
    expect(geladen).toContain("src/server/dienste/mieterportal-schaeden.ts");
    expect(geladen).toContain("src/server/dienste/interessentenportal.ts");
    expect(geladen.filter((p) => gesperrtWeil(p)).map((p) => `${gesperrtWeil(p)}: ${p}`), "Import trennen (kleine Datei ohne den gesperrten Teil), nicht die Sperre lockern").toEqual([]);
  });

  it("keine Pakete für KI, MCP, E-Mail und PDF-Satz", () => {
    expect([...extern]).toContain("sharp");
    expect([...extern].filter((p) => /^(@anthropic-ai|@modelcontextprotocol|nodemailer|pdfkit|unpdf|node:child_process|node:https?)/.test(p))).toEqual([]);
  });

  it("Server Actions kommen nur aus Anmeldung, Konto, Mieterbereich, Links für Interessenten und der Ansicht der Verwaltung", () => {
    expect(geladen.filter((p) => /\.tsx?$/.test(p) && /^\s*["']use server["']/m.test(readFileSync(p, "utf8"))).sort()).toEqual([
      "src/app/(auth)/abmelden.ts",
      "src/app/(auth)/anmelden/aktionen.ts",
      "src/app/(auth)/einladung/[token]/aktionen.ts",
      "src/app/(auth)/konto-aktionen.ts",
      "src/app/(oeffentlich)/angaben/[token]/aktionen.ts",
      "src/app/(oeffentlich)/ansicht/[token]/aktionen.ts",
      "src/app/mein/[mv]/schaeden/aktionen.ts",
      "src/app/mein/konto/aktionen.ts",
    ]);
  });
});
