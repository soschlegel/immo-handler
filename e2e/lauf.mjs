// Browser-Durchlauf (npm run test:browser): lässt die Gruppen aus e2e/<gruppe>.spec.ts gleichzeitig laufen, jede gegen
// eine eigene Datenbank, ein eigenes Datenverzeichnis und einen eigenen Entwicklungsserver.
//
//   npm run test:browser                                 alle Gruppen
//   npm run test:browser -- fotos konto                  nur diese Gruppen, in dieser Reihenfolge
//   npm run test:browser -- --schritt "Kaution in Raten" nur diese Schritte samt den Schritten, auf denen sie aufbauen
//   npm run test:browser -- fotos -- --headed            alles nach dem zweiten „--“ geht an Playwright
//   npm run test:browser -- browser -- --project=webkit  die Gruppe „browser“ nur in einem Browser (sonst in allen dreien)
//
// Ablauf: Reste eines abgebrochenen Laufs beseitigen, Vorlage <stamm>_lauf_vorlage_dev anlegen und migrieren, Grunddaten
// über die Dienste eintragen (e2e/grunddaten.ts), je Gruppe eine Kopie (CREATE DATABASE … TEMPLATE), Server, Playwright.
// Die Gruppe „mieter“ läuft gegen den fertigen Build des Mieter-Images (mieter-image/), den der Lauf vorher baut.
// Danach alles weg bis auf die Mitschnitte in .durchlauf/. Die Datenbank aus DATABASE_URL (Name auf _dev) bleibt unberührt;
// sie gibt nur Zugang und Namen vor. Der Benutzer braucht CREATEDB.
//
// Umgebung: DURCHLAUF_PARALLEL (gleichzeitige Gruppen), DURCHLAUF_PORT (erster Port; sonst PORT + 1).

import { spawn, execFileSync } from "node:child_process";
import { cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { availableParallelism, freemem } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { browserFuer, datenbankFuer, gehoertZumLauf, gleichzeitig, gleichzeitigeAbfrage, gruppenAus, leseAufruf, stammAus, waehleSchritte } from "./lauf-logik.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const ORDNER = join(REPO, ".durchlauf");
const WINDOWS = process.platform === "win32";
const NEXT = join(REPO, "node_modules", "next", "dist", "bin", "next");
/** Diese Gruppe prüft das Anlegen selbst und beginnt wie eine neue Installation: leere Datenbank ohne Grunddaten. */
const OHNE_GRUNDDATEN = new Set(["anlegen"]);
/** Diese Gruppe läuft gegen den fertigen Build des Mieter-Images (npm run build:mieter) statt gegen den Entwicklungsserver. */
const GEGEN_MIETER_IMAGE = new Set(["mieter"]);
const MIETER_IMAGE_SERVER = join(REPO, ".mieter-image", ".next", "standalone", ".mieter-image", "server.js");
/**
 * Mehr bekommt der Server des Mieter-Images nicht mit – der Durchlauf belegt damit auch, dass diese Variablen reichen (docs/betrieb/mieter-image.md):
 * eigenes AUTH_SECRET, eingeschränkte Datenbank-Rolle, eigener Datenordner, nichts von der Verwaltung. Daneben läuft in dieser Gruppe die Verwaltung mit gesetzter
 * Mieter-Adresse, auf „localhost“; das Mieter-Image läuft auf 127.0.0.1, weil Cookies keine Ports unterscheiden.
 */
const MIETER_IMAGE_VARIABLEN = ["DATABASE_URL", "AUTH_SECRET", "AUTH_URL", "DATA_DIR", "PORT", "PATH", "Path", "SystemRoot", "TEMP", "TMP"];
const MIETER_GEHEIMNIS = "nur-fuer-den-durchlauf-eigenes-geheimnis-der-mieter";
const MIETER_DB_PASSWORT = "nur-fuer-den-durchlauf-datenbank";
/** Rolle der Datenbank einer Gruppe; verschwindet mit ihr. */
const rolleZu = (datenbank) => `${datenbank}_mieter`;
const START_FRIST_MS = 240_000;
/** Dienst „mieter-dateien“ des Stacks: trennt auch im Durchlauf die Dateien des Mieter-Images von der Ablage der Verwaltung. */
const MIETER_DATEIEN = join(REPO, "src", "worker", "mieter-dateien.ts");

const alleGruppen = gruppenAus(readdirSync(join(REPO, "e2e")));
if (process.argv.includes("--liste")) {
  console.log(JSON.stringify(alleGruppen));
  process.exit(0);
}
// Für den Workflow: Welche Browser braucht diese Gruppe? Ausgabe als Argumente für „npx playwright install“.
const browserFrage = process.argv.indexOf("--browser");
if (browserFrage > 0) {
  const [gruppe] = leseAufruf(process.argv.slice(browserFrage + 1, browserFrage + 2), alleGruppen).gruppen;
  console.log(browserFuer(gruppe).join(" "));
  process.exit(0);
}

process.chdir(REPO);
if (existsSync(".env")) process.loadEnvFile();

/** Laufende Kindprozesse, damit auch ein Abbruch keine Server zurücklässt. */
const kinder = new Set();
let abgebrochen = false;

function beende(pid) {
  try {
    if (WINDOWS) execFileSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-pid, "SIGKILL");
  } catch {
    // schon beendet
  }
}

/** Startet ein Node-Programm ohne Shell; die Ausgabe geht vollständig in `datei`, je Zeile auch an `zeile`. */
function starte(argumente, { env, datei, zeile }) {
  const kind = spawn(process.execPath, argumente, { cwd: REPO, env, stdio: ["ignore", "pipe", "pipe"], detached: !WINDOWS, windowsHide: true });
  kinder.add(kind);
  const strom = createWriteStream(datei, { flags: "a" });
  for (const quelle of [kind.stdout, kind.stderr]) createInterface({ input: quelle }).on("line", (z) => (strom.write(`${z}\n`), zeile?.(z)));
  const ende = new Promise((fertig) => {
    const schluss = (code) => {
      kinder.delete(kind);
      strom.end(() => fertig(code ?? 1));
    };
    kind.once("error", (e) => (strom.write(`${e.message}\n`), schluss(1)));
    kind.once("close", schluss);
  });
  return { kind, ende };
}

async function fuehreAus(name, argumente, env) {
  if (abgebrochen) throw new Error("abgebrochen");
  const datei = join(ORDNER, "vorbereitung.log");
  if ((await starte(argumente, { env, datei }).ende) !== 0) throw new Error(`${name} ist fehlgeschlagen:\n${readFileSync(datei, "utf8").slice(-3000)}`);
}

function befehlszeile(pid) {
  try {
    return WINDOWS
      ? execFileSync("powershell", ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${Number(pid)}').CommandLine`], { encoding: "utf8" })
      : execFileSync("ps", ["-o", "args=", "-p", String(Number(pid))], { encoding: "utf8" });
  } catch {
    return "";
  }
}

/** Beendet Server eines abgebrochenen Laufs: nur Prozesse aus der Merkdatei, die noch der Server dieses Ordners sind. */
function raeumeServerWeg() {
  if (!existsSync(ORDNER)) return;
  for (const datei of readdirSync(ORDNER).filter((d) => d.endsWith(".pid"))) {
    const pid = Number(readFileSync(join(ORDNER, datei), "utf8"));
    const befehl = pid ? befehlszeile(pid) : "";
    if (befehl.includes(NEXT) || befehl.includes(MIETER_IMAGE_SERVER) || befehl.includes(MIETER_DATEIEN)) {
      console.log(`Beende den Server eines abgebrochenen Laufs (Prozess ${pid}).`);
      beende(pid);
    }
    rmSync(join(ORDNER, datei));
  }
}

function loescheOrdner(pfad) {
  // Windows gibt Dateien eines eben beendeten Servers erst nach kurzer Zeit frei.
  rmSync(pfad, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}

const portFrei = (port) =>
  new Promise((fertig) => {
    const probe = createServer();
    probe.once("error", () => fertig(false));
    probe.listen(port, () => probe.close(() => fertig(true)));
  });

async function warteAufServer(port, server, rechner = "localhost") {
  let beendet = false;
  void server.ende.then(() => (beendet = true));
  for (const bis = Date.now() + START_FRIST_MS; Date.now() < bis && !beendet && !abgebrochen; await new Promise((r) => setTimeout(r, 300))) {
    const antwort = await fetch(`http://${rechner}:${port}/api/health`, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (antwort?.ok) return;
  }
  throw new Error(beendet ? "Der Server ist beim Start ausgestiegen." : "Der Server wurde nicht rechtzeitig bereit.");
}

const dauer = (ms) => {
  const sekunden = Math.round(ms / 1000);
  return `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, "0")} min`;
};

async function haupt() {
  const aufruf = leseAufruf(process.argv.slice(2), alleGruppen);
  const stamm = stammAus(process.env.DATABASE_URL);
  const beginn = Date.now();
  const mitDatenbank = (name) => Object.assign(new URL(process.env.DATABASE_URL), { pathname: `/${name}` }).toString();
  const vorlage = datenbankFuer(stamm, "vorlage");
  const kennung = Date.now().toString(29).replace(/./g, (z) => "0123456789bcfghjklmnpqrstvwxz"[parseInt(z, 29)]);
  // Feste APP_BUILD_ID: next.config.ts würfelt sie sonst bei jedem Start neu, und der Übersetzungs-Cache wäre wertlos.
  const umgebung = { ...process.env, NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", APP_BUILD_ID: "durchlauf", DURCHLAUF_KENNUNG: kennung };

  let zeilen = null;
  if (aufruf.schritte.length) {
    // Ohne Server: Playwright liest nur die Testdateien.
    const roh = execFileSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", "--list", "--reporter=json"], { env: umgebung, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    zeilen = waehleSchritte(JSON.parse(roh.slice(roh.indexOf("{"))), aufruf.schritte);
    aufruf.gruppen = aufruf.gruppen.filter((g) => zeilen.has(g));
    if (!aufruf.gruppen.length) throw new Error("In den genannten Gruppen gibt es diesen Schritt nicht.");
  }

  // Erst hier: „--liste“ muss im Workflow ohne installierte Abhängigkeiten laufen.
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: mitDatenbank("postgres") });
  await db.connect();
  // Die Sperre gehört zur Verbindung: Bricht ein Lauf ab, ist sie frei.
  if (!(await db.query("SELECT pg_try_advisory_lock(hashtext($1)) AS frei", [`durchlauf:${stamm}`])).rows[0].frei) {
    await db.end();
    throw new Error(`Gegen ${stamm}_dev läuft schon ein Browser-Durchlauf.`);
  }
  const loescheDatenbanken = async (nur) => {
    const { rows } = await db.query("SELECT datname FROM pg_database");
    for (const { datname } of rows) if (gehoertZumLauf(stamm, datname) && (!nur || nur === datname)) {
      await db.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
      await db.query(`DROP ROLE IF EXISTS "${rolleZu(datname)}"`);
    }
  };
  const kopiere = async (von, nach) => {
    await db.query(`CREATE DATABASE "${nach}"${von ? ` TEMPLATE "${von}"` : ""}`);
    // Wegwerf-Datenbank: nicht bei jedem Commit auf die Festplatte warten
    await db.query(`ALTER DATABASE "${nach}" SET synchronous_commit = off`);
  };

  // next dev trägt den Ordner seiner erzeugten Typen in next-env.d.ts ein; nachher steht dort wieder der vorherige.
  const typen = join(REPO, "next-env.d.ts");
  const typenVorher = existsSync(typen) ? readFileSync(typen) : null;
  const ergebnisse = [];
  try {
    raeumeServerWeg();
    await loescheDatenbanken();
    loescheOrdner(ORDNER);
    mkdirSync(join(ORDNER, "daten"), { recursive: true });

    const ersterPort = Number(process.env.DURCHLAUF_PORT || Number(process.env.PORT || 3000) + 1);
    const ports = new Map(aufruf.gruppen.map((g, i) => [g, ersterPort + i]));
    const verwaltungsPort = ersterPort + aufruf.gruppen.length;
    for (const port of [...ports.values(), ...(aufruf.gruppen.some((g) => GEGEN_MIETER_IMAGE.has(g)) ? [verwaltungsPort] : [])]) if (!(await portFrei(port))) throw new Error(`Port ${port} ist belegt. Den Prozess dort beenden oder mit DURCHLAUF_PORT einen anderen ersten Port wählen.`);

    await kopiere(null, vorlage);
    const vorlageUmgebung = { ...umgebung, DATABASE_URL: mitDatenbank(vorlage), DATA_DIR: join(ORDNER, "daten", "vorlage") };
    await fuehreAus("prisma migrate deploy", ["node_modules/prisma/build/index.js", "migrate", "deploy"], vorlageUmgebung);
    await fuehreAus("Zertifikat des SMTP-Servers", ["node_modules/tsx/dist/cli.mjs", "e2e/smtp-zertifikat.ts"], vorlageUmgebung);
    for (const g of aufruf.gruppen.filter((x) => OHNE_GRUNDDATEN.has(x))) await kopiere(vorlage, datenbankFuer(stamm, g));
    const mitGrunddaten = aufruf.gruppen.filter((x) => !OHNE_GRUNDDATEN.has(x));
    let grundlage = "";
    if (mitGrunddaten.length) {
      const datei = join(ORDNER, "grundlage.json");
      await fuehreAus("Grunddaten anlegen", ["node_modules/tsx/dist/cli.mjs", "e2e/grunddaten.ts", datei], vorlageUmgebung);
      grundlage = readFileSync(datei, "utf8");
      for (const g of mitGrunddaten) {
        await kopiere(vorlage, datenbankFuer(stamm, g));
        cpSync(join(ORDNER, "daten", "vorlage"), join(ORDNER, "daten", g), { recursive: true });
      }
    }
    await loescheDatenbanken(vorlage);
    if (aufruf.gruppen.some((g) => GEGEN_MIETER_IMAGE.has(g))) await fuehreAus("Mieter-Image bauen", ["mieter-image/bauen.mjs"], { ...umgebung, NODE_ENV: "production" });

    const anzahl = gleichzeitig(process.env.DURCHLAUF_PARALLEL, { kerne: availableParallelism(), freieGb: freemem() / 1024 ** 3, gruppen: aufruf.gruppen.length });
    console.log(`${aufruf.gruppen.length} Gruppe(n), ${anzahl} gleichzeitig: ${aufruf.gruppen.join(", ")} (Vorbereitung ${dauer(Date.now() - beginn)})`);

    const fahre = async (g) => {
      const start = Date.now();
      const port = ports.get(g);
      // next.config.ts gibt jedem Server einen eigenen Bau-Ordner (.next/durchlauf/<gruppe>). next dev trägt ihn in die
      // tsconfig ein; mit einer eigenen bleibt die im Repository unverändert.
      writeFileSync(join(ORDNER, `${g}.tsconfig.json`), JSON.stringify({ extends: "../tsconfig.json", include: [] }));
      const env = {
        ...umgebung,
        DATABASE_URL: mitDatenbank(datenbankFuer(stamm, g)),
        DATA_DIR: join(ORDNER, "daten", g),
        PORT: String(port),
        AUTH_URL: `http://localhost:${port}`,
        NODE_EXTRA_CA_CERTS: join(REPO, "node_modules", ".cache", "immo-test-smtp", "cert.pem"),
        DURCHLAUF_GRUPPE: g,
        DURCHLAUF_GRUNDLAGE: OHNE_GRUNDDATEN.has(g) ? "" : grundlage,
      };
      const gegenImage = GEGEN_MIETER_IMAGE.has(g);
      const server = [];
      const pidDateien = [];
      const merke = (name, s) => {
        server.push(s);
        pidDateien.push(join(ORDNER, `${name}.pid`));
        writeFileSync(pidDateien.at(-1), String(s.kind.pid));
        return s;
      };
      if (gegenImage) {
        const db = datenbankFuer(stamm, g);
        Object.assign(env, { DURCHLAUF_BASIS: `http://127.0.0.1:${port}`, DURCHLAUF_VERWALTUNG: `http://localhost:${verwaltungsPort}`, AUTH_URL: `http://localhost:${verwaltungsPort}`, MIETER_DB_NUTZER: rolleZu(db), MIETER_DB_PASSWORT });
        const datei = join(ORDNER, `${g}.daten.json`);
        await fuehreAus("Daten des Mieter-Images anlegen", ["node_modules/tsx/dist/cli.mjs", "e2e/mieter-daten.ts", datei], env);
        env.DURCHLAUF_MIETER = readFileSync(datei, "utf8");
      }
      // --trace-deprecation: Warnungen von Node stehen mit dem Aufrufweg im Mitschnitt (siehe gleichzeitigeAbfrage).
      const NODE_OPTIONS = [process.env.NODE_OPTIONS, "--trace-deprecation"].filter(Boolean).join(" ");
      const next = (name, p, zusatz = {}) => merke(name, starte([NEXT, "dev", "--port", String(p)], { env: { ...env, NODE_OPTIONS, ...zusatz }, datei: join(ORDNER, `${name}.server.log`) }));
      let code = 1;
      try {
        if (gegenImage) {
          // Eigene Ordner wie im Stack; der Dienst mieter-dateien übernimmt Uploads und füllt die Freigabe.
          const mieterDaten = join(ORDNER, "daten", `${g}-mieter`);
          let abgeglichen;
          const erster = new Promise((fertig) => (abgeglichen = fertig));
          const dateien = merke(
            `${g}-dateien`,
            starte(["node_modules/tsx/dist/cli.mjs", MIETER_DATEIEN], { env: { ...env, MIETER_DATA_DIR: mieterDaten }, datei: join(ORDNER, `${g}-dateien.server.log`), zeile: (z) => z.includes("Mieter-Dateien bereit") && abgeglichen(true) }),
          );
          if (!(await Promise.race([erster, dateien.ende.then(() => false)]))) throw new Error("Der Dienst mieter-dateien ist beim Start ausgestiegen.");
          const url = Object.assign(new URL(env.DATABASE_URL), { username: env.MIETER_DB_NUTZER, password: MIETER_DB_PASSWORT }).toString();
          const eigene = { ...Object.fromEntries(MIETER_IMAGE_VARIABLEN.filter((v) => env[v]).map((v) => [v, env[v]])), DATABASE_URL: url, AUTH_SECRET: MIETER_GEHEIMNIS, AUTH_URL: env.DURCHLAUF_BASIS, DATA_DIR: mieterDaten };
          const image = merke(g, starte([MIETER_IMAGE_SERVER], { env: { ...eigene, NODE_ENV: "production", HOSTNAME: "127.0.0.1" }, datei: join(ORDNER, `${g}.server.log`) }));
          await warteAufServer(port, image, "127.0.0.1");
          const name = `${g}-verwaltung`;
          writeFileSync(join(ORDNER, `${name}.tsconfig.json`), JSON.stringify({ extends: "../tsconfig.json", include: [] }));
          await warteAufServer(verwaltungsPort, next(name, verwaltungsPort, { DURCHLAUF_GRUPPE: name, PORT: String(verwaltungsPort), MIETER_URL: env.DURCHLAUF_BASIS }));
        } else await warteAufServer(port, next(g, port));
        const ziele = zeilen ? zeilen.get(g).map((z) => `e2e/${g}.spec.ts:${z}`) : [`e2e/${g}.spec.ts`];
        const lauf = starte(["node_modules/@playwright/test/cli.js", "test", ...ziele, ...aufruf.weiter], {
          env,
          datei: join(ORDNER, `${g}.log`),
          zeile: (z) => z.trim() && console.log(aufruf.gruppen.length > 1 ? `[${g}] ${z.trim()}` : z),
        });
        code = await lauf.ende;
      } catch (fehler) {
        console.error(`[${g}] ${fehler.message}\n${readFileSync(join(ORDNER, `${g}.server.log`), "utf8").slice(-2000)}`);
      } finally {
        for (const s of server) {
          beende(s.kind.pid);
          await s.ende;
        }
        for (const d of pidDateien) rmSync(d, { force: true });
      }
      for (const datei of readdirSync(ORDNER).filter((d) => d.endsWith(".server.log") && (d.startsWith(`${g}.`) || d.startsWith(`${g}-`)))) {
        const meldung = gleichzeitigeAbfrage(readFileSync(join(ORDNER, datei), "utf8"));
        if (!meldung) continue;
        console.error(`[${g}] ${meldung}\nMitschnitt: .durchlauf/${datei}`);
        code = 1;
      }
      ergebnisse.push({ g, code, ms: Date.now() - start });
      if (abgebrochen) return;
      await loescheDatenbanken(datenbankFuer(stamm, g));
      loescheOrdner(join(ORDNER, "daten", g));
      loescheOrdner(join(ORDNER, "daten", `${g}-mieter`));
    };
    const warteschlange = [...aufruf.gruppen];
    await Promise.all(
      Array.from({ length: anzahl }, async () => {
        for (let g = warteschlange.shift(); g && !abgebrochen; g = warteschlange.shift()) await fahre(g);
      }),
    );
  } finally {
    for (const kind of kinder) beende(kind.pid);
    await loescheDatenbanken();
    await db.end();
    loescheOrdner(join(ORDNER, "daten"));
    if (typenVorher) writeFileSync(typen, typenVorher);
  }

  console.log("");
  for (const e of ergebnisse) console.log(`${e.code === 0 ? "grün " : "FEHLER"} ${e.g.padEnd(16)} ${dauer(e.ms)}${e.code === 0 ? "" : `  Mitschnitt: .durchlauf/${e.g}.log, Spuren: test-results/${e.g}`}`);
  const gut = !abgebrochen && ergebnisse.length === aufruf.gruppen.length && ergebnisse.every((e) => e.code === 0);
  console.log(`${gut ? "Alles grün" : abgebrochen ? "Abgebrochen" : "Nicht grün"} nach ${dauer(Date.now() - beginn)}.`);
  return gut ? 0 : 1;
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
  process.on(signal, () => {
    if (abgebrochen) process.exit(130);
    abgebrochen = true;
    console.error("Abbruch: räume Server und Datenbanken weg …");
    for (const kind of kinder) beende(kind.pid);
  });
}

haupt().then(
  (code) => process.exit(code),
  (fehler) => {
    console.error(fehler.message);
    process.exit(1);
  },
);
