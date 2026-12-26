// Browser-Durchlauf (npm run test:browser, nicht Teil von npm test): startet den Entwicklungsserver gegen DATABASE_URL
// und spielt die wichtigsten Wege durch (e2e/). Braucht die Test-Anmeldung, also eine Datenbank, deren Name auf _dev
// endet, und NODE_ENV nicht production (src/server/anmeldung/test-schalter.ts). Legt Datensätze mit eindeutigen Namen
// an und räumt sie nicht weg; deshalb nie gegen Daten laufen lassen, die man behalten will.

import { defineConfig, devices } from "@playwright/test";
import { config as ladeEnv } from "dotenv";
import { bereiteZertifikatVor, ZERTIFIKAT_DATEI } from "./e2e/smtp-zertifikat";
import { datenbankName } from "./src/server/anmeldung/test-schalter";

ladeEnv({ quiet: true });

const name = datenbankName(process.env.DATABASE_URL);
if (!name?.endsWith("_dev")) {
  throw new Error(`Der Browser-Durchlauf braucht eine Datenbank mit Namen auf _dev (DATABASE_URL zeigt auf ${name ?? "nichts"}).`);
}
const port = Number(process.env.PORT ?? 3000);
bereiteZertifikatVor();
const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  // Die Wege bauen aufeinander auf (Objekt → Wohnung → Mietverhältnis → Mieter-Zugang) und laufen nacheinander.
  fullyParallel: false,
  workers: 1,
  forbidOnly: ci,
  retries: 0,
  // Erster Aufruf einer Seite übersetzt sie im Entwicklungsmodus erst; das dauert auf CI-Rechnern einige Sekunden.
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: ci ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: `http://localhost:${port}`,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 120_000,
    actionTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://localhost:${port}/api/health`,
    // Lokal darf ein schon laufender Server dieses Worktrees genutzt werden, im Workflow nie.
    reuseExistingServer: !ci,
    timeout: 240_000,
    env: { NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", NODE_EXTRA_CA_CERTS: ZERTIFIKAT_DATEI },
    stdout: "ignore",
    stderr: "pipe",
  },
});
