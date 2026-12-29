// Einstellungen des zweiten Builds „Eingang für Mieter und Interessenten“. eingang/bauen.mjs legt diese Datei in den Arbeitsordner
// .eingang/; deshalb zeigt „..“ hier wie dort auf das Repository.

import { resolve } from "node:path";
import type { NextConfig } from "next";
import basis from "../next.config";

const repo = resolve(process.cwd(), "..");

const nextConfig: NextConfig = {
  ...basis,
  // Fest eingebaut, nicht zur Laufzeit umstellbar (src/lib/mieter-eingang.ts).
  env: { ...basis.env, EINGANG: "oeffentlich" },
  // node_modules liegt im Repository, nicht im Arbeitsordner.
  outputFileTracingRoot: repo,
  turbopack: { ...basis.turbopack, root: repo },
  // Ohne die Schriften der vollen App (PDFs setzt dieser Eingang keine), aber mit allen Dateien der Bildverarbeitung: Next erkennt die
  // Bibliothek neben dem Node-Modul von sharp nicht auf jeder Plattform (Windows), und ohne sie lehnt die App jedes Foto ab.
  outputFileTracingIncludes: { "/**": ["../node_modules/@img/sharp-*/**/*"] },
  // Derselbe Quelltext ist mit dem vollen Stand schon geprüft; hier fehlen die Typen der Seiten, die es nicht gibt.
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
