// Dateiansicht (Paket „dateiansicht“): In der installierten App und am Handy führt aus jeder geöffneten Datei ein „Zurück“ heraus; am
// Rechner öffnet ein Datei-Link wie gewohnt einen neuen Tab. Eigenständig: eigene Anmeldung, eigene Dateien im Eingang, keine Schritte aus
// durchlauf.spec.ts. Den installierten Modus stellt ein Skript nach (Playwright kann `display-mode` nicht setzen).

import { PDFDocument } from "@cantoo/pdf-lib";
import { chromium, devices, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { beobachte, expect, test } from "./fixtures";

const lauf = Date.now().toString(36);
const BILD = `zaehler-${lauf}.png`;
const PDF = `vertragsentwurf-${lauf}.pdf`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");

async function alsAdmin(page: Page) {
  await page.goto("/anmelden");
  await page.getByRole("button", { name: "Als Test-Admin anmelden" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/");
}

/** Eigener, beobachteter Kontext mit Anmeldung; `installiert` stellt `display-mode: standalone` nach. */
async function mitGeraet(browser: Browser, optionen: BrowserContextOptions, installiert: boolean, schritte: (page: Page) => Promise<void>) {
  const ctx = await browser.newContext({ locale: "de-DE", timezoneId: "Europe/Berlin", ...optionen });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  if (installiert) {
    await ctx.addInitScript(() => {
      const echt = window.matchMedia.bind(window);
      window.matchMedia = (frage) => echt(frage === "(display-mode: standalone)" ? "all" : frage);
    });
  }
  try {
    const page = await ctx.newPage();
    await alsAdmin(page);
    await schritte(page);
    expect(meldungen, "CSP-Verstöße oder Konsolenfehler").toEqual([]);
  } finally {
    await ctx.close();
  }
}

const link = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name }).getByRole("link", { name });

test.describe.configure({ mode: "serial" });

test("Dateien in den Eingang legen; am Rechner öffnet ein Datei-Link einen neuen Tab", async ({ page, baseURL, meldungen }) => {
  await alsAdmin(page);
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText("Vertragsentwurf (Test)", { x: 60, y: 760 });
  const formular = new FormData();
  formular.append("dateien", new File([PNG], BILD, { type: "image/png" }));
  formular.append("dateien", new File([new Uint8Array(await pdf.save())], PDF, { type: "application/pdf" }));
  const antwort = await page.request.post("/api/teilen", { multipart: formular, headers: { Origin: baseURL! } });
  expect(antwort.ok()).toBe(true);

  await page.goto("/eingang");
  const bild = link(page, BILD).first();
  await expect(bild).toHaveAttribute("href", /^\/api\/eingang\/[^/]+\/datei$/);
  const [tab] = await Promise.all([page.waitForEvent("popup"), bild.click()]);
  await expect(tab).toHaveURL(/\/api\/eingang\/[^/]+\/datei$/);
  await tab.close();
  // Playwright spritzt seine Beobachter auch in den Tab mit der Datei; deren Sandbox (dateiRichtlinie) sperrt sie. Nur diese Meldung zählt nicht.
  const andere = meldungen.filter((m) => !/\/api\/eingang\/[^/]+\/datei\): Blocked script execution .* sandboxed/.test(m));
  meldungen.splice(0, meldungen.length, ...andere);
  await expect(page).toHaveURL(/\/eingang$/);
});

test("Installierte App: Bild in der Ansicht, „Zurück“ zur Herkunft; direkt geöffnet zum Ersatzziel", async ({ browser, baseURL }) => {
  await mitGeraet(browser, { baseURL }, true, async (page) => {
    await page.goto("/eingang?von=test");
    await link(page, BILD).first().click();
    await expect(page).toHaveURL(/\/datei\/eingang\/[^/]+$/);
    await expect(page).toHaveTitle(new RegExp(`^${BILD}`));
    await expect(page.getByRole("heading", { level: 1, name: BILD })).toBeVisible();
    await expect.poll(() => page.getByRole("img", { name: BILD }).evaluate((b: HTMLImageElement) => b.naturalWidth)).toBeGreaterThan(0);
    const zurueck = page.getByRole("button", { name: "Zurück", exact: true });
    await expect(zurueck).toBeFocused();
    // Aus einem neuen Fenster gäbe es in der installierten App keinen Rückweg.
    await expect(page.getByRole("link", { name: "In neuem Fenster öffnen" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Herunterladen" })).toHaveAttribute("href", /^\/api\/eingang\/[^/]+\/datei\?download=1$/);
    const vergroessern = page.getByRole("button", { name: `${BILD} vergrößern` });
    await vergroessern.click();
    await expect(vergroessern).toHaveAttribute("aria-pressed", "true");
    const ansicht = page.url();
    await zurueck.click();
    await expect(page).toHaveURL(/\/eingang\?von=test$/);

    // Direkt geöffnet: kein Verlauf in der App
    const direkt = await page.context().newPage();
    await direkt.goto(ansicht);
    await direkt.getByRole("button", { name: "Zurück", exact: true }).click();
    await expect(direkt).toHaveURL(/\/eingang$/);

    // Nur bekannte Arten und eigene Ids
    for (const pfad of ["/datei/unbekannt/x", "/datei/eingang/gibt-es-nicht", "/datei/eingang/a/b", `/datei/eingang/${encodeURIComponent("https://example.com")}`]) {
      expect((await page.request.get(pfad)).status(), pfad).toBe(404);
    }
  });
});

test("Handy: PDF als Leerzustand mit Knöpfen, „Teilen“ nur mit Unterstützung, nichts läuft über den Rand, „Zurück“ führt heraus", async ({ browser, baseURL }) => {
  await mitGeraet(browser, { ...devices["Pixel 7"], baseURL }, false, async (page) => {
    // Teilen-Menü nachgestellt: erst ohne, dann mit Unterstützung für Dateien
    await page.addInitScript(() => {
      const w = window as unknown as { __geteilt: string[] };
      w.__geteilt = [];
      const mit = window.localStorage.getItem("test-teilen") === "ja";
      Object.defineProperty(navigator, "canShare", { configurable: true, value: mit ? () => true : undefined });
      Object.defineProperty(navigator, "share", { configurable: true, value: async (d: { files: File[] }) => void w.__geteilt.push(`${d.files[0].name} ${d.files[0].type} ${d.files[0].size > 0}`) });
    });
    await page.goto("/eingang");
    const abrufe: string[] = [];
    page.on("request", (r) => new URL(r.url()).pathname.startsWith("/api/eingang/") && abrufe.push(r.url()));
    await link(page, PDF).first().tap();
    await expect(page).toHaveURL(/\/datei\/eingang\/[^/]+$/);
    await expect(page.getByRole("heading", { name: "Diese Datei lässt sich hier nicht anzeigen" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    // Der Leerzustand ruft die Datei nicht ab (Protokoll geschützter Dateien).
    expect(abrufe).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("main").getByRole("link", { name: "Herunterladen" }).tap()]);
    expect(download.suggestedFilename()).toBe(PDF);
    const teilen = page.getByRole("button", { name: "Teilen", exact: true });
    await expect(page.getByRole("link", { name: "Anzeigen", exact: true })).toBeVisible();
    await expect(teilen).toHaveCount(0);
    await page.evaluate(() => window.localStorage.setItem("test-teilen", "ja"));
    await page.reload();
    await expect(teilen).toBeVisible();
    abrufe.length = 0;
    await teilen.tap();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __geteilt: string[] }).__geteilt)).toEqual([`${PDF} application/pdf true`]);
    expect(abrufe).toHaveLength(1);
    await page.getByRole("button", { name: "Zurück", exact: true }).tap();
    await expect(page).toHaveURL(/\/eingang$/);
  });
});

test("Handy: „Anzeigen“ öffnet das PDF im selben Fenster, die Zurück-Geste führt zur Ansicht, „Zurück“ von dort zur Herkunft", async ({ baseURL }) => {
  // Eigener Start: Nur das volle Chromium hat den PDF-Betrachter; die Kurzfassung ohne Fenster lüde das PDF herunter.
  const voll = await chromium.launch({ channel: "chromium" });
  try {
    await mitGeraet(voll, { ...devices["Pixel 7"], baseURL }, true, async (page) => {
      // Als ganze Seite geöffnet, fragt der Browser zu einer Datei /favicon.ico an; die App hat nur /icon.svg (404 in der Konsole).
      await page.route("**/favicon.ico", (r) => r.fulfill({ status: 204 }));
      await page.goto("/eingang");
      await link(page, PDF).first().tap();
      await expect(page).toHaveURL(/\/datei\/eingang\/[^/]+$/);
      const ansicht = page.url();
      const vorher = await page.evaluate(() => history.length);
      const antwort = page.waitForResponse((r) => /\/api\/eingang\/[^/]+\/datei$/.test(r.url()));
      await page.getByRole("link", { name: "Anzeigen", exact: true }).tap();
      expect((await antwort).headers()["content-disposition"]).toMatch(/^inline/);
      await expect(page).toHaveURL(/\/api\/eingang\/[^/]+\/datei$/);
      expect(page.context().pages()).toHaveLength(1);
      expect(await page.evaluate(() => history.length)).toBe(vorher + 1);
      await page.goBack();
      await expect(page).toHaveURL(ansicht);
      await page.getByRole("button", { name: "Zurück", exact: true }).tap();
      await expect(page).toHaveURL(/\/eingang$/);
    });
  } finally {
    await voll.close();
  }
});
