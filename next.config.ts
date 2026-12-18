import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // AGENTS.md wird vom Eigentümer gepflegt; Next soll dort keine eigenen Blöcke einfügen.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Dokument-Upload über Server Actions: Dateien bis 25 MB plus Formularfelder.
    serverActions: { bodySizeLimit: "26mb" },
    proxyClientMaxBodySize: "26mb",
  },
  poweredByHeader: false,
  // Einladungslinks enthalten ein Token: Pfade unter /einladung/ nie ins Anfrage-Log schreiben.
  // Aufrufe von Server Actions nicht protokollieren (ihre Argumente enthalten z. B. Passwörter).
  logging: { incomingRequests: { ignore: [/^\/einladung\//] }, serverFunctions: false },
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
