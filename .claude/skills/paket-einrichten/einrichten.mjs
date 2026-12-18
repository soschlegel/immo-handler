#!/usr/bin/env node
// Skill paket-einrichten: Worktree ..\<repo>-<paket> mit Branch paket/<paket>
// von origin/aufbau (sonst lokalem aufbau), eigene .env (Datenbanken, Port,
// Dateiablage), Abhängigkeiten, Prisma-Client, Migrationen auf
// immo_<paket>_dev und immo_<paket>_test, Chromium für „ansehen“.
// Aufruf siehe SKILL.md.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Run, git, listDatabases, listWorktrees, mainRepoRoot, npmCommand, portInUse, readEnvFile, refExists, withAdminDb, worktreeRoot } from "../_gemeinsam/ablauf.mjs";
import { baseRef, buildPackageEnv, checkPackageName, checkPort, packageDatabaseName, parseArgs, parseEnv, portCandidates, worktreePathFor } from "../_gemeinsam/logik.mjs";

const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));

function fail(/** @type {string} */ msg) {
  console.log(`FEHLER   ${msg}`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2), { options: ["--port"] });
if ("error" in args) fail(args.error ?? "");
if (args.positional.length !== 1) fail("Aufruf: einrichten.mjs <paket> [--port N]");
const name = checkPackageName(args.positional[0]);
if (!name.ok) fail(name.error);
const paket = name.name;
/** @type {number | null} */
let port = null;
if (args.options["--port"] !== undefined) {
  port = checkPort(args.options["--port"]);
  if (port === null) fail(`Ungültiger Port ${args.options["--port"]} (1024–65535).`);
}

const cwd = process.cwd();
const main = await mainRepoRoot(cwd);
const here = await worktreeRoot(cwd);
const wt = worktreePathFor(main, paket);
const branch = `paket/${paket}`;
const dbDev = packageDatabaseName(paket, "dev");
const dbTest = packageDatabaseName(paket, "test");
const run = new Run(here, `paket-einrichten ${paket}`);

const templateFile = path.join(main, ".env");
if (!existsSync(templateFile)) fail(`${templateFile} fehlt — erst die .env des Hauptrepos anlegen (Vorlage .env.example).`);
const templateText = readFileSync(templateFile, "utf8");
const baseUrl = parseEnv(templateText).DATABASE_URL;
if (!baseUrl) fail(`DATABASE_URL fehlt in ${templateFile}.`);
// pg kommt aus einem vorhandenen node_modules (Checkout der Skills, Aufrufer, Hauptrepo).
const pgDirs = [path.resolve(SELF_DIR, "..", "..", ".."), here, main];

const pre = await run.task("Vorbedingungen", async () => {
  if (existsSync(wt)) throw new Error(`Verzeichnis ${wt} gibt es schon.`);
  if ((await git(["branch", "--list", branch], main)) !== "") throw new Error(`Branch ${branch} gibt es schon.`);
  if (!(await refExists("refs/heads/aufbau", main))) throw new Error("Branch aufbau fehlt.");
  // Ports der anderen Worktrees (laufen gerade vielleicht nicht).
  const used = new Set();
  for (const w of await listWorktrees(main)) {
    const p = Number(readEnvFile(path.join(w.path, ".env")).PORT);
    if (p) used.add(p);
  }
  if (port !== null) {
    if (used.has(port)) throw new Error(`Port ${port} nutzt schon ein anderer Worktree.`);
    if (await portInUse(port)) throw new Error(`Port ${port} ist belegt.`);
  } else {
    for (const p of portCandidates(used)) {
      if (!(await portInUse(p))) {
        port = p;
        break;
      }
    }
    if (port === null) throw new Error("Kein freier Port gefunden — mit --port angeben.");
  }
  const existing = /** @type {string[]} */ (await withAdminDb(baseUrl, pgDirs, listDatabases));
  const clash = existing.filter((n) => n.startsWith(`immo_${paket}_`));
  if (clash.length > 0) throw new Error(`Datenbank gibt es schon: ${clash.join(", ")}`);
});
if (!pre.ok) process.exit(1);
const p = /** @type {number} */ (port);

const steps = async () => {
  // Ohne Netz geht es mit dem letzten bekannten Stand weiter.
  await run.task("git fetch", () =>
    git(["fetch", "origin", "--prune"], main).then(
      () => undefined,
      (e) => ({ warnung: `nicht erreichbar (${String(e.message).split("\n")[0].slice(0, 80)})` }),
    ),
  );
  const base = baseRef(await refExists("refs/remotes/origin/aufbau", main));
  if (!(await run.step(`Worktree ${branch} von ${base}`, "git", ["worktree", "add", "-b", branch, wt, base], { cwd: main }))) return false;

  const envText = buildPackageEnv(templateText, { paket, port: p, worktreePath: wt, secret: randomBytes(32).toString("base64") });
  const wrote = await run.task(".env schreiben", () => writeFileSync(path.join(wt, ".env"), envText, { flag: "wx" }));
  if (!wrote.ok) return false;
  // Kindprozesse bekommen die Werte ausdrücklich: Eine DATABASE_URL aus der
  // aufrufenden Shell gewänne sonst gegen die .env (prisma.config.ts).
  const env = { ...process.env, ...parseEnv(envText), PRISMA_HIDE_UPDATE_MESSAGE: "1" };

  const [node, npm] = npmCommand();
  const prisma = path.join(wt, "node_modules", "prisma", "build", "index.js");
  if (!(await run.step("npm ci", node, [...npm, "ci", "--prefer-offline", "--no-audit", "--no-fund"], { cwd: wt, env }))) return false;
  if (!(await run.step("prisma generate", node, [prisma, "generate"], { cwd: wt, env }))) return false;
  const created = await run.task(`Datenbanken ${dbDev}, ${dbTest} anlegen`, () =>
    // Namen sind geprüft (checkPackageName); CREATE DATABASE kennt keine Parameter.
    withAdminDb(env.DATABASE_URL, [wt, ...pgDirs], async (c) => {
      await c.query(`CREATE DATABASE "${dbDev}"`);
      await c.query(`CREATE DATABASE "${dbTest}"`);
    }),
  );
  if (!created.ok) return false;
  for (const [db, url] of [
    [dbDev, env.DATABASE_URL],
    [dbTest, env.DATABASE_URL_TEST],
  ]) {
    if (!(await run.step(`migrate deploy ${db}`, node, [prisma, "migrate", "deploy"], { cwd: wt, env: { ...env, DATABASE_URL: url } }))) return false;
  }
  // Chromium für „ansehen“ (liegt global im Playwright-Cache, meist schon da).
  const pwCli = [path.join(wt, "node_modules", "playwright", "cli.js"), path.join(main, "node_modules", "playwright", "cli.js")].find((f) => existsSync(f));
  if (pwCli) {
    await run.step("Playwright-Chromium", node, [pwCli, "install", "chromium"], { cwd: wt, env, timeoutMs: 10 * 60_000 });
  } else {
    run.report("WARNUNG", "Playwright-Chromium", 0, "Playwright nicht installiert — ansehen geht hier nicht");
  }
  return true;
};

const ok = await steps();
if (!ok) {
  console.log(`Abgebrochen. Aufräumen: node ${path.join(SELF_DIR, "..", "paket-abschliessen", "abschliessen.mjs")} ${paket} --verwerfen`);
  process.exit(1);
}
console.log(`Pfad:        ${wt}`);
console.log(`Branch:      ${branch}`);
console.log(`Datenbanken: ${dbDev}, ${dbTest}`);
console.log(`Port:        ${p}`);
process.exit(run.failed ? 1 : 0);
