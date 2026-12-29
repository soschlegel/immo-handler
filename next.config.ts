import { randomBytes } from "node:crypto";
import type { NextConfig } from "next";

// Kennung des Builds für den Cache-Namen des Service Workers (src/lib/pwa/service-worker.ts). Wird beim Bauen
// eingesetzt; jeder Build bekommt einen eigenen Cache, alte werden beim Aktivieren gelöscht.
const APP_BUILD_ID = process.env.APP_BUILD_ID || randomBytes(6).toString("hex");

// Nur für den Browser-Durchlauf (e2e/lauf.mjs): Mehrere Entwicklungsserver gleichzeitig brauchen je einen eigenen Ordner für
// den Bau und eine eigene tsconfig, weil next dev beide beschreibt. Wirkt nie beim Bauen oder in Produktion.
const durchlauf = process.env.NODE_ENV === "development" ? process.env.DURCHLAUF_GRUPPE : undefined;

const nextConfig: NextConfig = {
  ...(durchlauf ? { distDir: `.next/durchlauf/${durchlauf}`, typescript: { tsconfigPath: `.durchlauf/${durchlauf}.tsconfig.json` } } : {}),
  output: "standalone",
  // MIETER_IMAGE: Dies ist die volle App; das Mieter-Image hat eigene Einstellungen (mieter-image/next.config.ts).
  env: { APP_BUILD_ID, MIETER_IMAGE: "nein" },
  // AGENTS.md wird vom Eigentümer gepflegt; Next soll dort keine eigenen Blöcke einfügen.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Dokument-Upload über Server Actions: Dateien bis 25 MB plus Formularfelder.
    serverActions: { bodySizeLimit: "26mb" },
    proxyClientMaxBodySize: "26mb",
  },
  poweredByHeader: false,
  // PDF-Erzeugung (src/server/pdf): pdfkit lädt Teile zur Laufzeit relativ zu seinem Paketordner und bleibt deshalb
  // ungebündelt; die Schriftdateien liest der Server aus dem Repository und das Image braucht sie (Mietvertrag erzeugen).
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: { "/mietvertraege/*": ["./src/server/pdf/schriften/*"] },
  // Einladungslinks enthalten ein Token: Pfade unter /einladung/ (Mieter) und /angaben/ (Interessenten) und /ansicht/ (Verwaltung) nie ins Anfrage-Log schreiben.
  // Aufrufe von Server Actions nicht protokollieren (ihre Argumente enthalten z. B. Passwörter).
  logging: { incomingRequests: { ignore: [/^\/einladung\//, /^\/angaben\//, /^\/ansicht\//] }, serverFunctions: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
