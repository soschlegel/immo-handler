// Hintergrund-Worker. Paket 0: nur Platzhalter, der startet und wartet.
// Die Job-Schleife (Tabelle Job, FOR UPDATE SKIP LOCKED) folgt in Paket 2.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BEREIT_DATEI = join(tmpdir(), "immo-worker-bereit");

console.log("Worker gestartet (Platzhalter, noch keine Jobs).");
writeFileSync(BEREIT_DATEI, new Date().toISOString());

const warten = setInterval(() => {}, 60_000);

function beenden(signal: string) {
  console.log(`Worker beendet (${signal}).`);
  clearInterval(warten);
  process.exit(0);
}

process.on("SIGINT", () => beenden("SIGINT"));
process.on("SIGTERM", () => beenden("SIGTERM"));
