// Funktionsdoku als PDF für Außenstehende: legt Beispieldaten in die Entwicklungs-Datenbank (npm run beispieldaten),
// fotografiert die Seiten mit Playwright gegen einen eigenen Entwicklungsserver und setzt daraus das PDF.
// Aufruf: npm run doku [-- --nur-pdf]   (--nur-pdf: vorhandene Bilder aus doku/bilder verwenden)
// Ergebnis: doku/Immobilienverwaltung-Funktionen-<version>.pdf (Ordner doku/ ist ignoriert).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { macheBilder } from "./funktionsdoku/bilder.mjs";
import { schreibeInhalt } from "./funktionsdoku/inhalt.mjs";
import { neuesDokument } from "./funktionsdoku/pdf.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ausgabe = path.join(repo, "doku");
const bilder = path.join(ausgabe, "bilder");
const nurPdf = process.argv.includes("--nur-pdf");
const log = (s) => console.log(`ok       ${s}`);

function abbruch(meldung) {
  console.log(`FEHLER   ${meldung}`);
  process.exit(1);
}

process.loadEnvFile(path.join(repo, ".env"));
const { version } = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8"));
const stand = new Date().toLocaleDateString("de-DE", { month: "long", year: "numeric" });

if (!nurPdf) {
  const port = Number(process.env.PORT);
  if (!Number.isInteger(port) || port <= 0) abbruch("PORT fehlt in der .env.");
  // Beispieldaten (prüft selbst: nur Datenbank auf _dev); letzte Zeile der Ausgabe ist der Stand als JSON.
  const tsx = path.join(repo, "node_modules", "tsx", "dist", "cli.mjs");
  const r = spawnSync(process.execPath, [tsx, "scripts/beispieldaten.ts", "--json"], { cwd: repo, encoding: "utf8" });
  if (r.status !== 0) abbruch(`Beispieldaten: ${(r.stderr || r.stdout).trim()}`);
  const daten = JSON.parse(r.stdout.trim().split("\n").at(-1));
  log(daten.neu ? "Beispieldaten angelegt" : "Beispieldaten vorhanden");
  fs.rmSync(bilder, { recursive: true, force: true });
  try {
    await macheBilder({ repo, port, ziel: bilder, stand: daten, log });
  } catch (fehler) {
    abbruch(`Bilder: ${fehler instanceof Error ? fehler.message : String(fehler)}`);
  }
}

const ziel = path.join(ausgabe, `Immobilienverwaltung-Funktionen-${version}.pdf`);
try {
  const s = neuesDokument({ ziel, bilder, titel: "Immobilienverwaltung – Was die App kann" });
  schreibeInhalt(s, { version, stand });
  await s.ende();
} catch (fehler) {
  abbruch(`PDF: ${fehler instanceof Error ? fehler.message : String(fehler)}`);
}
log(`PDF ${path.relative(repo, ziel)}`);
process.exit(0);
