// Gruppe „mieter“: das Mieter-Image (npm run build:mieter) als fertiger Build – so, wie es im zweiten
// Image läuft, nicht als Entwicklungsserver. Was die Verwaltung sonst anlegt (Links, Einladung), kommt aus e2e/mieter-daten.ts.

import type { Page } from "@playwright/test";
import { base32Dekodieren, hotp, zeitschritt } from "../src/server/anmeldung/totp";
import { testPdf } from "../src/server/dienste/test-pdf";
import { testPng } from "../src/server/pdf/test-hilfe";
import type { MieterDaten } from "./mieter-daten";
import { expect, sendeOhneReact, test, verlasseRuhig, vorDerHydrierung, warteAufHydrierung } from "./fixtures";
import { dokumentTitel, lauf, mieterEmail, mieterName, mieterPasswort, mietverhaeltnisPfad } from "./grundlage";
import { erinnerungslauf, feld, inDatenbank, ladeUnfertig, zeigeHinweis } from "./hilfen";

const daten = JSON.parse(process.env.DURCHLAUF_MIETER || "{}") as MieterDaten;
const ABGELEHNT = "E-Mail-Adresse oder Passwort sind falsch, oder der Zugang ist gesperrt.";

async function meldeAn(page: Page, email: string, passwort: string) {
  await page.goto("/anmelden");
  await feld(page, "E-Mail-Adresse").fill(email);
  await feld(page, "Passwort").fill(passwort);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
}

test("Mieter-Image: Mieter meldet sich an, öffnet ein Dokument, meldet einen Schaden mit Foto, ergänzt ihn und meldet sich ab", async ({ page }) => {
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

  // Paket „suche“: Leiste und Suche der Verwaltung gibt es hier nicht, auch nicht am Handy.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("[data-handyleiste], [data-schnellsuche]")).toHaveCount(0);
  expect((await page.request.post("/api/suche/vorschlaege", { data: { q: "WE" } })).status()).toBe(404);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/mein/konto");
  await expect(page.getByTestId("mieter-mitteilungen")).toBeVisible();
  await page.getByRole("button", { name: "Abmelden" }).first().click();
  await expect(page).toHaveURL(/\/anmelden/);
  await page.goto("/mein");
  await expect(page).toHaveURL(/\/anmelden$/);
});

// Paket „formpost“
test("Mieter-Image: Anmeldung und PIN vor dem Laden der Skripte abschicken – nichts davon steht in einer Adresse", async ({ browser }) => {
  const { ctx, page, anfragen, gibFrei } = await vorDerHydrierung(browser, MIETER);
  const ohneGeheimnis = () => expect(anfragen.filter((a) => /passwort|[?&](email|pin)=/i.test(a) || a.includes(encodeURIComponent(mieterPasswort)) || a.includes(daten.pin))).toEqual([]);

  // Ein Browser, der trotz Sperre abschickt: POST, dann dieselbe Seite wie neu geladen.
  for (const [adresse, name, wert, knopf] of [["/anmelden", "passwort", mieterPasswort, "Anmelden"], [daten.pinLink, "pin", daten.pin, "Weiter"]]) {
    await page.goto(adresse, { waitUntil: "domcontentloaded" });
    const formular = page.locator("form").filter({ has: page.locator(`input[name="${name}"]`) });
    await formular.locator(`input[name="${name}"]`).fill(wert);
    await expect(formular.getByRole("button", { name: knopf, exact: true })).toBeDisabled();
    await sendeOhneReact(formular);
    await expect(page).toHaveURL(`${MIETER}${adresse}`);
    await expect(formular.locator(`input[name="${name}"]`)).toHaveValue("");
    expect(anfragen).toContain(`POST ${MIETER}${adresse}`);
    ohneGeheimnis();
  }

  // Der übliche Fall: Die Eingabetaste bleibt ohne Wirkung, bis die Seite bereit ist; die Eingaben bleiben stehen.
  await page.goto("/anmelden", { waitUntil: "domcontentloaded" });
  anfragen.length = 0;
  await feld(page, "E-Mail-Adresse").fill(mieterEmail);
  await feld(page, "Passwort").fill(mieterPasswort);
  await feld(page, "Passwort").press("Enter");
  await page.waitForTimeout(500);
  expect(anfragen.filter((a) => a.includes("/anmelden"))).toEqual([]);
  gibFrei();
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
  ohneGeheimnis();
  await ctx.close();
});

// Paket „klicks“: Die Reiter sind Links mit eigener Adresse; sie wirken auch, bevor die Seite bereit ist, und ganz ohne JavaScript.
test("Mieter-Image: Reiter ohne JavaScript und vor der Hydrierung; danach wechseln sie ohne Laden; Aufklappen wird nachgeholt", async ({ page, browser }) => {
  await meldeAn(page, mieterEmail, mieterPasswort);
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
  const mein = new URL(page.url()).pathname;
  const reiter = page.getByRole("tab");
  const adressen = await reiter.evaluateAll((l) => l.map((a) => a.getAttribute("href")!));
  expect(adressen.map((a) => a.replace(`${mein}?reiter=`, ""))).toEqual(expect.arrayContaining(["uebersicht", "schaeden", "dokumente", "abrechnungen", "kontakte", "uebergaben"]));

  // Mit JavaScript: kein Laden, kein neuer Eintrag im Verlauf; Pfeil- und Leertaste wie bisher.
  // Erst wenn React die Reiter übernommen hat und nichts mehr lädt: Vorher folgte der Browser dem Link und lüde die Seite neu.
  await warteAufHydrierung(page);
  await page.waitForLoadState("networkidle");
  let anfragen = 0;
  const zaehle = () => anfragen++;
  page.on("request", zaehle);
  await page.getByRole("tab", { name: /^Dokumente/ }).click();
  await expect(page.getByRole("tab", { name: /^Dokumente/ })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/\?reiter=dokumente$/);
  await expect(page.getByRole("link", { name: `${dokumentTitel} herunterladen` })).toBeVisible();
  await page.keyboard.press("Home");
  await expect(page.getByRole("tab", { name: "Übersicht" })).toBeFocused();
  await expect(page).toHaveURL(/\?reiter=uebersicht$/);
  page.off("request", zaehle);
  expect(anfragen).toBe(0);

  // Vor der Hydrierung: Der Browser folgt dem Link, der Server zeigt den Reiter.
  // Eigener Kontext ohne Service Worker: Der liefert Skripte aus seinem Speicher, an der Verzögerung vorbei.
  const storageState = await page.context().storageState();
  const langsam = await browser.newContext({ serviceWorkers: "block", storageState });
  verlasseRuhig(langsam);
  const frueh = await langsam.newPage();
  await frueh.goto(new URL(mein, page.url()).href);
  const weiter = await ladeUnfertig(frueh, mein);
  await frueh.getByRole("tab", { name: /^Ansprechpartner/ }).click();
  await frueh.waitForURL(/\?reiter=kontakte$/, { waitUntil: "commit" });
  await expect(frueh.getByRole("tab", { name: /^Ansprechpartner/ })).toHaveAttribute("aria-selected", "true");
  await weiter();
  await expect(frueh.getByRole("tab", { name: /^Ansprechpartner/ })).toHaveAttribute("aria-selected", "true");

  // Knöpfe, die nur aufklappen, holt die App auch hier nach (Mietkonto nur mit Freigabe der Verwaltung,
  // hier ab Mietbeginn geführt, damit es ältere Monate gibt).
  const monatsErster = `${new Date().toISOString().slice(0, 8)}01`;
  const freigabe = (ja: boolean) => inDatenbank([['UPDATE "Mietverhaeltnis" SET "mietkontoFuerMieter" = $1, "kontoAb" = $2 WHERE id = $3', [ja, ja ? null : monatsErster, mietverhaeltnisPfad.split("/")[2]]]]);
  await freigabe(true);
  try {
    const bereit = await ladeUnfertig(frueh, `${mein}?reiter=mietkonto`);
    const mehr = frueh.getByRole("button", { name: /^Weitere anzeigen/ }).first();
    await mehr.click();
    await expect(mehr).toHaveAttribute("aria-busy", "true");
    await bereit();
    await expect(frueh.getByRole("list", { name: "Ältere Monate" }).first()).toBeVisible();
    await expect(frueh.locator("[data-klick-wartet]")).toHaveCount(0);
  } finally {
    await freigabe(false);
    await langsam.close();
  }

  // Ganz ohne JavaScript: jeder Reiter lässt sich öffnen.
  const ohne = await browser.newContext({ javaScriptEnabled: false, storageState });
  try {
    const seite = await ohne.newPage();
    await seite.goto(new URL(mein, page.url()).href);
    for (const adresse of adressen) {
      await seite.locator(`[role=tab][href="${adresse}"]`).click();
      await expect(seite).toHaveURL(new URL(adresse, page.url()).href);
      await expect(seite.locator("[role=tab][aria-selected=true]")).toHaveAttribute("href", adresse);
      await expect(seite.locator("[role=tabpanel]:not([hidden])")).toHaveCount(1);
      await expect(seite.locator("[role=tabpanel]:not([hidden])")).toHaveAttribute("aria-labelledby", (await seite.locator("[role=tab][aria-selected=true]").getAttribute("id"))!);
    }
  } finally {
    await ohne.close();
  }
});

test("Mieter-Image: Einladung annehmen und mit dem neuen Passwort anmelden", async ({ page }) => {
  await page.goto(daten.einladung);
  await feld(page, "Neues Passwort").fill("Zoe wohnt im Nachbarhaus");
  await feld(page, "Passwort wiederholen").fill("Zoe wohnt im Nachbarhaus");
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page).toHaveURL(/\/anmelden\?eingerichtet=1$/);
  await meldeAn(page, daten.zweiterMieter, "Zoe wohnt im Nachbarhaus");
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
});

test("Mieter-Image: Links für Interessenten – offener Link, Link mit PIN, Nachweise als PDF und Foto", async ({ page }) => {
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

test("Mieter-Image: Verwaltung gibt es hier nicht – 404 für Seiten und Schnittstellen, keine Anmeldung mit Verwaltungskonto", async ({ page, request, context }) => {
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

/** Verwaltung mit gesetzter Mieter-Adresse, neben dem Mieter-Image an derselben Datenbank (e2e/lauf.mjs). */
const VERWALTUNG = process.env.DURCHLAUF_VERWALTUNG ?? "";
const MIETER = process.env.DURCHLAUF_BASIS ?? "";

async function alsAdminInDerVerwaltung(page: Page) {
  await page.goto(`${VERWALTUNG}/anmelden`);
  await expect(page.getByText("Mieterinnen und Mieter melden sich unter")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Als Mieter anmelden" })).toHaveCount(0);
  await page.getByRole("button", { name: "Als Test-Admin anmelden" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/");
}

test("Verwaltung mit Mieter-Adresse: alte Wege zeigen auf die neue Adresse, Dateien und Schreibendes 404", async ({ page, request }) => {
  for (const [pfad, ziel] of [["/mein", "/mein"], [daten.offenerLink, daten.offenerLink], [`${daten.offenerLink}?x=1`, daten.offenerLink], ["/einladung/kurz", ""]]) {
    const antwort = await page.goto(`${VERWALTUNG}${pfad}`);
    expect(antwort!.headers()["referrer-policy"]).toBe("no-referrer");
    await expect(page.getByRole("heading", { name: "Diese Seite hat eine neue Adresse" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Zur neuen Adresse" })).toHaveAttribute("href", `${MIETER}${ziel}`);
  }
  await page.goto(`${VERWALTUNG}${daten.offenerLink}`);
  await page.getByRole("link", { name: "Zur neuen Adresse" }).click();
  await expect(page).toHaveURL(`${MIETER}${daten.offenerLink}`);
  await expect(page.getByRole("button", { name: /speichern|absenden|senden/i }).first()).toBeVisible();
  expect((await request.get(`${VERWALTUNG}/api/mein/dokumente/x/datei`)).status()).toBe(404);
  expect((await request.post(`${VERWALTUNG}${daten.offenerLink}`, { data: {} })).status()).toBe(404);
});

/** Haken „Für Mieter freigeben“ am geöffneten Dokument. */
async function setzeFreigabe(page: Page, frei: boolean) {
  await page.getByRole("button", { name: "Bearbeiten" }).click();
  const dialog = page.getByRole("dialog", { name: "Dokument bearbeiten" });
  await dialog.getByRole("checkbox", { name: /Für Mieter freigeben/ }).setChecked(frei);
  await dialog.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test("Getrennte Dateien: Foto des Mieters kommt in der Verwaltung an; ein freigegebenes Dokument erscheint und verschwindet wieder", async ({ page, browser }) => {
  const mieterKontext = await browser.newContext({ baseURL: MIETER, locale: "de-DE", timezoneId: "Europe/Berlin" });
  verlasseRuhig(mieterKontext);
  const mieter = await mieterKontext.newPage();
  await meldeAn(mieter, mieterEmail, mieterPasswort);
  await expect(mieter).toHaveURL(/\/mein\/[^/]+$/);
  const mein = new URL(mieter.url()).pathname;
  const titel = `Heizkörper kalt ${lauf}`;
  await mieter.goto(`${mein}/schaeden/neu`);
  const melden = mieter.getByRole("form", { name: "Schaden melden" });
  await feld(melden, "Was ist beschädigt?").fill(titel);
  await feld(melden, "Beschreibung").fill("Wird nicht warm.");
  await melden.getByLabel("Fotos vom Gerät").setInputFiles({ name: "heizung.png", mimeType: "image/png", buffer: testPng(64, 48) });
  await expect(melden.getByText("1 von höchstens 6")).toBeVisible();
  await melden.getByRole("button", { name: "Meldung senden" }).click();
  await expect(mieter).toHaveURL(/\/schaeden\/[^/]+\?gemeldet=1$/);
  const breite = (p: Page) => p.getByTestId("schaden-fotos").getByRole("img").evaluate((b) => (b as HTMLImageElement).naturalWidth).catch(() => 0);
  await expect.poll(() => breite(mieter)).toBeGreaterThan(0);
  const schadenId = new URL(mieter.url()).pathname.split("/").at(-1)!;

  await alsAdminInDerVerwaltung(page);
  await expect
    .poll(async () => {
      await page.goto(`${VERWALTUNG}/schaeden/${schadenId}`);
      return page.getByTestId("schaden-fotos").getByRole("img").count();
    }, { timeout: 60_000 })
    .toBe(1);
  await expect.poll(() => breite(page)).toBeGreaterThan(0);
  // Nach der Übernahme kommt es für den Mieter aus der Freigabe.
  await mieter.reload();
  await expect.poll(() => breite(mieter)).toBeGreaterThan(0);

  // Dokument freigeben und die Freigabe zurücknehmen, über die Oberfläche der Verwaltung
  await page.goto(`${VERWALTUNG}${daten.internesDokument}`);
  const pfad = `/api/mein/dokumente/${daten.internesDokument.split("/").at(-1)}/datei`;
  const status = async () => (await mieterKontext.request.get(`${MIETER}${pfad}`)).status();
  expect(await status()).toBe(404);
  await setzeFreigabe(page, true);
  await expect.poll(status, { timeout: 60_000 }).toBe(200);
  await mieter.goto(`${mein}?reiter=dokumente`);
  await expect(mieter.getByRole("link", { name: `Nachtrag ${lauf} herunterladen` })).toBeVisible();
  await setzeFreigabe(page, false);
  await expect.poll(status, { timeout: 60_000 }).toBe(404);
  await mieter.reload();
  await expect(mieter.getByRole("link", { name: `Nachtrag ${lauf} herunterladen` })).toHaveCount(0);
  await mieterKontext.close();
});

// Paket „luecken3“: Statt 100 MB hochzuladen, steht ein großes Foto in der Datenbank, dessen Datei nie ankam.
test("Voller Speicher für neue Dateien: Der Mieter bekommt eine Meldung und sendet ohne Foto, die Verwaltung sieht einen Hinweis", async ({ page, browser }) => {
  const mieterKontext = await browser.newContext({ baseURL: MIETER, locale: "de-DE", timezoneId: "Europe/Berlin" });
  verlasseRuhig(mieterKontext);
  const mieter = await mieterKontext.newPage();
  await meldeAn(mieter, mieterEmail, mieterPasswort);
  await expect(mieter).toHaveURL(/\/mein\/[^/]+$/);
  await mieter.goto(`${new URL(mieter.url()).pathname}/schaeden/neu`);
  const melden = mieter.getByRole("form", { name: "Schaden melden" });
  await feld(melden, "Was ist beschädigt?").fill(`Fenster undicht ${lauf}`);
  await feld(melden, "Beschreibung").fill("Es zieht.");
  await melden.getByRole("button", { name: "Meldung senden" }).click();
  await expect(mieter).toHaveURL(/\/schaeden\/[^/]+\?gemeldet=1$/);
  const schadenId = new URL(mieter.url()).pathname.split("/").at(-1)!;
  const wartend = `voll-${lauf}`;
  await inDatenbank([[`INSERT INTO "SchadenFoto" (id, "schadenId", "vomMieter", dateiname, "mimeTyp", groesse, sha256, reihenfolge, "imEingang") VALUES ($1, $2, true, 'foto-1.jpg', 'image/jpeg', 104857600, $3, 1, true)`, [wartend, schadenId, "0".repeat(64)]]]);

  await feld(mieter, "Ergänzung").fill("Mit Bild.");
  await mieter.getByLabel("Fotos vom Gerät").setInputFiles({ name: "fenster.png", mimeType: "image/png", buffer: testPng(60, 40) });
  await expect(mieter.getByText("1 von höchstens 6")).toBeVisible();
  await mieter.getByRole("button", { name: "Ergänzung senden" }).click();
  await expect(mieter.getByText("Der Speicher für neue Dateien ist gerade voll.", { exact: false })).toBeVisible();
  await expect(feld(mieter, "Ergänzung")).toHaveValue("Mit Bild.");

  erinnerungslauf();
  await alsAdminInDerVerwaltung(page);
  await page.goto(`${VERWALTUNG}/was-steht-an`);
  const hinweis = page.getByRole("link", { name: "Dateien von Mietern wurden abgelehnt" });
  await zeigeHinweis(hinweis);
  await hinweis.click();
  await expect(page).toHaveURL(/\/einstellungen\/mieter-adresse#eingang$/);
  await expect(page.locator("#eingang")).toContainText("Dateien wurden abgelehnt, zuletzt am");
  await expect(page.locator("#eingang")).toContainText("100 MB");

  await inDatenbank([[`DELETE FROM "SchadenFoto" WHERE id = $1`, [wartend]]]);
  await mieter.getByRole("button", { name: "Ergänzung senden" }).click();
  await expect(mieter.getByTestId("schaden-fotos").getByRole("img")).toHaveCount(1);
  await mieterKontext.close();
});

test("Verwaltung mit Mieter-Adresse: Mieterbereich ansehen – nur lesen, einmal; neue Links tragen die Mieter-Adresse", async ({ page, context }) => {
  await alsAdminInDerVerwaltung(page);
  await page.goto(`${VERWALTUNG}${mietverhaeltnisPfad}`);
  await page.getByRole("button", { name: `Mieterbereich von ${mieterName} ansehen` }).click();
  const link = page.getByRole("dialog", { name: "Mieterbereich ansehen" }).getByRole("link", { name: "In neuem Fenster öffnen" });
  const url = (await link.getAttribute("href"))!;
  expect(url.startsWith(`${MIETER}/ansicht/`)).toBe(true);
  const [fenster] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(fenster).toHaveURL(url);
  await fenster.getByRole("button", { name: "Ansicht öffnen" }).click();
  await expect(fenster).toHaveURL(/\/mein\/[^/]+$/);
  const mein = new URL(fenster.url()).pathname;
  const banner = fenster.getByTestId("ansicht-der-verwaltung");
  await expect(banner).toContainText("Ansicht der Verwaltung – nur lesen");
  await expect(fenster.getByRole("link", { name: "Schaden melden" })).toHaveCount(0);
  await fenster.goto(`${MIETER}${mein}?reiter=dokumente`);
  const datei = (await fenster.getByRole("link", { name: `${dokumentTitel} herunterladen` }).getAttribute("href"))!;
  expect((await fenster.request.get(`${MIETER}${new URL(datei, MIETER).pathname}`)).status()).toBe(200);
  await fenster.goto(`${MIETER}${mein}/schaeden/neu`);
  await expect(fenster.getByText("Hier lässt sich nichts ändern.", { exact: false })).toBeVisible();
  await expect(fenster.getByRole("button", { name: "Meldung senden" })).toHaveCount(0);
  await fenster.goto(`${MIETER}/mein/konto`);
  await expect(banner).toBeVisible();
  await expect(fenster.getByRole("button", { name: /Passwort|einrichten|einschalten/i })).toHaveCount(0);
  await fenster.goto(url);
  await expect(fenster.getByText("abgelaufen oder schon benutzt", { exact: false })).toBeVisible();
  await fenster.goto(`${MIETER}/mein`);
  await fenster.getByRole("button", { name: "Abmelden" }).first().click();
  await expect(fenster).toHaveURL(/\/anmelden$/);
  await fenster.goto(`${MIETER}/mein`);
  await expect(fenster).toHaveURL(/\/anmelden$/);
  await fenster.close();

  // Übersicht offener Links; neu erzeugen macht den alten ungültig und nennt die Mieter-Adresse.
  await page.goto(`${VERWALTUNG}/einstellungen/mieter-adresse`);
  await expect(page.getByText(new URL(MIETER).host).first()).toBeVisible();
  await expect(page.locator("#interessenten").getByText("Offener Link").first()).toBeVisible();
  await page.goto(`${VERWALTUNG}${mietverhaeltnisPfad}`);
  await page.getByRole("button", { name: "Passwort zurücksetzen" }).click();
  const feldMitLink = page.getByRole("textbox", { name: "Einladungslink" });
  expect((await feldMitLink.inputValue()).startsWith(`${MIETER}/einladung/`)).toBe(true);
  await page.goto(`${VERWALTUNG}/einstellungen/mieter-adresse`);
  const liste = page.getByRole("list", { name: "Offene Einladungslinks für Mieter" });
  await expect(liste.getByRole("listitem").filter({ hasText: mieterName })).toContainText("Passwort zurücksetzen");
  await liste.getByRole("listitem").filter({ hasText: mieterName }).getByRole("button", { name: "Neuen Link erzeugen" }).click();
  expect((await feldMitLink.inputValue()).startsWith(`${MIETER}/einladung/`)).toBe(true);
});

// Paket „luecken2“: Der Faktor entsteht mit dem Geheimnis des Mieter-Images; die Verwaltung kann ihn nicht lesen, aber zurücksetzen.
test("Zweiten Faktor zurücksetzen: Mieter richtet ihn ein, die Verwaltung setzt ihn mit Rückfrage zurück, danach genügt das Passwort", async ({ page }) => {
  await alsAdminInDerVerwaltung(page);
  const knopf = page.getByRole("button", { name: "Zweiten Faktor zurücksetzen" });
  await page.goto(`${VERWALTUNG}${mietverhaeltnisPfad}`);
  await expect(page.getByRole("button", { name: "Passwort zurücksetzen" })).toBeVisible();
  await expect(knopf).toHaveCount(0);

  await meldeAn(page, mieterEmail, mieterPasswort);
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
  await page.goto("/mein/konto");
  await page.getByRole("button", { name: "Zweiten Faktor einrichten" }).click();
  const geheimnis = await page.locator("p.font-mono").innerText();
  await feld(page, "Code aus der App").fill(hotp(base32Dekodieren(geheimnis), zeitschritt()));
  await page.getByRole("button", { name: "Bestätigen und aktivieren" }).click();
  await expect(page.getByText("Der zweite Faktor ist eingerichtet.", { exact: false })).toBeVisible();

  await page.goto(`${VERWALTUNG}${mietverhaeltnisPfad}`);
  const dialog = page.getByRole("dialog", { name: `Zweiten Faktor von ${mieterName} zurücksetzen?` });
  await knopf.click();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(dialog).toBeHidden();
  await knopf.click();
  await dialog.getByRole("button", { name: "Zweiten Faktor zurücksetzen" }).click();
  await expect(dialog).toBeHidden();
  await expect(knopf).toHaveCount(0);

  // Die Sitzung ist beendet; das Passwort gilt weiter, ein Code wird nicht mehr verlangt.
  await page.goto(`${MIETER}/mein/konto`);
  await expect(page).toHaveURL(/\/anmelden$/);
  await meldeAn(page, mieterEmail, mieterPasswort);
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
  await page.goto("/mein/konto");
  await expect(page.getByRole("button", { name: "Zweiten Faktor einrichten" })).toBeVisible();
});
