// Reine Logik der Agenten-Skills unter .claude/skills/ — ohne Seiteneffekte,
// damit sie ohne Git, Datenbank und Prozesse testbar ist (logik.test.ts).
// Die Skripte der Skills rufen sie auf.
import path from "node:path";

/** Paketnamen: kurz, klein, ohne Trenner — sie landen in Pfad, Branch und Datenbankname. */
export const PACKAGE_NAME = /^[a-z][a-z0-9]{1,20}$/;

// Diese Namen ergäben Datenbanken oder Branches, die schon anderen Zwecken
// dienen (immo_dev, immo_test, Branches main/aufbau).
const RESERVED_NAMES = new Set(["dev", "test", "e2e", "main", "aufbau"]);

/**
 * @param {unknown} name
 * @returns {{ ok: true, name: string } | { ok: false, error: string }}
 */
export function checkPackageName(name) {
  if (typeof name !== "string" || !PACKAGE_NAME.test(name)) {
    return { ok: false, error: `Ungültiger Paketname "${String(name)}" — erlaubt: ${PACKAGE_NAME.source}` };
  }
  if (RESERVED_NAMES.has(name)) return { ok: false, error: `Paketname "${name}" ist reserviert.` };
  if (name.includes("digitalbrain")) return { ok: false, error: `Paketname "${name}" ist reserviert.` };
  return { ok: true, name };
}

// Diese Datenbanken löscht kein Skill, egal was übergeben wird.
const PROTECTED_DATABASES = new Set(["immo_dev", "immo_test", "postgres", "template0", "template1"]);
// Nur Datenbanken nach dem Muster eines Pakets kommen überhaupt in Frage.
const PACKAGE_DATABASE = /^immo_[a-z][a-z0-9]{1,20}_[a-z0-9_]+$/;

/** @param {string} name */
export function isProtectedDatabase(name) {
  return PROTECTED_DATABASES.has(name) || name.includes("digitalbrain") || !PACKAGE_DATABASE.test(name);
}

/** Datenbank eines Pakets: `immo_<paket>_dev` bzw. `immo_<paket>_test`. @param {string} paket @param {"dev" | "test"} suffix */
export function packageDatabaseName(paket, suffix) {
  return `immo_${paket}_${suffix}`;
}

/**
 * Datenbanken eines Pakets: `immo_<paket>_*`. Paketnamen enthalten keinen
 * Unterstrich, deshalb gehört `immo_mcp_dev` nur zum Paket `mcp`, nicht zu `mc`.
 * @param {string} paket @param {string[]} existing
 */
export function databasesToDrop(paket, existing) {
  if (!checkPackageName(paket).ok) return [];
  return existing.filter((n) => belongsToPackage(paket, n) && !isProtectedDatabase(n)).sort();
}

/** @param {string} paket @param {string} db */
export function belongsToPackage(paket, db) {
  return db.startsWith(`immo_${paket}_`) && /^[a-z0-9_]+$/.test(db.slice(`immo_${paket}_`.length));
}

/**
 * Liest eine .env-Datei (KEY=wert, optional in "…" oder '…').
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function parseEnv(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(raw);
    if (!m) continue;
    let v = m[2].trim();
    const q = v[0];
    if ((q === '"' || q === "'") && v.lastIndexOf(q) > 0) v = v.slice(1, v.lastIndexOf(q));
    else v = v.replace(/\s+#.*$/, "");
    out[m[1]] = v;
  }
  return out;
}

const DEFAULT_DATABASE_URL = "postgresql://immo:immo@localhost:5433/immo_dev";

/**
 * Schreibt die .env eines Pakets aus der .env des Hauptrepos: eigene
 * Datenbanken, eigener Port, passende Adresse, eigene Dateiablage; alle
 * übrigen Zeilen bleiben unverändert. Ein leeres AUTH_SECRET wird ersetzt.
 * @param {string} sourceText
 * @param {{ paket: string, port: number, worktreePath: string, secret: string }} opts
 */
export function buildPackageEnv(sourceText, { paket, port, worktreePath, secret }) {
  const src = parseEnv(sourceText);
  const base = new URL(src.DATABASE_URL || DEFAULT_DATABASE_URL);
  const withDb = (/** @type {string} */ name) => {
    const u = new URL(base);
    u.pathname = `/${name}`;
    return u.toString();
  };
  /** @type {Record<string, string>} */
  const values = {
    DATABASE_URL: withDb(packageDatabaseName(paket, "dev")),
    DATABASE_URL_TEST: withDb(packageDatabaseName(paket, "test")),
    PORT: String(port),
    AUTH_URL: `http://localhost:${port}`,
    DATA_DIR: path.join(worktreePath, "daten").replace(/\\/g, "/"),
  };
  if (!src.AUTH_SECRET) values.AUTH_SECRET = secret;

  const done = new Set();
  const lines = sourceText.split(/\r?\n/).map((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (!m || !(m[1] in values)) return line;
    done.add(m[1]);
    return `${m[1]}=${values[m[1]]}`;
  });
  const missing = Object.keys(values).filter((k) => !done.has(k));
  if (missing.length > 0) {
    while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
    lines.push("", `# Paket ${paket} (Skill paket-einrichten)`, ...missing.map((k) => `${k}=${values[k]}`));
  }
  return `${lines.join("\n").replace(/\n*$/, "")}\n`;
}

/** @param {unknown} value Portangabe als Text */
export function checkPort(value) {
  const n = typeof value === "string" && /^\d{4,5}$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : null;
}

/**
 * Port des Entwicklungsservers aus einer .env: PORT, sonst der Port von
 * AUTH_URL, sonst 3000 (Hauptrepo).
 * @param {Record<string, string>} env
 */
export function devPort(env) {
  if (env.PORT) return checkPort(env.PORT);
  if (env.AUTH_URL) {
    try {
      const u = new URL(env.AUTH_URL);
      if (u.port) return checkPort(u.port);
    } catch {
      return null;
    }
  }
  return 3000;
}

/**
 * Freie Ports in Zehnerschritten ab 3010. 3000 gehört dem Hauptrepo.
 * @param {Iterable<number>} used
 */
export function portCandidates(used) {
  const taken = new Set([3000, ...used]);
  const out = [];
  for (let p = 3010; p < 4000; p += 10) if (!taken.has(p)) out.push(p);
  return out;
}

/** Basis des Paketbranches: origin/aufbau, wenn es ihn gibt, sonst das lokale aufbau. @param {boolean} hasRemote */
export function baseRef(hasRemote) {
  return hasRemote ? "origin/aufbau" : "aufbau";
}

/** @param {string} mainRoot @param {string} paket */
export function worktreePathFor(mainRoot, paket) {
  return path.join(path.dirname(mainRoot), `${path.basename(mainRoot)}-${paket}`);
}

/** @param {string} p @param {boolean} windows */
function normPath(p, windows) {
  const s = windows ? p.replace(/\//g, "\\").toLowerCase() : p;
  return s.replace(/[\\/]+$/, "");
}

/** @param {string} a @param {string} b @param {boolean} [windows] */
export function samePath(a, b, windows = process.platform === "win32") {
  return normPath(path.resolve(a), windows) === normPath(path.resolve(b), windows);
}

/**
 * Darf dieser Worktree entfernt werden? Nie das Hauptrepo (oder ein
 * Verzeichnis darüber), nie andere Branches als paket/<name>.
 * @param {{ mainRoot: string, worktreePath: string, branch: string | null, windows?: boolean }} o
 * @returns {string | null} Grund für die Ablehnung oder null
 */
export function refuseRemoval({ mainRoot, worktreePath, branch, windows = process.platform === "win32" }) {
  const main = normPath(path.resolve(mainRoot), windows);
  const wt = normPath(path.resolve(worktreePath), windows);
  const sep = windows ? "\\" : "/";
  if (wt === main || main.startsWith(`${wt}${sep}`)) return "Das ist das Hauptrepo (oder liegt darüber).";
  if (wt.includes("digitalbrain") || wt.includes("digital-brain")) return "Pfad gehört zu Digital Brain.";
  if (branch !== null && !/^paket\/[a-z][a-z0-9]{1,20}$/.test(branch)) return `Branch ${branch} ist kein Paket-Branch.`;
  return null;
}

/**
 * Kommt das Verzeichnis als ganzer Pfad in der Kommandozeile vor?
 * `…\immo-handler` darf nicht auf `…\immo-handler-probe` passen.
 * @param {string} commandLine @param {string} dir @param {boolean} windows
 */
export function commandLineReferences(commandLine, dir, windows) {
  const hay = windows ? commandLine.replace(/\//g, "\\").toLowerCase() : commandLine;
  const needle = normPath(dir, windows);
  if (needle.length < 4) return false;
  for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + 1)) {
    const before = i === 0 ? "" : hay[i - 1];
    const after = hay[i + needle.length] ?? "";
    if (/[A-Za-z0-9_.-]/.test(before)) continue;
    if (after === "" || /[\\/"' ]/.test(after)) return true;
  }
  return false;
}

/**
 * @typedef {{ pid: number, ppid: number, name: string, commandLine: string }} ProcessInfo
 */

/**
 * Prozessliste aus Zeilen `pid<TAB>ppid<TAB>name<TAB>kommandozeile`.
 * Zeilen in anderem Format (Warnungen, Fortschrittsanzeigen) werden
 * übergangen statt den Lauf abzubrechen.
 * @param {string} text @returns {ProcessInfo[]}
 */
export function parseProcessLines(text) {
  /** @type {ProcessInfo[]} */
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\d+)\t(\d+)\t([^\t]*)\t(.*)$/.exec(line);
    if (m) out.push({ pid: Number(m[1]), ppid: Number(m[2]), name: m[3], commandLine: m[4] });
  }
  return out;
}

/** PID und alle Vorfahren (z. B. die Shell, aus der das Skript läuft). @param {ProcessInfo[]} list @param {number} pid */
export function ancestorPids(list, pid) {
  const byPid = new Map(list.map((p) => [p.pid, p]));
  const out = new Set([pid]);
  for (let cur = byPid.get(pid); cur && !out.has(cur.ppid) && cur.ppid > 0; cur = byPid.get(cur.ppid)) out.add(cur.ppid);
  return out;
}

/**
 * Prozesse, die eindeutig zum Worktree gehören: Ihre Kommandozeile nennt
 * den Worktree-Pfad. Das Skript selbst und seine Vorfahren nie.
 * @param {ProcessInfo[]} list @param {string} dir
 * @param {{ selfPid: number, windows?: boolean }} o
 */
export function selectProcesses(list, dir, { selfPid, windows = process.platform === "win32" }) {
  const keep = ancestorPids(list, selfPid);
  return list.filter((p) => !keep.has(p.pid) && typeof p.commandLine === "string" && commandLineReferences(p.commandLine, dir, windows));
}

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007/g;

/** Zeilen ohne Farbcodes; bei Fortschrittsanzeigen (\r) zählt nur der letzte Stand. @param {string} text */
export function cleanLines(text) {
  return text.split("\n").map((l) => {
    const parts = l.replace(/\r$/, "").split("\r");
    return parts[parts.length - 1].replace(ANSI, "").trimEnd();
  });
}

const NOISE = [
  /^\s*$/,
  /^> /, // npm-Kopfzeilen „> immo-handler@0.2.0 typecheck“
  /^npm (notice|info|http|timing)\b/i,
  /^\s*✓ /, // bestandene Tests (vitest)
  /^\s*[↓·] /, // übersprungene Tests
];

/** @param {string} line */
export function isNoise(line) {
  return NOISE.some((r) => r.test(line));
}

/**
 * Die letzten relevanten Zeilen einer Ausgabe — mehr kommt bei einem Fehler
 * nicht in den Kontext, der Rest steht im Log.
 * @param {string} text @param {number} [max]
 */
export function excerpt(text, max = 30) {
  return cleanLines(text).filter((l) => !isNoise(l)).slice(-max);
}

/**
 * Zusammenfassung von `vitest run` (Zeile „Tests  3 failed | 40 passed | 2 skipped (45)“).
 * @param {string} text
 * @returns {{ passed: number, failed: number, skipped: number, todo: number, total: number } | null}
 */
export function parseVitestSummary(text) {
  const line = cleanLines(text)
    .filter((l) => /^\s*Tests\s+.*\(\d+\)\s*$/.test(l))
    .pop();
  if (!line) return null;
  const count = (/** @type {string} */ word) => {
    const m = new RegExp(`(\\d+) ${word}`).exec(line);
    return m ? Number(m[1]) : 0;
  };
  const total = Number(/\((\d+)\)\s*$/.exec(line)?.[1] ?? 0);
  return { passed: count("passed"), failed: count("failed"), skipped: count("skipped"), todo: count("todo"), total };
}

/**
 * Bewertung des Vitest-Laufs für die Statuszeile: FEHLER bei Exit ≠ 0,
 * WARNUNG bei übersprungenen Tests oder fehlender Zusammenfassung.
 * @param {number | null} code @param {string} output
 * @returns {{ status: "ok" | "WARNUNG" | "FEHLER", detail: string }}
 */
export function judgeVitest(code, output) {
  const s = parseVitestSummary(output);
  if (!s) return { status: code === 0 ? "WARNUNG" : "FEHLER", detail: code === 0 ? "keine Zusammenfassung gefunden" : `Exit ${code ?? "?"}` };
  const skipped = s.skipped + s.todo;
  const parts = [`${s.passed} bestanden`];
  if (s.failed > 0) parts.push(`${s.failed} fehlgeschlagen`);
  parts.push(`${skipped} übersprungen`);
  if (code !== 0 || s.failed > 0) return { status: "FEHLER", detail: parts.join(", ") };
  return { status: skipped > 0 ? "WARNUNG" : "ok", detail: parts.join(", ") };
}

/**
 * Einfache Argumente: Schalter (`--trocken`), Optionen mit Wert (`--port 3040`
 * oder `--port=3040`), Rest positionell. Unbekanntes ist ein Fehler.
 * @param {string[]} argv @param {{ flags?: string[], options?: string[] }} spec
 * @returns {{ positional: string[], flags: Set<string>, options: Record<string, string> } | { error: string }}
 */
export function parseArgs(argv, { flags = [], options = [] }) {
  /** @type {string[]} */
  const positional = [];
  const set = new Set();
  /** @type {Record<string, string>} */
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      positional.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const key = eq === -1 ? a : a.slice(0, eq);
    if (flags.includes(key) && eq === -1) set.add(key);
    else if (options.includes(key)) {
      const v = eq === -1 ? argv[++i] : a.slice(eq + 1);
      if (v === undefined || v === "") return { error: `${key} braucht einen Wert.` };
      opts[key] = v;
    } else return { error: `Unbekannte Option ${a}` };
  }
  return { positional, flags: set, options: opts };
}

/**
 * Testpfad für `--nur`: relativ zum Worktree, ohne `..`, nicht absolut.
 * @param {string} p @returns {string | null} Pfad mit / oder null
 */
export function checkTestPath(p) {
  const s = p.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!/^[A-Za-z0-9_.()[\]-]+(\/[A-Za-z0-9_.()[\]-]+)*\/?$/.test(s)) return null;
  if (s.split("/").some((seg) => seg === ".." || seg === ".")) return null;
  return s;
}

/**
 * Seitenpfad für `ansehen`: beginnt mit genau einem /, keine fremde Adresse.
 * @param {string} p
 */
export function checkPagePath(p) {
  if (p.length > 300 || !/^\/(?![/\\])[A-Za-z0-9\-._~/%?=&+#]*$/.test(p)) return false;
  return !p.split(/[?#]/)[0].split("/").some((seg) => seg === ".." || seg === ".");
}

/** Dateiname des Bildes: `wohnobjekte_390.png`, Startseite `start_390.png`, dunkel `start_390_dunkel.png`. @param {string} p @param {number} width @param {boolean} [dark] */
export function imageName(p, width, dark = false) {
  const slug = p.replace(/^\//, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return `${slug || "start"}_${width}${dark ? "_dunkel" : ""}.png`;
}

/** Dauer für die Statuszeile. @param {number} ms */
export function formatDuration(ms) {
  return ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`;
}

/**
 * Warnung zu nicht eingecheckten Änderungen im Hauptrepo (Ausgabe von `git status --porcelain`), sonst null. Nur ein
 * Hinweis, kein Abbruch: Pakete arbeiten in eigenen Worktrees, Änderungen im Hauptrepo sind meist ein Versehen.
 * Bilder des Skills „ansehen“ zählen nicht.
 * @param {string} porcelain
 */
export function mainRepoDirtyWarning(porcelain) {
  const lines = porcelain
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== "" && l.trim() !== "?? .agent-bilder/");
  if (lines.length === 0) return null;
  // Statusspalten (1–2 Zeichen) entfernen; robust auch gegen eine getrimmte erste Zeile („M datei“ statt „ M datei“).
  const files = lines.map((l) => l.trim().replace(/^\S{1,2}\s+/, ""));
  const shown = files.slice(0, 5).join(", ");
  const more = files.length > 5 ? ` und ${files.length - 5} weitere` : "";
  return `Hauptrepo hat ${files.length} nicht eingecheckte Änderung(en): ${shown}${more}`;
}
