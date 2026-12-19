#!/usr/bin/env node
// Skill ansehen: Entwicklungsserver (`npm run dev`) des aktuellen Worktrees
// oder Hauptrepos starten, über die Entwicklungs-Anmeldung anmelden, Seiten
// in drei Breiten fotografieren und den Server samt Kindprozessen beenden —
// auch bei Fehlern. Aufruf siehe SKILL.md.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Run, killTree, npmCommand, portInUse, readEnvFile, requireFrom, worktreeRoot } from "../_gemeinsam/ablauf.mjs";
import { checkPagePath, devPort, imageName, parseArgs } from "../_gemeinsam/logik.mjs";

const WIDTHS = [390, 900, 1440];
const OUT_DIR = ".agent-bilder";
const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));

function fail(/** @type {string} */ msg) {
  console.log(`FEHLER   ${msg}`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2), { flags: ["--dunkel"] });
if ("error" in args) fail(args.error ?? "");
const pages = args.positional;
const dark = args.flags.has("--dunkel");
if (pages.length === 0) fail("Aufruf: ansehen.mjs <pfad…> [--dunkel]");
for (const p of pages) if (!checkPagePath(p)) fail(`Ungültiger Seitenpfad ${p} (muss mit / beginnen).`);

const root = await worktreeRoot(process.cwd());
if (!existsSync(path.join(root, "node_modules"))) fail("node_modules fehlt — erst einrichten (npm ci).");
const dotenv = readEnvFile(path.join(root, ".env"));
const port = devPort(dotenv);
if (port === null) fail(`Kein gültiger Port (PORT oder AUTH_URL) in ${path.join(root, ".env")}.`);
if (await portInUse(/** @type {number} */ (port))) fail(`Port ${port} ist schon belegt — läuft noch ein Server dieses Worktrees?`);

// Playwright aus dem Worktree, sonst aus dem Checkout der Skills (Hauptrepo).
/** @type {typeof import("playwright")} */
let playwright;
try {
  playwright = requireFrom("playwright", [root, path.resolve(SELF_DIR, "..", "..", "..")]);
} catch {
  fail("Playwright fehlt — im Hauptrepo `npm ci` ausführen.");
}
const { chromium } = /** @type {typeof import("playwright")} */ (playwright);
if (!existsSync(chromium.executablePath())) fail("Chromium für Playwright fehlt — einmal `npx playwright install chromium` ausführen.");

const base = `http://localhost:${port}`;
const run = new Run(root, `ansehen ${pages.join(" ")}${dark ? " --dunkel" : ""}`);
const outDir = path.join(root, OUT_DIR);
mkdirSync(outDir, { recursive: true });

/** @type {import("node:child_process").ChildProcess | null} */
let server = null;
let stopped = false;
function stopServer() {
  if (stopped || !server) return;
  stopped = true;
  killTree(server.pid);
}
// Der Server darf den Lauf nie überleben: auch bei Abbruch und Ausnahmen.
process.on("exit", stopServer);
for (const sig of /** @type {const} */ (["SIGINT", "SIGTERM", "SIGHUP"])) {
  process.on(sig, () => {
    stopServer();
    process.exit(130);
  });
}

/** @type {string[]} */
const images = [];
/** @type {import("playwright").Browser | null} */
let browser = null;
try {
  const started = await run.task(`Server auf Port ${port}`, async () => {
    // Werte der .env ausdrücklich setzen: Variablen der aufrufenden Shell
    // (etwa DATABASE_URL) sollen nicht gewinnen.
    const env = { ...process.env, ...dotenv, NODE_ENV: "development", PORT: String(port) };
    const [node, npm] = npmCommand();
    const cmd = [...npm, "run", "dev", "--", "--port", String(port)];
    run.write(`\n--- Server: npm ${cmd.slice(1).join(" ")} (in ${root})\n`);
    const child = spawn(node, cmd, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
    server = child;
    let output = "";
    const onData = (/** @type {Buffer} */ d) => {
      run.write(d.toString("utf8"));
      output = (output + d.toString("utf8")).slice(-20_000);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    const deadline = Date.now() + 240_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`Server beendet (Exit ${child.exitCode}).\n${output}`);
      const ok = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(10_000) }).then(
        (r) => r.ok,
        () => false,
      );
      if (ok) return;
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error(`/api/health nach 240 s nicht erreichbar (Datenbank läuft?).\n${output}`);
  });
  if (!started.ok) throw new Error("abbruch");

  const login = await run.task("Entwicklungs-Anmeldung", async () => {
    // Deutsche Browser-Oberfläche: Datumsfelder zeigen dann TT.MM.JJJJ statt mm/dd/yyyy.
    browser = await chromium.launch({ args: ["--lang=de-DE"] });
    const ctx = await browser.newContext({ locale: "de-DE", timezoneId: "Europe/Berlin" });
    try {
      const page = await ctx.newPage();
      // Erster Aufruf im Entwicklungsmodus übersetzt die Seite erst — großzügige Fristen.
      page.setDefaultTimeout(180_000);
      await page.goto(`${base}/anmelden`);
      if (new URL(page.url()).pathname === "/anmelden") {
        const button = page.getByRole("button", { name: "Als Test-Admin anmelden" });
        if ((await button.count()) === 0) {
          throw new Error("Kein Knopf „Entwicklungs-Anmeldung“ — Datenbankname muss auf _dev enden, NODE_ENV nicht production.");
        }
        await button.click();
        await page.waitForURL((u) => u.pathname !== "/anmelden" || u.searchParams.has("fehler") || u.searchParams.has("error"));
      }
      if (new URL(page.url()).pathname === "/anmelden") throw new Error(`Anmeldung abgelehnt (${new URL(page.url()).search}).`);
      return await ctx.storageState();
    } finally {
      await ctx.close();
    }
  });
  if (!login.ok) throw new Error("abbruch");

  for (const p of pages) {
    await run.task(`Seite ${p}`, async () => {
      for (const width of WIDTHS) {
        const ctx = await /** @type {import("playwright").Browser} */ (browser).newContext({
          storageState: login.value,
          viewport: { width, height: 900 },
          colorScheme: dark ? "dark" : "light",
          locale: "de-DE",
          timezoneId: "Europe/Berlin",
        });
        try {
          const page = await ctx.newPage();
          page.setDefaultTimeout(180_000);
          const target = new URL(p, base);
          if (target.origin !== base) throw new Error(`Fremde Adresse ${p}`);
          const res = await page.goto(target.toString());
          await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
          // Das „N“ der Next-Entwicklerwerkzeuge verdeckt sonst Inhalt (gibt es nur in `next dev`).
          await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
          const file = path.join(outDir, imageName(p, width, dark));
          await page.screenshot({ path: file, fullPage: true });
          images.push(file);
          const status = res?.status() ?? 0;
          if (new URL(page.url()).pathname === "/anmelden") throw new Error(`${width}px: nicht angemeldet (auf /anmelden umgeleitet), Bild: ${file}`);
          if (status >= 400) throw new Error(`${width}px: HTTP ${status}, Bild: ${file}`);
        } finally {
          await ctx.close();
        }
      }
    });
  }
} catch (err) {
  if (!(err instanceof Error && err.message === "abbruch")) {
    run.failed = true;
    console.log(`FEHLER   ${err instanceof Error ? err.message : String(err)}`);
  }
} finally {
  if (browser) await /** @type {import("playwright").Browser} */ (browser).close().catch(() => {});
  await run.task("Server beenden", async () => {
    stopServer();
    for (let i = 0; i < 20 && (await portInUse(/** @type {number} */ (port))); i++) await new Promise((r) => setTimeout(r, 500));
    if (await portInUse(/** @type {number} */ (port))) throw new Error(`Port ${port} ist noch belegt.`);
  });
}

if (images.length > 0) console.log(`Bilder:\n${images.map((f) => `  ${f}`).join("\n")}`);
process.exit(run.failed ? 1 : 0);
