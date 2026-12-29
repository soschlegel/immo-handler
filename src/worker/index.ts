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
/** Wie oft geprüft wird, ob ein Gmail-Abruf fällig ist (der Abruf selbst alle 15 Minuten je Verbindung). */
const PLANEN_MS = 60_000;
/** Wie oft bei leerer Warteschlange vorgemerkte Texterkennungen (Nachlauf) nachgelegt werden. */
const OCR_PLANEN_MS = 10_000;

// Dieselbe Startprüfung wie die App: ohne ADMIN_EMAILS, AUTH_SECRET oder DATABASE_URL mit klarer Meldung beenden.
const { pruefeUmgebungBeimStart } = await import("@/server/umgebung");
try {
  pruefeUmgebungBeimStart();
} catch (fehler) {
  console.error(`\nStart abgebrochen: ${(fehler as Error).message}\n`);
  process.exit(1);
}

// Erst nach dem Laden der Umgebung importieren (DATABASE_URL, DATA_DIR).
const { db } = await import("@/server/db");
const { bearbeiteNaechstenJob } = await import("@/server/jobs/arbeiter");
const { registriereAlleJobArten } = await import("@/server/jobs/arten");
const { planeGmailAbrufe } = await import("@/server/jobs/arten/gmail");
const { planeEingangAufraeumen } = await import("@/server/jobs/arten/eingang");
const { planeTexterkennung } = await import("@/server/jobs/arten/texterkennung");
const { planeWartung } = await import("@/server/jobs/arten/wartung");
const { fuehreAlleMietenNach } = await import("@/server/dienste/mietstufen");
const { gleicheAlteKontakteAb } = await import("@/server/kontakte/zuordnung");
const { planeErinnerungen } = await import("@/server/jobs/arten/erinnerungen");
const { sendeMieterMitteilungen } = await import("@/server/erinnerungen/mieter-lauf");
const { fuehreMieterImageAngabenNach } = await import("@/server/mieter-image-angaben-nachfuehren");
const { raeumeEinladungenAuf } = await import("@/server/dienste/mieter-zugang");
const { raeumeAnmeldeversucheAuf } = await import("@/server/wartung/anmeldeversuche");
const { richteMieterRolleBeimStartEin } = await import("@/server/mieter-rolle/einrichten");

registriereAlleJobArten();
// Vor „bereit“: Das Mieter-Image startet im Stack erst danach (docker-compose.yml).
await richteMieterRolleBeimStartEin();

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

let geplantAm = 0;
let ocrGeplantAm = 0;

while (laeuft) {
  if (Date.now() - geplantAm >= PLANEN_MS) {
    geplantAm = Date.now();
    try {
      const n = await planeGmailAbrufe();
      if (n > 0) console.log(`Gmail-Abruf eingeplant (${n}).`);
    } catch (fehler) {
      console.error("Gmail-Abruf einplanen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Einmal am Tag: Einträge im Eingang, die älter als 30 Tage sind, entfernen.
      if (await planeEingangAufraeumen()) console.log("Eingang aufräumen eingeplant.");
    } catch (fehler) {
      console.error("Eingang aufräumen einplanen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Einmal am Tag: alte Jobs löschen, Ablage mit der Datenbank abgleichen (Paket „pflege3“).
      if (await planeWartung()) console.log("Wartung eingeplant.");
    } catch (fehler) {
      console.error("Wartung einplanen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Paket „mietkonto“: Mietstufen, die heute beginnen, in die Felder des Mietverhältnisses übernehmen.
      const n = await fuehreAlleMietenNach();
      if (n > 0) console.log(`Miete nachgeführt (${n}).`);
    } catch (fehler) {
      console.error("Miete nachführen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Paket „kontakte“: Kontakte übernehmen, die die Fassung davor während eines Ausrollens angelegt oder geändert hat.
      const n = await gleicheAlteKontakteAb();
      if (n > 0) console.log(`Zuordnung alter Kontakte übernommen (${n}).`);
    } catch (fehler) {
      console.error("Zuordnung alter Kontakte fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Paket „erinnerungen“: alle 15 Minuten Hinweise abgleichen und Mitteilungen senden (eigener Job).
      await planeErinnerungen();
    } catch (fehler) {
      console.error("Erinnerungen einplanen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Paket „mieteradresse“: was das Mieter-Image aus den Einstellungen wissen muss, und Links, die es nicht selbst prüfen kann.
      await fuehreMieterImageAngabenNach();
      const n = await raeumeEinladungenAuf();
      if (n > 0) console.log(`Unzulässige Einladungslinks gelöscht (${n}).`);
    } catch (fehler) {
      console.error("Angaben für das Mieter-Image nachführen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Paket „luecken2“: abgelaufene Zähler für Anmeldeversuche.
      await raeumeAnmeldeversucheAuf();
    } catch (fehler) {
      console.error("Zähler für Anmeldeversuche aufräumen fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
    try {
      // Paket „nacharbeit7“: Mieter, die es eingeschaltet haben, über Neues zu ihrer Schadensmeldung benachrichtigen.
      const n = await sendeMieterMitteilungen();
      if (n > 0) console.log(`Mitteilungen an Mieter gesendet (${n}).`);
    } catch (fehler) {
      console.error("Mitteilungen an Mieter fehlgeschlagen:", fehler instanceof Error ? fehler.message : fehler);
    }
  }
  try {
    const ergebnis = await bearbeiteNaechstenJob();
    if (ergebnis !== "leer") {
      console.log(`Job bearbeitet: ${ergebnis}`);
      continue;
    }
    // Nachlauf der Texterkennung gestaffelt: nur nachlegen, wenn sonst nichts zu tun ist.
    if (Date.now() - ocrGeplantAm >= OCR_PLANEN_MS) {
      ocrGeplantAm = Date.now();
      if ((await planeTexterkennung()) > 0) continue;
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
