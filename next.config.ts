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
