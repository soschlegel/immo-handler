// Einstellungen des Browser-Durchlaufs. Playwright läuft je Gruppe (e2e/<gruppe>.spec.ts) einmal und wird von e2e/lauf.mjs
// gestartet (npm run test:browser): Dort entstehen Datenbank, Datenverzeichnis und Entwicklungsserver der Gruppe. Die
// Test-Anmeldung gibt es nur, wenn der Name der Datenbank auf _dev endet und NODE_ENV nicht production ist
// (src/server/anmeldung/test-schalter.ts).

import { defineConfig, devices } from "@playwright/test";
import { browserFuer } from "./e2e/lauf-logik.mjs";

if (!process.env.DURCHLAUF_KENNUNG) {
  throw new Error('Bitte über „npm run test:browser“ starten, einzeln z. B. mit: npm run test:browser -- --schritt "<Teil des Titels>" (e2e/lauf.mjs).');
}
const gruppe = process.env.DURCHLAUF_GRUPPE ?? "liste";
const GERAET: Record<string, string> = { chromium: "Desktop Chrome", firefox: "Desktop Firefox", webkit: "Desktop Safari" };

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  // Innerhalb einer Gruppe nacheinander in einem Browser: Die Schritte teilen sich Datenbank und Server.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Erster Aufruf einer Seite übersetzt sie im Entwicklungsmodus erst; das dauert auf CI-Rechnern einige Sekunden.
  // Mehrere Gruppen gleichzeitig lasten einen Rechner aus; die Wartezeiten sind Obergrenzen und kosten sonst nichts.
  timeout: 300_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: `playwright-report/${gruppe}` }], ["json", { outputFile: `.durchlauf/${gruppe}.json` }]],
  outputDir: `test-results/${gruppe}`,
  use: {
    baseURL: process.env.DURCHLAUF_BASIS ?? `http://localhost:${process.env.PORT}`,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    // Ohne Bildfolge: Sie kostet je Gruppe ein Zehntel der Rechenzeit; der Zustand der Seite je Schritt bleibt in der Spur.
    trace: { mode: "retain-on-failure", screenshots: false },
    screenshot: "only-on-failure",
    navigationTimeout: 120_000,
    actionTimeout: 60_000,
  },
  // Alle Gruppen in Chromium, die Gruppe „browser“ nacheinander auch in Firefox und WebKit
  projects: browserFuer(gruppe).map((name) => ({ name, use: { ...devices[GERAET[name]] } })),
});
