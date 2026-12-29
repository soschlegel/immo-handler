// Gruppe „eingang“: der schlanke Eingang für Mieter und Interessenten (npm run build:eingang) als fertiger Build – so, wie er im zweiten
// Image läuft, nicht als Entwicklungsserver. Was die Verwaltung sonst anlegt (Links, Einladung), kommt aus e2e/eingang-daten.ts.

import type { Page } from "@playwright/test";
import { testPdf } from "../src/server/dienste/test-pdf";
import { testPng } from "../src/server/pdf/test-hilfe";
import type { EingangDaten } from "./eingang-daten";
import { expect, test } from "./fixtures";
import { dokumentTitel, lauf, mieterEmail, mieterPasswort } from "./grundlage";
import { feld } from "./hilfen";

const daten = JSON.parse(process.env.DURCHLAUF_EINGANG || "{}") as EingangDaten;
const ABGELEHNT = "E-Mail-Adresse oder Passwort sind falsch, oder der Zugang ist gesperrt.";

async function meldeAn(page: Page, email: string, passwort: string) {
  await page.goto("/anmelden");
  await feld(page, "E-Mail-Adresse").fill(email);
  await feld(page, "Passwort").fill(passwort);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
}

test("Eingang: Mieter meldet sich an, öffnet ein Dokument, meldet einen Schaden mit Foto, ergänzt ihn und meldet sich ab", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/anmelden$/);
  await expect(page.getByText(/GitHub|Google|Test-Admin|Anmeldeanbieter/)).toHaveCount(0);
  await meldeAn(page, mieterEmail, mieterPasswort);
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
  const mein = new URL(page.url()).pathname;
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp(`${mein}$`));

  await page.goto(`${mein}?reiter=dokumente`);
  const herunterladen = page.getByRole("link", { name: `${dokumentTitel} herunterladen` });
  await expect(herunterladen).toBeVisible();
  const datei = new URL((await herunterladen.getAttribute("href"))!, page.url()).pathname;
  const laden = await page.request.get(datei);
  expect(laden.status()).toBe(200);
  expect(await laden.text()).toContain(lauf);
  await page.goto(datei.replace("/api/mein/dokumente/", "/mein/datei/dokument/").replace(/\/datei$/, ""));
  await expect(page.getByText("mietvertrag.txt").first()).toBeVisible();

  await page.goto(`${mein}/schaeden/neu`);
  const melden = page.getByRole("form", { name: "Schaden melden" });
  await feld(melden, "Was ist beschädigt?").fill(`Eingangstür klemmt ${lauf}`);
  await feld(melden, "Beschreibung").fill("Seit gestern schließt sie nicht mehr.");
  await melden.getByLabel("Fotos vom Gerät").setInputFiles({ name: "tuer.png", mimeType: "image/png", buffer: testPng(60, 40) });
  await expect(melden.getByText("1 von höchstens 6")).toBeVisible();
  await melden.getByRole("button", { name: "Meldung senden" }).click();
  await expect(page).toHaveURL(/\/mein\/[^/]+\/schaeden\/[^/]+\?gemeldet=1$/);
  await expect(page.getByText("Ihre Meldung ist angekommen.", { exact: false })).toBeVisible();
  // Das Bild muss wirklich ankommen (sharp in der Auslieferung), nicht nur sein Rahmen.
  const bild = page.getByTestId("schaden-fotos").getByRole("img");
  await expect(bild).toHaveCount(1);
  await expect.poll(() => bild.evaluate((b) => (b as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await feld(page, "Ergänzung").fill("Heute auch von innen.");
  await page.getByRole("button", { name: "Ergänzung senden" }).click();
  await expect(page.getByText("Heute auch von innen.")).toBeVisible();
  await page.goto(`${mein}?reiter=schaeden`);
  await expect(page.getByText(`Eingangstür klemmt ${lauf}`).first()).toBeVisible();

  await page.goto("/mein/konto");
  await expect(page.getByTestId("mieter-mitteilungen")).toBeVisible();
  await page.getByRole("button", { name: "Abmelden" }).first().click();
  await expect(page).toHaveURL(/\/anmelden/);
  await page.goto("/mein");
  await expect(page).toHaveURL(/\/anmelden$/);
});

test("Eingang: Einladung annehmen und mit dem neuen Passwort anmelden", async ({ page }) => {
  await page.goto(daten.einladung);
  await feld(page, "Neues Passwort").fill("Zoe wohnt im Nachbarhaus");
  await feld(page, "Passwort wiederholen").fill("Zoe wohnt im Nachbarhaus");
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page).toHaveURL(/\/anmelden\?eingerichtet=1$/);
  await meldeAn(page, daten.zweiterMieter, "Zoe wohnt im Nachbarhaus");
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
});

test("Eingang: Links für Interessenten – offener Link, Link mit PIN, Nachweise als PDF und Foto", async ({ page }) => {
  const antwort = await page.goto(daten.offenerLink);
  expect(antwort!.status()).toBe(200);
  expect(antwort!.headers()).toMatchObject({ "referrer-policy": "no-referrer", "x-robots-tag": expect.stringContaining("noindex") });
  await expect(page.getByRole("button", { name: /speichern|absenden|senden/i }).first()).toBeVisible();

  await page.goto(daten.pinLink);
  await page.getByLabel(/^PIN/).fill(daten.pin);
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nachweise und Vertragsdaten" })).toBeVisible();
  const formular = page.locator("form").filter({ has: page.getByRole("button", { name: "Einkommensnachweis hochladen" }) });
  const liste = page.getByRole("list", { name: "Hochgeladene Nachweise" });
  for (const [i, datei] of [
    { name: "lohn.pdf", mimeType: "application/pdf", buffer: testPdf(`Lohn ${lauf}`) },
    { name: "lohn.png", mimeType: "image/png", buffer: testPng(60, 40) },
  ].entries()) {
    await formular.locator('input[type="file"]').setInputFiles(datei);
    await formular.getByRole("button", { name: "Einkommensnachweis hochladen" }).click();
    await expect(liste.getByRole("listitem")).toHaveCount(i + 1);
  }
});

test("Eingang: Verwaltung gibt es hier nicht – 404 für Seiten und Schnittstellen, keine Anmeldung mit Verwaltungskonto", async ({ page, request, context }) => {
  // Mit Sitzungs-Cookie, sonst leitet schon die Vorprüfung zur Anmeldung.
  const kopf = { cookie: `authjs.session-token=${daten.verwaltungsSitzung}` };
  for (const pfad of ["/wohnobjekte", "/dokumente", "/einstellungen", "/datei/dokument/x", "/uebergaben/x/drucken", "/api/v1/uebersicht", "/api/v1/wohnobjekte", "/api/dokumente/x/datei", "/api/belege/export", "/api/auth/session", "/api/gmail/callback"]) {
    expect((await request.get(pfad, { headers: kopf, maxRedirects: 0 })).status(), pfad).toBe(404);
  }
  for (const pfad of ["/api/mcp", "/api/teilen", "/api/mcp/upload/x"]) expect((await request.post(pfad, { headers: kopf, data: {} })).status(), pfad).toBe(404);
  expect(await (await request.get("/manifest.webmanifest")).json()).not.toHaveProperty("share_target");

  // Dieselbe Meldung wie bei einer Adresse, zu der es kein Konto gibt.
  const admin = (process.env.ADMIN_EMAILS ?? "").split(",")[0].trim();
  for (const email of [admin, `niemand-${lauf}@example.com`]) {
    await meldeAn(page, email, "irgendein Passwort");
    await expect(page.getByText(ABGELEHNT)).toBeVisible();
  }

  // Eine gültige Sitzung der Verwaltung zählt hier nicht, auch wenn jemand ihr Cookie mitbringt.
  await context.addCookies([{ name: "authjs.session-token", value: daten.verwaltungsSitzung, url: page.url() }]);
  for (const pfad of ["/mein", "/mein/konto", "/"]) {
    await page.goto(pfad);
    await expect(page, pfad).toHaveURL(/\/anmelden$/);
    await expect(page.getByRole("heading", { name: "Als Mieter anmelden" })).toBeVisible();
  }
});
