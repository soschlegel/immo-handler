// Bilder für die Funktionsdoku: Entwicklungsserver dieses Checkouts starten, als Test-Admin und als Beispiel-Mieterin
// anmelden, die Seiten fotografieren, Server samt Kindprozessen beenden (auch bei Fehlern).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";

/** Overlays der Next-Entwicklerwerkzeuge ausblenden (wie im Skill ansehen). */
const AUSBLENDEN = "nextjs-portal{display:none!important}";

function portBelegt(port) {
  return new Promise((fertig) => {
    const s = net.connect({ port, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), fertig(true)));
    s.once("error", () => fertig(false));
  });
}

function beende(kind) {
  if (!kind || kind.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(kind.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-kind.pid, "SIGTERM");
    } catch {
      kind.kill("SIGTERM");
    }
  }
}

async function starteServer(repo, port, log) {
  if (await portBelegt(port)) throw new Error(`Port ${port} ist belegt – läuft schon ein Server dieses Checkouts? Bitte beenden.`);
  const next = path.join(repo, "node_modules", "next", "dist", "bin", "next");
  const kind = spawn(process.execPath, [next, "dev", "--port", String(port)], {
    cwd: repo,
    env: { ...process.env, NODE_ENV: "development", PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    detached: process.platform !== "win32",
  });
  let ausgabe = "";
  const merke = (d) => (ausgabe = (ausgabe + d.toString("utf8")).slice(-8000));
  kind.stdout.on("data", merke);
  kind.stderr.on("data", merke);
  const basis = `http://localhost:${port}`;
  const frist = Date.now() + 240_000;
  while (Date.now() < frist) {
    if (kind.exitCode !== null) throw new Error(`Server beendet (Exit ${kind.exitCode}).\n${ausgabe}`);
    const ok = await fetch(`${basis}/api/health`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false);
    if (ok) {
      log(`Server auf Port ${port} bereit`);
      return { kind, basis };
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  beende(kind);
  throw new Error(`/api/health nach 240 s nicht erreichbar (Datenbank läuft?).\n${ausgabe}`);
}

/**
 * @param {{ repo: string, port: number, ziel: string, stand: any, log: (s: string) => void }} o
 * Liefert die Dateinamen je Bild-Schlüssel.
 */
export async function macheBilder({ repo, port, ziel, stand, log }) {
  mkdirSync(ziel, { recursive: true });
  const { chromium } = await import("playwright");
  const s = stand;
  // [Schlüssel, Pfad, Breite, Aktion]; breite Bilder als ganze Seite (die PDF schneidet unten ab), Handy-Bilder nur den
  // sichtbaren Bildschirm (390 × 844), damit feste Leisten unten bleiben.
  const admin = [
    ["start", "/", 1440],
    ["start-handy", "/", 390],
    ["wohnobjekt", `/wohnobjekte/${s.wohnobjekt}`, 1440],
    ["mietverhaeltnis", `/mietverhaeltnisse/${s.mietverhaeltnis}`, 1440],
    ["mietverhaeltnis-geld", `/mietverhaeltnisse/${s.mietverhaeltnis}?reiter=geld`, 1440],
    ["abrechnung", `/abrechnungen/${s.abrechnung}`, 1440],
    ["suche", "/suche?q=Heizung", 1440],
    ["postfach", "/postfach", 1440],
    ["finanzen", "/finanzen?reiter=report", 1440],
    ["belege", "/belege", 1440],
    ["aufgaben", "/aufgaben", 1440],
    ["was-steht-an", "/was-steht-an", 1440],
    // Schritt 4 „Räume“ der Aufnahme („Weiter“ speichert die unveränderten Schritte davor).
    [
      "uebergabe-handy",
      `/uebergaben/${s.uebergabeEntwurf}`,
      390,
      async (page) => {
        for (const n of [2, 3, 4]) {
          await page.getByRole("button", { name: "Weiter" }).click();
          await page.getByText(`Schritt ${n} von`).waitFor();
        }
      },
    ],
    ["mietvertrag", `/mietvertraege/${s.mietvertrag}`, 1440],
    ["expose", `/wohnungen/${s.exposeWohnung}?reiter=expose`, 1440],
    ["kaufrechner", `/wohnobjekte/${s.kaufkandidat}/rechner`, 1440],
    ["zustand", `/wohnobjekte/${s.kaufkandidat}/zustand`, 1440],
    ...(s.exposeVorschlag ? [["expose-pruefen", `/wohnobjekte/${s.kaufkandidat}/vorschlaege/${s.exposeVorschlag}`, 1440]] : []),
    ["vergleich", "/kaufkandidaten/vergleich", 1440],
  ];
  const mieterin = [
    ["mieterportal", `/mein/${s.mietverhaeltnis}`, 900],
    ["mieterportal-dokumente", `/mein/${s.mietverhaeltnis}?reiter=dokumente`, 390],
  ];

  const { kind, basis } = await starteServer(repo, port, log);
  const beendeServer = () => beende(kind);
  process.on("exit", beendeServer);
  let browser;
  try {
    browser = await chromium.launch({ args: ["--lang=de-DE"] });
    const kontext = (breite, storageState) =>
      browser.newContext({ storageState, viewport: { width: breite, height: breite < 500 ? 844 : 900 }, locale: "de-DE", timezoneId: "Europe/Berlin", colorScheme: "light" });

    async function anmelden(fn) {
      const ctx = await kontext(1440);
      const page = await ctx.newPage();
      page.setDefaultTimeout(180_000);
      await page.goto(`${basis}/anmelden`);
      await fn(page);
      await page.waitForURL((u) => !u.pathname.startsWith("/anmelden"));
      const state = await ctx.storageState();
      await ctx.close();
      return state;
    }

    async function fotografiere(liste, state) {
      for (const [schluessel, pfad, breite, aktion] of liste) {
        const ctx = await kontext(breite, state);
        const page = await ctx.newPage();
        page.setDefaultTimeout(180_000);
        const res = await page.goto(`${basis}${pfad}`);
        await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
        // Platzhalter gestreamter Seiten (z. B. Steuer) nie fotografieren
        await page.waitForFunction(() => !document.querySelector("[data-lade-skelett]"));
        await page.addStyleTag({ content: AUSBLENDEN }).catch(() => {});
        if (!res || res.status() >= 400 || new URL(page.url()).pathname.startsWith("/anmelden")) {
          throw new Error(`${pfad}: HTTP ${res?.status() ?? "?"} (${page.url()})`);
        }
        if (aktion) await aktion(page);
        await page.screenshot({ path: path.join(ziel, `${schluessel}.png`), fullPage: breite >= 500 });
        await ctx.close();
        log(`Bild ${schluessel} (${pfad}, ${breite} px)`);
      }
    }

    const adminStand = await anmelden((page) => page.getByRole("button", { name: "Als Test-Admin anmelden" }).click());
    await fotografiere(admin, adminStand);
    const mieterStand = await anmelden(async (page) => {
      await page.getByLabel("E-Mail-Adresse").fill(s.mieterin.email);
      await page.getByLabel("Passwort").fill(s.mieterin.passwort);
      await page.getByRole("button", { name: "Anmelden", exact: true }).click();
    });
    await fotografiere(mieterin, mieterStand);
  } finally {
    if (browser) await browser.close().catch(() => {});
    beendeServer();
    for (let i = 0; i < 20 && (await portBelegt(port)); i++) await new Promise((r) => setTimeout(r, 500));
  }
}
