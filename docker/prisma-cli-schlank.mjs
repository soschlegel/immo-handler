// Nur im Image-Bau (Stufe prisma-cli): entfernt aus <ordner>/node_modules die Pakete, die die Prisma-CLI für
// `migrate deploy`, `migrate status` und `db execute` nicht braucht — die Oberfläche von Prisma Studio (React,
// Diagramme), `prisma dev` (lokale Datenbank mit PGlite) und die Treiber für MySQL und postgres.js, zusammen rund
// 140 MB. Behalten wird der Abhängigkeitsbaum von `prisma` und `dotenv` (prisma.config.ts) ohne diese Zweige.
// Die CLI lädt `@prisma/studio-core/data/*` und `@prisma/dev/internal/state` beim Start; diese Pakete bleiben
// deshalb mit den Abhängigkeiten, die dabei geladen werden (gemessen mit Prisma 7.10). Nach dem Aufräumen prüft der
// Image-Bau mit `prisma validate`, dass die CLI startet. Aufruf: node prisma-cli-schlank.mjs /opt/prisma
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const wurzel = process.argv[2];
if (!wurzel) throw new Error("Ordner fehlt.");
/** Pakete, die nie gebraucht werden (die CLI lädt sie nur bei Bedarf). */
const OHNE = new Set(["mysql2", "postgres"]);
/** Für diese Pakete nur die genannten Abhängigkeiten behalten (statt aller). */
const NUR = {
  "@prisma/studio-core": [],
  "@prisma/dev": ["get-port-please", "pathe", "proper-lockfile", "remeda", "std-env", "valibot", "zeptomatch"],
};
const behalten = new Set();

/** Paketordner so suchen, wie Node ihn von `von` aus auflöst (nach oben bis zur Wurzel). */
function finde(name, von) {
  for (let ordner = von; ; ordner = dirname(ordner)) {
    const kandidat = join(ordner, "node_modules", name);
    if (existsSync(join(kandidat, "package.json"))) return kandidat;
    if (ordner === wurzel || dirname(ordner) === ordner) return null;
  }
}

function besuche(paketOrdner) {
  if (behalten.has(paketOrdner)) return;
  behalten.add(paketOrdner);
  const p = JSON.parse(readFileSync(join(paketOrdner, "package.json"), "utf8"));
  const namen = NUR[p.name] ?? Object.keys({ ...p.dependencies, ...p.optionalDependencies, ...p.peerDependencies });
  for (const name of namen) {
    if (OHNE.has(name)) continue;
    const ziel = finde(name, paketOrdner);
    if (ziel) besuche(ziel);
  }
}

for (const name of ["prisma", "dotenv"]) {
  const ziel = finde(name, wurzel);
  if (!ziel) throw new Error(`${name} ist nicht installiert.`);
  besuche(ziel);
}

let entfernt = 0;
function raeumeAuf(nodeModules) {
  if (!existsSync(nodeModules)) return;
  for (const eintrag of readdirSync(nodeModules)) {
    if (eintrag.startsWith(".")) continue;
    const ordner = join(nodeModules, eintrag);
    const pakete = eintrag.startsWith("@") ? readdirSync(ordner).map((n) => join(ordner, n)) : [ordner];
    for (const paket of pakete) {
      if (behalten.has(paket)) raeumeAuf(join(paket, "node_modules"));
      else {
        rmSync(paket, { recursive: true, force: true });
        entfernt++;
      }
    }
  }
}
raeumeAuf(join(wurzel, "node_modules"));
console.log(`prisma-cli-schlank: ${behalten.size} Pakete behalten, ${entfernt} entfernt.`);
