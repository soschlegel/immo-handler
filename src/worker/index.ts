// Hintergrund-Worker: holt Jobs aus der Warteschlange (Tabelle Job) und führt sie aus.
// Beendet sich sauber bei SIGINT/SIGTERM: der laufende Job wird noch abgeschlossen.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Lokal die .env lesen (im Docker-Stack setzt Compose die Umgebung; dann fehlt die Datei).
try {
  process.loadEnvFile();
} catch {
  // keine .env
}

const BEREIT_DATEI = join(tmpdir(), "immo-worker-bereit");
const PAUSE_MS = 2000;

// Erst nach dem Laden der Umgebung importieren (DATABASE_URL, DATA_DIR).
const { db } = await import("@/server/db");
const { bearbeiteNaechstenJob } = await import("@/server/jobs/arbeiter");
const { registriereAlleJobArten } = await import("@/server/jobs/arten");

registriereAlleJobArten();

let laeuft = true;
let wecken: (() => void) | null = null;

function beenden(signal: string) {
  if (!laeuft) return;
  console.log(`Worker beendet sich (${signal}) …`);
  laeuft = false;
  wecken?.();
}

process.on("SIGINT", () => beenden("SIGINT"));
process.on("SIGTERM", () => beenden("SIGTERM"));

function pause(ms: number): Promise<void> {
  return new Promise((fertig) => {
    const t = setTimeout(fertig, ms);
    wecken = () => {
      clearTimeout(t);
      fertig();
    };
  });
}

console.log("Worker gestartet.");
writeFileSync(BEREIT_DATEI, new Date().toISOString());

while (laeuft) {
  try {
    const ergebnis = await bearbeiteNaechstenJob();
    if (ergebnis !== "leer") {
      console.log(`Job bearbeitet: ${ergebnis}`);
      continue;
    }
  } catch (fehler) {
    // z. B. Datenbank kurz nicht erreichbar: warten und weiter
    console.error("Worker-Durchgang fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
  }
  await pause(PAUSE_MS);
}

await db.$disconnect();
console.log("Worker beendet.");
process.exit(0);
