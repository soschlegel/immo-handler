// Baut den schlanken Eingang für Mieter und Interessenten (npm run build:eingang).
//
// Next kennt genau einen App-Ordner je Projekt. Statt Dateien umzubenennen oder zu verdoppeln, stellt dieses Skript im ignorierten
// Ordner .eingang/ ein eigenes Projekt zusammen: der gemeinsame Quelltext ohne alles, was eingang/inhalt.mjs sperrt, dazu eingang/app
// (eigene Startseite) und eingang/next.config.ts. Was dort nicht liegt, kann der Build nicht einbauen – zieht eine Seite für Mieter Code
// der Verwaltung herein, bricht er mit „Module not found“ ab. Danach prüft pruefen.mjs das Ergebnis.
//
// Ergebnis: .eingang/.next/standalone (vollständig, mit public und static), Start mit npm run start:eingang.
// Voraussetzung: erzeugter Prisma-Client (npm run build:eingang erledigt das vorher).

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gehoertInDenEingang } from "./inhalt.mjs";
import { pruefeBuild } from "./pruefen.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const ZIEL = join(REPO, ".eingang");
const loesche = (pfad) => rmSync(pfad, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });

function kopiereDateien(ordner) {
  for (const e of readdirSync(join(REPO, ordner), { withFileTypes: true })) {
    const pfad = `${ordner}/${e.name}`;
    if (e.isDirectory()) kopiereDateien(pfad);
    else if (gehoertInDenEingang(pfad)) {
      mkdirSync(join(ZIEL, ordner), { recursive: true });
      cpSync(join(REPO, pfad), join(ZIEL, pfad));
    }
  }
}

if (!existsSync(join(REPO, "src", "generated", "prisma"))) throw new Error("Der Prisma-Client fehlt (npx prisma generate).");

// Der Übersetzungs-Cache (.eingang/.next/cache) bleibt; alles andere entsteht jedes Mal neu.
for (const name of existsSync(ZIEL) ? readdirSync(ZIEL) : []) if (name !== ".next") loesche(join(ZIEL, name));
for (const name of existsSync(join(ZIEL, ".next")) ? readdirSync(join(ZIEL, ".next")) : []) if (name !== "cache") loesche(join(ZIEL, ".next", name));
kopiereDateien("src");
cpSync(join(REPO, "eingang", "app"), join(ZIEL, "src", "app"), { recursive: true });
cpSync(join(REPO, "eingang", "next.config.ts"), join(ZIEL, "next.config.ts"));
for (const name of ["public", "package.json", "tsconfig.json"]) cpSync(join(REPO, name), join(ZIEL, name), { recursive: true });

const bau = spawnSync(process.execPath, [join(REPO, "node_modules", "next", "dist", "bin", "next"), "build"], {
  cwd: ZIEL,
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production" },
});
if (bau.status !== 0) process.exit(bau.status ?? 1);

const app = join(ZIEL, ".next", "standalone", relative(REPO, ZIEL));
cpSync(join(ZIEL, ".next", "static"), join(app, ".next", "static"), { recursive: true });
cpSync(join(ZIEL, "public"), join(app, "public"), { recursive: true });

const maengel = pruefeBuild(ZIEL);
if (maengel.length) {
  console.error(`\nDer Eingang enthält, was er nicht enthalten darf (eingang/inhalt.mjs):\n${maengel.map((m) => `- ${m}`).join("\n")}`);
  process.exit(1);
}
console.log("\nEingang geprüft: Adressen wie in eingang/inhalt.mjs, kein Code der Verwaltung.");
