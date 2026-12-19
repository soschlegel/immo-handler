#!/usr/bin/env node
// Skill paket-pruefen: Prisma-Schema, Typprüfung, Lint und Vitest im aktuellen Worktree,
// streng nacheinander. Kein E2E. Aufruf siehe SKILL.md.
import { existsSync } from "node:fs";
import path from "node:path";

import { Run, npmCommand, worktreeRoot } from "../_gemeinsam/ablauf.mjs";
import { checkTestPath, judgeVitest, parseArgs } from "../_gemeinsam/logik.mjs";

function fail(/** @type {string} */ msg) {
  console.log(`FEHLER   ${msg}`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2), { options: ["--nur"] });
if ("error" in args) fail(args.error ?? "");
if (args.positional.length > 0) fail("Aufruf: pruefen.mjs [--nur <pfad>]");

const root = await worktreeRoot(process.cwd());
/** @type {string | null} */
let only = null;
if (args.options["--nur"] !== undefined) {
  only = checkTestPath(args.options["--nur"]);
  if (only === null) fail(`--nur erwartet einen Pfad relativ zum Worktree ohne "..": ${args.options["--nur"]}`);
  if (!existsSync(path.join(root, ...only.split("/")))) fail(`${only} gibt es nicht.`);
}
if (!existsSync(path.join(root, "node_modules"))) fail("node_modules fehlt — erst einrichten (npm ci).");

const run = new Run(root, `paket-pruefen${only ? ` --nur ${only}` : ""}`);
const [node, npm] = npmCommand();
const env = { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" };

// Erst das Schema: Ist es kaputt, scheitern alle weiteren Schritte nur als Folgefehler.
const prisma = path.join(root, "node_modules", "prisma", "build", "index.js");
if (!(await run.step("prisma validate", node, [prisma, "validate"], { cwd: root, env }))) process.exit(1);
// typecheck erzeugt vorher den Prisma-Client (package.json).
await run.step("typecheck", node, [...npm, "run", "typecheck"], { cwd: root, env });
await run.step("lint", node, [...npm, "run", "lint"], { cwd: root, env });
await run.step(only ? `vitest ${only}` : "vitest", node, [path.join(root, "node_modules", "vitest", "vitest.mjs"), "run", ...(only ? [only] : [])], {
  cwd: root,
  env,
  judge: judgeVitest,
});
process.exit(run.failed ? 1 : 0);
