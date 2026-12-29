// Dienst „mieter-dateien“ (Paket „ablage“): der einzige Prozess, der die Ablage der Verwaltung und die Ordner des Mieter-Images sieht. Übernimmt
// Uploads und hält den Freigabe-Ordner aktuell (src/server/mieter-ablage/). Eigener Prozess neben dem Worker, damit ohne Mieter-Image nichts davon
// läuft, kein Ordner dazukommt und eine lange Texterkennung die Mieter nicht warten lässt.
//
// Braucht nur DATABASE_URL, DATA_DIR (Ablage der Verwaltung) und MIETER_DATA_DIR (mit freigabe/ und eingang/), kein Geheimnis.

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

try {
  process.loadEnvFile();
} catch {
  // keine .env (Docker-Stack)
}

/** Nach jedem gelungenen Durchgang neu geschrieben; der Healthcheck prüft das Alter. */
const BEREIT_DATEI = join(tmpdir(), "immo-mieter-dateien-bereit");
const PAUSE_MS = 2000;
/** Ohne Anstoß: für Änderungen durch den Kalender und als Netz. */
const SPAETESTENS_MS = 60_000;

const { legeMieterOrdnerAn, mieterDatenOrdner } = await import("@/server/mieter-ablage/ordner");
const wurzel = mieterDatenOrdner();
if (!wurzel || !process.env.DATABASE_URL) {
  console.error("\nStart abgebrochen: DATABASE_URL oder MIETER_DATA_DIR ist nicht gesetzt.\n");
  process.exit(1);
}

const { db } = await import("@/server/db");
const { gleicheMieterDateienAb, macheAnstoss } = await import("@/server/mieter-ablage/durchgang");

let laeuft = true;
let wecken: (() => void) | null = null;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    laeuft = false;
    wecken?.();
  });
}
const pause = () =>
  new Promise<void>((fertig) => {
    const t = setTimeout(fertig, PAUSE_MS);
    wecken = () => (clearTimeout(t), fertig());
  });

await legeMieterOrdnerAn(wurzel);
const anstoss = macheAnstoss();
let faellig = true;
let zuletzt = 0;
let bereit = false;
let fehlendZuletzt = 0;

while (laeuft) {
  try {
    if ((await anstoss()) || Date.now() - zuletzt >= SPAETESTENS_MS) faellig = true;
    if (faellig) {
      const e = await gleicheMieterDateienAb(wurzel);
      faellig = false;
      zuletzt = Date.now();
      writeFileSync(BEREIT_DATEI, new Date().toISOString());
      if (e.uebernommen + e.neu + e.entfernt > 0) console.log(`Mieter-Dateien: ${e.uebernommen} Uploads übernommen, ${e.neu} freigegeben, ${e.entfernt} zurückgenommen.`);
      if (e.fehlend !== fehlendZuletzt && e.fehlend > 0) console.error(`Mieter-Dateien: ${e.fehlend} freigegebene Dateien fehlen in der Ablage.`);
      fehlendZuletzt = e.fehlend;
      if (!bereit) console.log("Mieter-Dateien bereit.");
      bereit = true;
    }
  } catch (fehler) {
    // z. B. Datenbank kurz nicht erreichbar: `faellig` bleibt gesetzt, der nächste Durchgang holt es nach
    faellig = true;
    console.error("Mieter-Dateien: Durchgang fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
  }
  if (laeuft) await pause();
}

await db.$disconnect();
process.exit(0);
