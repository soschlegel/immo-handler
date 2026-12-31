// Browser-Durchlauf, Gruppe „personen“: eingeschränkte Personen, Erinnerungen, erster Tag und Einrichten, Schäden aus Sicht von
// Mieter und Verwaltung, Mitteilungen aufs Gerät, Adressbuch.

import { randomUUID } from "node:crypto";
import { testPng } from "../src/server/pdf/test-hilfe";
import { beobachte, expect, test, verlasseRuhig } from "./fixtures";
import { hausName, lauf, mieterEmail, mieterPasswort, objektName, wohnungName, wohnungPfad } from "./grundlage";
import { A4_VERHAELTNIS, alsAdmin, bildVerhaeltnisse, blattFoto, dialogAbschicken, erinnerungslauf, feld, formular, legeInDenEingang, mvReiter, inDatenbank, nachgestelltesAbonnement, waehleOrt, zeigeHinweis, ladeHoch } from "./hilfen";

// Paket „startseite“: Die dringendste Aufgabe steht oben, der Knopf führt zum hervorgehobenen Eintrag, „Erledigt“ mit Rückweg; auch in „Was steht an“.
// Steht am Anfang der Gruppe, damit noch keine anderen Aufgaben da sind, die sie bündeln würden.
test("Als Nächstes: dringende Aufgabe oben, Sprung mit Hervorhebung, Erledigt und Rückgängig, auch unter „Was steht an“ und am Handy", async ({ page }) => {
  const titel = `Dachrinne ${lauf}`;
  const tag = (abstand: number) => new Date(Date.now() + abstand * 24 * 3600 * 1000).toISOString().slice(0, 10);
  await alsAdmin(page);
  // Zeilen über der Grenze der Kurzliste: Das Ziel des Sprungs ist zuerst eingeklappt.
  for (const [name, faellig] of [[titel, tag(-3)], ...Array.from({ length: 6 }, (_, i) => [`Später ${i} ${lauf}`, tag(40 + i)])]) {
    await page.goto(`${wohnungPfad}?reiter=vorgaenge`);
    await page.getByRole("button", { name: "Aufgabe anlegen" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Aufgabe anlegen" });
    await feld(dialog, "Titel").fill(name);
    await feld(dialog, "Fällig am").fill(faellig);
    await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const karte = page.locator("[data-als-naechstes]");
  const zeile = karte.locator("[data-naechstes=aufgabe]").filter({ hasText: titel });
  await expect(zeile).toBeVisible();
  await expect(zeile).toContainText("überfällig seit");
  expect(await karte.locator("[data-naechstes]").count()).toBeLessThanOrEqual(5);
  await expect(page.getByRole("heading", { name: "Offene Aufgaben" }).locator("xpath=ancestor::div[2]").getByText(titel)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const knopf of await zeile.locator("a, button").all()) expect((await knopf.boundingBox())!.height).toBeGreaterThanOrEqual(40);

  // Der Knopf führt auf die Seite der Aufgabe
  await zeile.getByRole("link", { name: /^Aufgabe öffnen/ }).click();
  await expect(page).toHaveURL(/\/aufgaben\/[^/?#]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(titel);
  // Ein Sprung in die Liste zeigt den Eintrag: im Bild, über der Leiste unten und hervorgehoben
  await page.goto(`${wohnungPfad}?reiter=vorgaenge#aufgabe-${new URL(page.url()).pathname.split("/").at(-1)}`);
  const eintrag = page.locator("[id^=aufgabe-]").filter({ hasText: titel });
  await expect(eintrag).toBeInViewport({ ratio: 1 });
  await expect.poll(() => eintrag.evaluate((el) => el.getAnimations().some((a) => a.id === "ziel"))).toBe(true);
  // Eingeklapptes klappt der Sprung auf
  const letzte = page.locator("[id^=aufgabe-]").filter({ hasText: `Später 5 ${lauf}` });
  await expect(letzte).toBeHidden();
  await page.goto(`${wohnungPfad}?reiter=vorgaenge#${await letzte.getAttribute("id")}`);
  await expect(letzte).toBeInViewport();

  // Erledigen und zurück
  await page.goto("/");
  await zeile.getByRole("button", { name: /als erledigt markieren/ }).click();
  await expect(zeile).toHaveCount(0);
  const status = page.getByRole("status");
  await status.getByRole("button", { name: "Rückgängig machen" }).click();
  await expect(status.getByText("Wieder offen")).toBeVisible();
  await expect(zeile).toBeVisible();

  // „Was steht an“: „Erledigt“ neben „Als gelesen“; danach ist der Hinweis ohne neuen Lauf weg
  erinnerungslauf();
  await page.goto("/was-steht-an");
  const hinweis = page.locator("li[data-hinweis=aufgabe]").filter({ hasText: titel });
  await zeigeHinweis(hinweis);
  await expect(hinweis.getByRole("button", { name: "Als gelesen" })).toBeVisible();
  await hinweis.getByRole("button", { name: /als erledigt markieren/ }).click();
  await expect(hinweis).toHaveCount(0);
  await page.goto("/");
  await expect(karte).toBeVisible();
  await expect(zeile).toHaveCount(0);
});

// Paket „feinschliff“: gleichartige Hinweise in einer Zeile; „Als gelesen“ gilt allen darin, die Glocke zählt einzeln, ein Sprung klappt auf.
test("Was steht an: drei fällige Aufgaben stehen in einer Zeile, aufklappen, gemeinsam gelesen mit Rückweg, Sprung zum einzelnen Hinweis", async ({ page }) => {
  const namen = [1, 2, 3].map((n) => `Bündel ${n} ${lauf}`);
  const wohnung = wohnungPfad.split("/").at(-1)!;
  await inDatenbank(namen.map((titel) => ['INSERT INTO "Aufgabe" (id, titel, "wohnungId", "faelligAm", "geaendertAm") VALUES ($1, $2, $3, current_date - 5, now())', [randomUUID(), titel, wohnung]]));
  try {
    await alsAdmin(page);
    erinnerungslauf();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/was-steht-an");
    const einzeln = page.locator("li[data-hinweis=aufgabe]").filter({ hasText: namen[1] });
    const buendel = page.locator("li[data-buendel=aufgabe]").filter({ has: page.getByText(namen[1]) });
    await expect(einzeln).toBeHidden();
    const kopf = buendel.getByRole("button", { name: /^\d+ fällige Aufgaben$/ });
    await expect(kopf).toHaveAttribute("aria-expanded", "false");
    const darin = await buendel.locator("li[data-hinweis]").count();
    expect(darin).toBeGreaterThanOrEqual(3);
    await expect(kopf).toHaveText(new RegExp(`^${darin} `));

    const glocke = page.locator('a[href="/was-steht-an"] [data-zaehler]').first();
    const vorher = Number(await glocke.textContent());
    const ungelesen = await buendel.locator("li[data-hinweis]").getByRole("button", { name: "Als gelesen", includeHidden: true }).count();
    await buendel.getByRole("button", { name: /^Als gelesen\s?: \d+ fällige Aufgaben$/ }).click();
    await expect(buendel.getByRole("button", { name: /^Als gelesen/ })).toHaveCount(0);
    if (vorher > ungelesen) await expect(glocke).toHaveText(String(vorher - ungelesen));
    await page.getByRole("status").getByRole("button", { name: "Rückgängig machen" }).click();
    await expect(buendel.getByRole("button", { name: /^Als gelesen\s?: / })).toBeVisible();

    await kopf.click();
    await expect(einzeln.getByRole("button", { name: /als erledigt markieren/ })).toBeVisible();
    await expect(buendel.getByRole("button", { name: /^\d+ .*erledigt/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    // Sprung aus einer Mitteilung oder aus „Als Nächstes“
    const anker = await einzeln.getAttribute("id");
    await page.goto("/hilfe");
    await page.goto(`/was-steht-an#${anker}`);
    await expect(einzeln).toBeInViewport();
    await expect.poll(() => einzeln.evaluate((el) => el.getAnimations().some((a) => a.id === "ziel"))).toBe(true);
  } finally {
    await inDatenbank([['DELETE FROM "Aufgabe" WHERE titel = ANY($1)', [namen]]]);
    erinnerungslauf();
  }
});

// Paket „weiterlaufen“: „Diesmal nicht kündigen“ nimmt den Kündigungstermin weg und bringt ihn mit „Rückgängig machen“ zurück; „Soll weiterlaufen“
// nimmt Marke und Hinweis dauerhaft weg.
test("Vertrag mit Kündigungstermin: diesmal nicht kündigen mit Rückweg, soll weiterlaufen ohne Marke und Hinweis, auch am Handy", async ({ page }) => {
  const name = `Internet ${lauf}`;
  const in20 = new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  await alsAdmin(page);
  await page.goto("/vertraege");
  await page.getByRole("button", { name: "Vertrag anlegen" }).first().click();
  const dialog = formular(page, "Vertrag anlegen");
  await feld(dialog, "Kategorie").selectOption({ label: "Telekommunikation" });
  await feld(dialog, "Bezeichnung").fill(name);
  await feld(dialog, "Ende").fill(in20);
  await feld(dialog, "Kündigungsfrist (Monate)").fill("0");
  await feld(dialog, "Verlängert sich um (Monate)").fill("12");
  await expect(dialog.getByRole("checkbox", { name: /^Soll weiterlaufen/ })).not.toBeChecked();
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(dialog).toBeHidden();
  erinnerungslauf();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const oben = page.locator("[data-als-naechstes] [data-naechstes=vertrag]").filter({ hasText: name });
  const status = page.getByRole("status");
  await expect(oben).toBeVisible();
  for (const knopf of await oben.locator("a, button").all()) expect((await knopf.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await oben.getByRole("button", { name: /diesmal nicht kündigen/ }).click();
  await expect(oben).toHaveCount(0);
  await status.getByRole("button", { name: "Rückgängig machen" }).click();
  await expect(status.getByText("Rückgängig gemacht")).toBeVisible();
  await expect(oben).toBeVisible();

  // „Was steht an“: ohne neuen Lauf des Workers weg und zurück
  await page.goto("/was-steht-an");
  const hinweis = page.locator("li[data-hinweis=vertrag]").filter({ hasText: name });
  await zeigeHinweis(hinweis);
  await hinweis.getByRole("button", { name: /diesmal nicht kündigen/ }).click();
  await expect(hinweis).toHaveCount(0);
  await status.getByRole("button", { name: "Rückgängig machen" }).click();
  await zeigeHinweis(hinweis);

  // Vertragsliste am Handy: beide Wege im Menü der Zeile, später wieder aufhebbar
  await page.goto("/vertraege");
  const zeile = page.getByRole("row").filter({ hasText: name });
  const waehle = async (eintrag: RegExp) => {
    await zeile.getByRole("button", { name: /^Aktionen zu/ }).click();
    await page.getByRole("menuitem", { name: eintrag }).click();
  };
  await expect(zeile.getByText(/^Kündigung bis/)).toBeVisible();
  await waehle(/diesmal nicht kündigen$/);
  await expect(zeile.getByText(/^zum .* nicht kündigen$/)).toBeVisible();
  await expect(zeile.getByText(/^Kündigung bis/)).toHaveCount(0);
  await waehle(/wieder an den Kündigungstermin erinnern$/);
  await expect(zeile.getByText(/^Kündigung bis/)).toBeVisible();
  await waehle(/soll weiterlaufen$/);
  await expect(zeile.getByText("läuft weiter", { exact: true })).toBeVisible();
  await expect(zeile.getByText(/^Kündigung bis/)).toHaveCount(0);

  await page.goto("/vertraege?handeln=ja");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(zeile).toHaveCount(0);
  await page.goto("/was-steht-an");
  await expect(page.getByRole("heading", { level: 1, name: "Was steht an" })).toBeVisible();
  await expect(hinweis).toHaveCount(0);
  await page.goto("/");
  await expect(page.locator("[data-als-naechstes]")).toBeVisible();
  await expect(oben).toHaveCount(0);
});

test.describe("Kette: Eingeschränkte Person und ihre Hinweise", () => {
  test.describe.configure({ mode: "serial" });

  test("Admin richtet eine Person mit eingeschränkter Sicht ein; sie sieht nur ihr Objekt, ein fremdes gibt 404", async ({ page, browser, baseURL }) => {
    await alsAdmin(page);
    const email = `eva-${lauf}@example.com`;
    // Adresse des fremden Hauses (aus dem Schritt „selbstständiges Haus“) für den direkten Aufruf
    await page.goto("/wohnobjekte");
    const fremd = await page.getByRole("link", { name: new RegExp(hausName) }).first().getAttribute("href");
    expect(fremd).toMatch(/^\/wohnobjekte\//);

    await page.goto("/einstellungen/zugang");
    await page.getByRole("link", { name: "Person einladen" }).first().click();
    const dialog = formular(page, "Person einladen");
    await feld(dialog, "E-Mail-Adresse").fill(email);
    await feld(dialog, "Rolle").selectOption({ label: "Bearbeiter" });
    await feld(dialog, "Zugriff").selectOption({ value: "ja" });
    await dialog.getByRole("button", { name: "Freischalten", exact: true }).click();
    await expect(dialog).toBeHidden();
    const zeile = page.getByRole("row").filter({ hasText: email });
    await expect(zeile).toContainText("eingeschränkt");
    await zeile.getByRole("link", { name: "Zugriff" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: email })).toBeVisible();
    await page.getByLabel(`Vera Eigen ${lauf}`).check();
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page.getByText("Gespeichert.")).toBeVisible();
    await page.reload();
    await expect(page.getByText(new RegExp(`sieht 1 Objekt: ${objektName} \\(eigen\\)`)).first()).toBeVisible();

    // Die Person meldet sich an (Test-Anmeldung mit derselben Schranke) und sieht nur ihr Objekt.
    const kontext = await browser.newContext({ baseURL });
    verlasseRuhig(kontext);
    const person = await kontext.newPage();
    await person.goto("/anmelden");
    await person.getByLabel("Test-Adresse").fill(email);
    await person.getByRole("button", { name: "Als Testperson anmelden" }).click();
    await expect(person).toHaveURL((u) => u.pathname === "/");
    await person.goto("/wohnobjekte");
    await expect(person.getByRole("link", { name: new RegExp(objektName) }).first()).toBeVisible();
    await expect(person.getByRole("link", { name: new RegExp(hausName) })).toHaveCount(0);
    await expect(person.getByRole("link", { name: /Lindenhof/ })).toHaveCount(0);
    const antwort = await person.goto(fremd as string);
    expect(antwort?.status()).toBe(404);
    await person.goto("/konto");
    await expect(person.getByText(/Sie sehen 1 Objekt/)).toBeVisible();

    // Paket „vorgang“: Aufgabe am eigenen Objekt mit ihrer E-Mail sichtbar, die am fremden Haus nicht – auch nicht zur Wahl.
    const ids = { eigene: randomUUID(), fremde: randomUUID(), mail: randomUUID(), mailFremd: randomUUID() };
    const wohnungId = wohnungPfad.split("/").pop();
    const neueAufgabe = (spalte: string) => `INSERT INTO "Aufgabe" (id, titel, "${spalte}", "geaendertAm") VALUES ($1, $2, $3, now())`;
    const neueMail = (spalte: string) => `INSERT INTO "Email" (id, "gmailId", "threadId", von, "vonAdresse", an, betreff, datum, text, "${spalte}", "aufgabeId", "geaendertAm") VALUES ($1, $1, $1, 'x@example.com', 'x@example.com', 'y@example.com', $2, now(), '', $3, $4, now())`;
    await inDatenbank([
      [neueAufgabe("wohnungId"), [ids.eigene, `Eigene Sache ${lauf}`, wohnungId]],
      [neueAufgabe("wohnobjektId"), [ids.fremde, `Fremde Sache ${lauf}`, fremd!.split("/").pop()]],
      [neueMail("wohnungId"), [ids.mail, `Post eigen ${lauf}`, wohnungId, ids.eigene]],
      [neueMail("wohnobjektId"), [ids.mailFremd, `Post fremd ${lauf}`, fremd!.split("/").pop(), ids.fremde]],
    ]);
    expect((await person.goto(`/aufgaben/${ids.fremde}`))?.status()).toBe(404);
    await person.goto(`/aufgaben/${ids.eigene}`);
    await expect(person.getByTestId("vorgang-post").getByRole("link", { name: `Post eigen ${lauf}` })).toBeVisible();
    await person.goto(`/postfach/${ids.mail}`);
    await person.waitForLoadState("networkidle");
    await person.getByRole("button", { name: "Zuordnen", exact: true }).click();
    const wahl = person.getByRole("dialog", { name: "E-Mail zuordnen" });
    await expect(feld(wahl, "Vorgang")).toContainText(`Eigene Sache ${lauf}`);
    await feld(wahl, "Vorgang").click();
    await expect(wahl.locator("[data-ortsliste]").last().getByRole("option", { name: new RegExp(`Eigene Sache ${lauf}`) })).toBeVisible();
    await expect(wahl.getByText(`Fremde Sache ${lauf}`)).toHaveCount(0);
    await inDatenbank([
      ['DELETE FROM "Email" WHERE id = ANY($1)', [[ids.mail, ids.mailFremd]]],
      ['DELETE FROM "Aufgabe" WHERE id = ANY($1)', [[ids.eigene, ids.fremde]]],
    ]);
    await kontext.close();
  });

  test("Erinnerungen: Glocke mit Zähler, „Was steht an“, gelesen, Gerät anmelden; erledigte Aufgabe verschwindet; eingeschränkte Person sieht nur ihre Hinweise", async ({ page, browser, baseURL }) => {
    const titel = `Durchlauf-Erinnerung ${lauf}`;
    const gestern = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
    await alsAdmin(page);
    await page.goto(`${wohnungPfad}?reiter=vorgaenge`);
    await page.getByRole("button", { name: "Aufgabe anlegen" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Aufgabe anlegen" });
    await feld(dialog, "Titel").fill(titel);
    await feld(dialog, "Fällig am").fill(gestern);
    await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(dialog).toBeHidden();

    erinnerungslauf();
    await page.goto("/");
    const glocke = page.locator('a[href="/was-steht-an"]').filter({ has: page.locator("[data-zaehler]") }).first();
    await expect(glocke).toBeVisible();
    await glocke.click();
    await expect(page.getByRole("heading", { level: 1, name: "Was steht an" })).toBeVisible();
    const eintrag = page.locator("li[data-hinweis=aufgabe]").filter({ hasText: titel });
    await expect(eintrag.getByRole("link", { name: new RegExp(titel) })).toHaveAttribute("href", /^\/aufgaben\/[^/?#]+$/);
    await zeigeHinweis(eintrag);
    await eintrag.getByRole("button", { name: "Als gelesen" }).click();
    await expect(eintrag.getByRole("button", { name: "Als gelesen" })).toHaveCount(0);
    // Paket „einstieg“: „Rückgängig machen“ in der Rückmeldung setzt den Hinweis wieder auf ungelesen
    const rueckgaengig = page.getByRole("status").getByRole("button", { name: "Rückgängig machen" });
    await expect(rueckgaengig).toBeVisible();
    await rueckgaengig.click();
    await expect(eintrag.getByRole("button", { name: "Als gelesen" })).toBeVisible();
    await expect(page.getByRole("status").getByText("Wieder ungelesen")).toBeVisible();
    await eintrag.getByRole("button", { name: "Als gelesen" }).click();
    await expect(eintrag.getByRole("button", { name: "Als gelesen" })).toHaveCount(0);

    // Mitteilungen auf diesem Gerät mit nachgestelltem Abonnement: anmelden, in der Liste sehen, wieder ausschalten.
    await nachgestelltesAbonnement(page);
    await page.goto("/einstellungen/erinnerungen");
    await page.getByRole("button", { name: "Auf diesem Gerät einschalten" }).click();
    await expect(page.getByText("dieses Gerät", { exact: true })).toBeVisible();
    await expect(page.locator("[data-geraete-zustand=an]")).toBeVisible();
    await page.getByRole("button", { name: "Auf diesem Gerät ausschalten" }).click();
    await expect(page.getByText("Noch kein Gerät.")).toBeVisible();

    // Die eingeschränkte Person (aus dem Schritt davor) sieht den Hinweis zu ihrem Objekt, nichts Fremdes.
    const kontext = await browser.newContext({ baseURL });
    verlasseRuhig(kontext);
    const person = await kontext.newPage();
    await person.goto("/anmelden");
    await person.getByLabel("Test-Adresse").fill(`eva-${lauf}@example.com`);
    await person.getByRole("button", { name: "Als Testperson anmelden" }).click();
    await expect(person).toHaveURL((u) => u.pathname === "/");
    await person.goto("/was-steht-an");
    await zeigeHinweis(person.getByText(titel));
    await expect(person.getByText(hausName)).toHaveCount(0);
    await expect(person.getByText(/Lindenhof|Musterstraße/)).toHaveCount(0);
    await kontext.close();

    // Aufgabe erledigen → nach dem nächsten Lauf ist der Hinweis weg.
    await page.goto(`${wohnungPfad}?reiter=vorgaenge`);
    await page.getByLabel(`Status von „${titel}“`).selectOption("ERLEDIGT");
    await expect(page.getByLabel(`Status von „${titel}“`)).toHaveCount(0);
    erinnerungslauf();
    await page.goto("/was-steht-an");
    await expect(page.getByRole("heading", { level: 1, name: "Was steht an" })).toBeVisible();
    await expect(page.getByText(titel)).toHaveCount(0);
  });
});

// Paket „einstieg“: Einrichten – einen offenen Punkt über seinen Link beheben, eine Prüfung aus- und wieder einblenden,
// Karte der Übersicht wegklicken. Geprüft an der eigenen neuen Einheit (Links über href), nicht an Zählern.
test("Einrichten: Wohnfläche über den Link nachtragen, Punkt verschwindet; Prüfung aus- und einblenden; Karte wegklicken", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: new RegExp(objektName) }).first().click();
  const bezeichnung = `WE ohne Fläche ${lauf}`;
  await page.getByRole("link", { name: /^Einheiten \d/ }).click();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: bezeichnung }, "Anlegen")).toBeHidden();
  const einheitPfad = await page.getByRole("link", { name: bezeichnung, exact: true }).getAttribute("href");
  expect(einheitPfad).toMatch(/^\/wohnungen\//);

  // Übersicht: Karte erscheint (neuer nötiger Punkt), wegklicken
  await page.goto("/");
  const karte = page.locator("[data-einrichtung-karte]");
  await expect(karte).toBeVisible();
  await karte.getByRole("button", { name: "Karte ausblenden" }).click();
  await expect(karte).toHaveCount(0);

  // Einrichten: der Punkt steht mit Link zur Einheit (ggf. unter „Alle … anzeigen“)
  await page.goto("/einrichten");
  await expect(page.getByRole("heading", { level: 1, name: "Einrichten" })).toBeVisible();
  const flaeche = page.locator('[data-pruefung="wohnflaeche"]');
  const link = flaeche.locator(`a[href="${einheitPfad}"]`);
  await expect(link).toHaveCount(1);
  if (!(await link.isVisible())) await flaeche.locator("summary").click();
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: bezeichnung, exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Bearbeiten" }).first().click();
  await expect(await dialogAbschicken(page, "Wohnung bearbeiten", { "Wohnfläche (m²)": "48" }, "Speichern")).toBeHidden();
  await page.goto("/einrichten");
  await expect(page.locator(`[data-pruefung="wohnflaeche"] a[href="${einheitPfad}"]`)).toHaveCount(0);

  // Prüfung „Zähler“ (die neue Einheit hat keinen) aus- und wieder einblenden
  const ausgeblendet = page.locator('[data-bereich="ausgeblendet"] [data-pruefung="zaehler"]');
  if (await ausgeblendet.count()) {
    await ausgeblendet.getByRole("button", { name: /wieder einblenden/ }).click();
    await expect(ausgeblendet).toHaveCount(0);
  }
  const zaehler = page.locator('[data-bereich="zaehler"] [data-pruefung="zaehler"]');
  await expect(zaehler.locator(`a[href="${einheitPfad}?reiter=zaehler"]`)).toHaveCount(1);
  await zaehler.getByRole("button", { name: /ausblenden/ }).click();
  await expect(ausgeblendet).toBeVisible();
  await expect(zaehler).toHaveCount(0);
  await ausgeblendet.getByRole("button", { name: /wieder einblenden/ }).click();
  await expect(zaehler).toBeVisible();
  await expect(ausgeblendet).toHaveCount(0);
});

test("Erster Tag: eingeschränkte Person ohne Objekte sieht den geführten Einstieg und legt ihr erstes Wohnobjekt an; ohne Eigentümer ein Hinweis", async ({ page, browser, baseURL }) => {
  await alsAdmin(page);
  const eigentuemer = `Nora Neu ${lauf}`;
  await page.goto("/eigentuemer");
  await page.getByRole("button", { name: "Eigentümer anlegen" }).first().click();
  await dialogAbschicken(page, "Eigentümer anlegen", { "Name oder Firma": eigentuemer, Anschrift: "Neuweg 1, 10115 Berlin" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: eigentuemer })).toBeVisible();

  const einladen = async (email: string, mitEigentuemer: boolean) => {
    await page.goto("/einstellungen/zugang");
    await page.getByRole("link", { name: "Person einladen" }).first().click();
    const dialog = formular(page, "Person einladen");
    await feld(dialog, "E-Mail-Adresse").fill(email);
    await feld(dialog, "Rolle").selectOption({ label: "Bearbeiter" });
    await feld(dialog, "Zugriff").selectOption({ value: "ja" });
    await dialog.getByRole("button", { name: "Freischalten", exact: true }).click();
    await expect(dialog).toBeHidden();
    if (!mitEigentuemer) return;
    await page.getByRole("row").filter({ hasText: email }).getByRole("link", { name: "Zugriff" }).first().click();
    await page.getByLabel(eigentuemer).check();
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page.getByText("Gespeichert.")).toBeVisible();
  };
  const anmelden = async (email: string) => {
    const kontext = await browser.newContext({ baseURL });
    verlasseRuhig(kontext);
    const person = await kontext.newPage();
    await person.goto("/anmelden");
    await person.getByLabel("Test-Adresse").fill(email);
    await person.getByRole("button", { name: "Als Testperson anmelden" }).click();
    await expect(person).toHaveURL((u) => u.pathname === "/");
    return { kontext, person };
  };

  // Mit Eigentümer: fünf Schritte, der erste führt zu „Wohnobjekt anlegen“ (vorhandener Dialog mit WEG-Auswahl)
  const nora = `nora-${lauf}@example.com`;
  await einladen(nora, true);
  const { kontext, person } = await anmelden(nora);
  const einstieg = person.locator('[data-erster-tag="ja"]');
  await expect(einstieg).toBeVisible();
  await expect(person.getByRole("region", { name: "Kennzahlen" })).toHaveCount(0);
  await expect(einstieg.locator('[data-schritt="objekt"]')).toHaveAttribute("data-stand", "offen");
  await expect(person.locator('a[href="/hilfe#erste-schritte"]').first()).toBeVisible();
  await einstieg.locator('[data-schritt="objekt"] a[href="/wohnobjekte"]').click();
  await expect(person).toHaveURL(/\/wohnobjekte$/);
  const neuesObjekt = `Erstes Haus ${lauf}`;
  await person.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(person, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(person, "Wohnobjekt anlegen", { Name: neuesObjekt, "Straße und Hausnummer": "Neuweg 1", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
  await expect(person.getByRole("heading", { level: 1, name: neuesObjekt, exact: true })).toBeVisible();
  const objektPfad = new URL(person.url()).pathname;
  // Mit Objekt: kein Einstieg mehr auf der Übersicht, aber „Erste Schritte“ auf der Seite Einrichten
  await person.goto("/");
  await expect(person.locator("[data-erster-tag]")).toHaveCount(0);
  await person.goto("/einrichten");
  const schritte = person.locator("[data-erste-schritte]");
  await expect(schritte.locator('[data-schritt="objekt"]')).toHaveAttribute("data-stand", "erledigt");
  await expect(schritte.locator(`[data-schritt="einheit"] a[href="${objektPfad}?reiter=einheiten"]`)).toBeVisible();
  // eigener Punkt sichtbar, nichts Fremdes, keine Betreiber-Punkte
  await expect(person.locator(`[data-pruefung="objekt-ohne-einheit"] a[href="${objektPfad}?reiter=einheiten"]`)).toHaveCount(1);
  await expect(person.getByText(objektName)).toHaveCount(0);
  await expect(person.getByText(/Lindenhof|Betreiber-Angaben/)).toHaveCount(0);
  await kontext.close();

  // Ohne Eigentümer: passender Hinweis statt der Schritte
  const ole = `ole-${lauf}@example.com`;
  await einladen(ole, false);
  const ohne = await anmelden(ole);
  await expect(ohne.person.locator('[data-erster-tag="ohne-eigentuemer"]')).toContainText("für einen Eigentümer handeln");
  await ohne.kontext.close();
});

test.describe("Kette: Nachgetragenes Mietverhältnis", () => {
  test.describe.configure({ mode: "serial" });

  // Paket „einstieg2“: Einladen mit Zuordnung (Eigentümer und Freigabe gleich im Dialog), die Person sieht ihr Objekt und
  // trägt ein altes Mietverhältnis nach: Beginn vor zwei Jahren, „Mietkonto führen ab“ laufender Monat → kein Rückstand
  // aus alten Monaten. Geprüft am eigenen Mietverhältnis dieses Laufs (Saldo und Monate), nicht an Listen.
  test("Erster Tag und Nachtragen: eingeladene Person mit Zuordnung sieht ihr Objekt; Mietverhältnis vor zwei Jahren, Konto ab laufendem Monat ohne alten Rückstand", async ({ page, browser, baseURL }) => {
    await alsAdmin(page);
    const eigentuemer = `Ida Eigen ${lauf}`;
    await page.goto("/eigentuemer");
    await page.getByRole("button", { name: "Eigentümer anlegen" }).first().click();
    await dialogAbschicken(page, "Eigentümer anlegen", { "Name oder Firma": eigentuemer, Anschrift: "Idaweg 1, 10115 Berlin" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: eigentuemer })).toBeVisible();

    // Einladen: „eingeschränkt“ zeigt die Zuordnung; ohne Wahl ein Hinweis, mit Eigentümer und Freigabe keiner
    const ida = `ida-${lauf}@example.com`;
    await page.goto("/einstellungen/zugang");
    await page.getByRole("link", { name: "Person einladen" }).first().click();
    const dialog = formular(page, "Person einladen");
    await feld(dialog, "E-Mail-Adresse").fill(ida);
    await feld(dialog, "Rolle").selectOption({ label: "Bearbeiter" });
    await expect(dialog.locator("[data-einladen-zuordnung]")).toHaveCount(0);
    await feld(dialog, "Zugriff").selectOption({ value: "ja" });
    await expect(dialog.locator("[data-einladen-ohne-zuordnung]")).toBeVisible();
    await dialog.getByLabel(eigentuemer, { exact: true }).check();
    await dialog.getByText("Einzelne Wohnobjekte freigeben (optional)").click();
    await dialog.getByLabel(objektName, { exact: true }).selectOption("LESEN");
    await expect(dialog.locator("[data-einladen-ohne-zuordnung]")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Freischalten", exact: true }).click();
    await expect(dialog).toBeHidden();
    const zeile = page.getByRole("row").filter({ hasText: ida });
    await expect(zeile).toContainText("eingeschränkt");
    await expect(zeile).not.toContainText("ohne Zuordnung");
    // sichtbarer Knopf (schmal steht er unter der Person, breit in der eigenen Spalte); Ziel über die Adresse geprüft
    const zugriff = zeile.getByRole("link", { name: "Zugriff" }).first();
    await expect(zugriff).toHaveAttribute("href", /^\/einstellungen\/zugang\//);
    await zugriff.click();
    await expect(page.getByText(new RegExp(`${objektName} \\(freigegeben, nur lesen\\)`)).first()).toBeVisible();
    await expect(page.locator("[data-zugriff-ohne-zuordnung]")).toHaveCount(0);

    // Erste Anmeldung: das freigegebene Objekt ist sichtbar, ein eigenes lässt sich anlegen
    const kontext = await browser.newContext({ baseURL });
    verlasseRuhig(kontext);
    const person = await kontext.newPage();
    await person.goto("/anmelden");
    await person.getByLabel("Test-Adresse").fill(ida);
    await person.getByRole("button", { name: "Als Testperson anmelden" }).click();
    await expect(person).toHaveURL((u) => u.pathname === "/");
    await person.goto("/wohnobjekte");
    await expect(person.getByRole("link", { name: new RegExp(objektName) }).first()).toBeVisible();
    const haus = `Idas Haus ${lauf}`;
    await person.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
    await feld(formular(person, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
    await dialogAbschicken(person, "Wohnobjekt anlegen", { Name: haus, "Straße und Hausnummer": "Idaweg 3", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
    await expect(person.getByRole("heading", { level: 1, name: haus, exact: true })).toBeVisible();
    await person.getByRole("link", { name: "Einheit anlegen" }).click();
    await expect(await dialogAbschicken(person, "Einheit anlegen", { Bezeichnung: `WE Ida ${lauf}`, "Wohnfläche (m²)": "55" }, "Anlegen")).toBeHidden();
    const einheitPfad = await person.getByRole("link", { name: `WE Ida ${lauf}`, exact: true }).getAttribute("href");
    expect(einheitPfad).toMatch(/^\/wohnungen\//);

    // Mietverhältnis nachtragen: Beginn vor zwei Jahren → Rückfrage mit Vorgabe „laufender Monat“
    const jetzt = new Date();
    const zweiStellen = (z: number) => String(z).padStart(2, "0");
    const beginn = `${jetzt.getFullYear() - 2}-${zweiStellen(jetzt.getMonth() + 1)}-01`;
    const vorgabe = `${jetzt.getFullYear()}-${zweiStellen(jetzt.getMonth() + 1)}-01`;
    await person.goto(`${einheitPfad}?reiter=vermietung`);
    await person.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
    const mvDialog = formular(person, "Mietverhältnis anlegen");
    await feld(mvDialog, "Beginn").fill(`${jetzt.getFullYear()}-${zweiStellen(jetzt.getMonth() + 1)}-01`);
    await expect(mvDialog.locator("[data-konto-ab-frage]")).toHaveCount(0);
    await feld(mvDialog, "Beginn").fill(beginn);
    await expect(mvDialog.locator("[data-konto-ab-frage]")).toBeVisible();
    await expect(feld(mvDialog, "Konto führen ab")).toHaveValue(vorgabe);
    await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("500");
    const mieter = `Nils Nachtrag${lauf}`;
    await feld(mvDialog, "Name").fill(mieter);
    await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mvDialog).toBeHidden();
    await person.getByRole("link", { name: mieter }).first().click();
    await expect(person.getByRole("heading", { level: 1, name: mieter })).toBeVisible();
    await mvReiter(person, "Geld");
    const konto = person.locator('section[aria-labelledby="mietkonto-titel"]');
    await expect(konto.locator("[data-konto-ab]")).toContainText(/ab dem 01\.\d{2}\.\d{4} geführt/);
    // nur der laufende Monat zählt: 500 €, nicht 25 Monate
    await expect(konto.locator("[data-saldo]")).toHaveText(/^[−-]?500,00\s€$/);
    const alterMonat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" }).format(new Date(jetzt.getFullYear() - 2, jetzt.getMonth(), 1));
    await expect(konto.getByText(alterMonat)).toHaveCount(0);
    await kontext.close();
  });

  // Paket „nacharbeit8“: am nachgetragenen Mietverhältnis (Beginn vor zwei Jahren, 500 € im Monat) das Konto ab Mietbeginn führen und
  // alles bezahlen: 25 Monate, davon drei sichtbar.
  test("Mietkonto am Handy: letzte drei Monate, der Rest klappt auf und blättert; Rechnung im Abschnitt „Rechnungen und Belege“; Foto aus dem Eingang zuschneiden", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/mieter?status=alle");
    const pfad = (await page.getByRole("link", { name: `Nils Nachtrag${lauf}` }).first().getAttribute("href"))!;
    expect(pfad).toMatch(/^\/mietverhaeltnisse\//);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${pfad}?reiter=geld`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Konto führen ab …" }).click();
    const ab = page.getByRole("dialog", { name: "Konto führen ab …" });
    await feld(ab, "Konto führen ab (Monat)").fill("");
    await ab.getByRole("button", { name: "Weiter" }).click();
    await ab.getByRole("button", { name: "Übernehmen" }).click();
    await expect(ab).toBeHidden();
    const konto = page.locator('section[aria-labelledby="mietkonto-titel"]');
    // Alles offen: nichts ist eingeklappt.
    await expect(konto.locator("[data-monat]")).toHaveCount(25);
    await expect(konto.getByRole("button", { name: /^Weitere anzeigen/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Mietzahlung erfassen" }).click();
    const zahlung = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
    await feld(zahlung, "Betrag").fill("12500");
    await zahlung.getByRole("button", { name: "Weiter", exact: true }).click();
    await zahlung.getByRole("button", { name: "Erfassen", exact: true }).click();
    await expect(zahlung).toBeHidden();
    await expect(konto.locator("[data-saldo]")).toHaveText(/^0,00\s€$/);
    const sichtbar = konto.locator("[data-monat]:visible");
    await expect(sichtbar).toHaveCount(3);
    await expect(konto.getByText(/^22 Monate bezahlt, zusammen 11\.000,00\s€$/)).toBeVisible();
    await konto.getByRole("button", { name: "Weitere anzeigen (22 Monate)", exact: true }).click();
    await expect(sichtbar).toHaveCount(15);
    await konto.getByRole("button", { name: "Ältere", exact: true }).click();
    await expect(konto.getByText("Seite 2 von 2", { exact: true })).toBeVisible();
    await expect(sichtbar).toHaveCount(13);
    expect(new URL(page.url()).pathname).toBe(pfad);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await konto.getByRole("button", { name: "Weniger anzeigen", exact: true }).click();
    await expect(sichtbar).toHaveCount(3);

    // Rechnung hochladen: eigener Abschnitt
    await mvReiter(page, "Dokumente & Post");
    const dokumente = page.getByRole("region", { name: "Vertrag und Korrespondenz" });
    await dokumente.getByRole("button", { name: "Hochladen", exact: true }).click();
    const hochladen = page.getByRole("dialog", { name: "Dokument hochladen" });
    await feld(hochladen, "Datei").setInputFiles({ name: `rechnung-${lauf}.txt`, mimeType: "text/plain", buffer: Buffer.from(`Rechnung ${lauf}`, "utf8") });
    await feld(hochladen, "Kategorie").selectOption("RECHNUNG");
    await feld(hochladen, "Titel").fill(`Rechnung Schlüssel ${lauf}`);
    await feld(hochladen, "Datum").fill("2026-02-03");
    await ladeHoch(hochladen, `Rechnung Schlüssel ${lauf}`);
    await expect(dokumente.getByRole("rowheader", { name: "Rechnungen und Belege (1)", exact: true })).toBeVisible();
    await expect(dokumente.locator('[data-abschnitt="rechnungen"]').getByRole("link", { name: `Rechnung Schlüssel ${lauf}`, exact: true })).toBeVisible();

    // Foto eines Blatts liegt ungeschnitten im Eingang (wie vom Handy geteilt); beim Zuordnen erscheint der Vorschlag
    await page.goto("/eingang");
    const name = `blatt-${lauf}.jpg`;
    await page.getByRole("button", { name: "Dateien in den Eingang legen" }).click();
    const ablegen = page.getByRole("dialog", { name: "Dateien in den Eingang legen" });
    await ablegen.locator('input[type="file"]').first().setInputFiles(await blattFoto(name));
    await ablegen.getByRole("button", { name: /^Original behalten/ }).click();
    await expect(ablegen.getByText("Das Original bleibt.", { exact: true })).toBeVisible();
    await legeInDenEingang(ablegen);
    const eintrag = page.getByRole("listitem").filter({ hasText: name });
    await eintrag.getByRole("button", { name: "Zuordnen", exact: true }).click();
    const zuordnen = formular(page, "Zuordnen");
    await expect(zuordnen.getByText("Vorschlag: auf das Blatt zugeschnitten und entzerrt.")).toBeVisible();
    await expect(zuordnen.getByRole("img", { name: "Bild nach dem Zuschneiden" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await waehleOrt(zuordnen, "Gehört zu", { objekt: objektName, einheit: wohnungName });
    await feld(zuordnen, "Titel").fill(`Blatt ${lauf}`);
    await zuordnen.getByRole("button", { name: "Zuordnen", exact: true }).click();
    await expect(zuordnen).toBeHidden();
    await expect(eintrag).toHaveCount(0);
    await page.goto(`${wohnungPfad}?reiter=dokumente`);
    await page.getByRole("link", { name: `Blatt ${lauf}`, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Blatt ${lauf}` })).toBeVisible();
    const [verhaeltnis] = await bildVerhaeltnisse(page);
    expect(Math.abs(verhaeltnis / A4_VERHAELTNIS - 1)).toBeLessThan(0.01);
  });
});

// Paket „nachzug“: Ordnet ein Administrator einer Person ein Objekt zu, sieht sie den Hinweis dazu beim nächsten Aufruf
// von „Was steht an“ – ohne Lauf des Workers (`erinnerungslauf()` wird hier bewusst nicht aufgerufen).
test("Admin ordnet einer Person ein Objekt zu → sie sieht sofort ihren Hinweis unter „Was steht an“", async ({ page, browser, baseURL }) => {
  const titel = `Nachzug-Aufgabe ${lauf}`;
  const gestern = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const email = `nachzug-${lauf}@example.com`;
  await alsAdmin(page);
  await page.goto(`${wohnungPfad}?reiter=vorgaenge`);
  await page.getByRole("button", { name: "Aufgabe anlegen" }).first().click();
  const aufgabe = page.getByRole("dialog", { name: "Aufgabe anlegen" });
  await feld(aufgabe, "Titel").fill(titel);
  await feld(aufgabe, "Fällig am").fill(gestern);
  await aufgabe.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(aufgabe).toBeHidden();

  // eingeladen ohne Zuordnung: erste Anmeldung, nichts zu sehen
  await page.goto("/einstellungen/zugang");
  await page.getByRole("link", { name: "Person einladen" }).first().click();
  const dialog = formular(page, "Person einladen");
  await feld(dialog, "E-Mail-Adresse").fill(email);
  await feld(dialog, "Rolle").selectOption({ label: "Betrachter" });
  await feld(dialog, "Zugriff").selectOption({ value: "ja" });
  await dialog.getByRole("button", { name: "Freischalten", exact: true }).click();
  await expect(dialog).toBeHidden();
  const kontext = await browser.newContext({ baseURL });
  verlasseRuhig(kontext);
  const person = await kontext.newPage();
  await person.goto("/anmelden");
  await person.getByLabel("Test-Adresse").fill(email);
  await person.getByRole("button", { name: "Als Testperson anmelden" }).click();
  await expect(person).toHaveURL((u) => u.pathname === "/");
  await person.goto("/was-steht-an");
  await expect(person.getByRole("heading", { level: 1, name: "Was steht an" })).toBeVisible();
  await expect(person.getByText(titel)).toHaveCount(0);

  // Admin gibt das Objekt frei → beim nächsten Aufruf ist der Hinweis da
  await page.getByRole("row").filter({ hasText: email }).getByRole("link", { name: "Zugriff" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: email })).toBeVisible();
  await page.getByLabel(`Freigabe ${objektName}`).selectOption("LESEN");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await person.goto("/was-steht-an");
  await zeigeHinweis(person.locator("li[data-hinweis=aufgabe]").filter({ hasText: titel }));
  await expect(person.locator('a[href="/was-steht-an"] [data-zaehler]').first()).toBeVisible();
  await kontext.close();
});

// Paket „schaeden“: Der Mieter meldet mit Foto, die Verwaltung antwortet, der Mieter sieht Status und Mitteilung, aber nichts Internes.
test("Mieter meldet einen Schaden mit Foto → Verwaltung setzt Status, Handwerker und Kosten → Mieter sieht Status und Mitteilung, keine Kosten", async ({ page, browser, baseURL }) => {
  const titel = `Heizung kalt ${lauf}`;
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin", viewport: { width: 390, height: 844 } });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  const mieter = await ctx.newPage();
  try {
    await mieter.goto("/anmelden");
    await feld(mieter, "E-Mail-Adresse").fill(mieterEmail);
    await feld(mieter, "Passwort").fill(mieterPasswort);
    await mieter.getByRole("button", { name: "Anmelden", exact: true }).click();
    await expect(mieter).toHaveURL(/\/mein\/[^/]+$/);
    await mieter.getByRole("link", { name: "Schaden melden", exact: true }).click();
    await expect(mieter).toHaveURL(/\/schaeden\/neu$/);
    await mieter.waitForLoadState("networkidle");

    const melden = mieter.getByRole("form", { name: "Schaden melden" });
    await expect(melden.getByText(/kein Notruf/)).toHaveCount(0);
    await feld(melden, "Wie eilig ist es?").selectOption("NOTFALL");
    await expect(melden.getByText(/kein Notruf/)).toBeVisible();
    await feld(melden, "Was ist beschädigt?").fill(titel);
    await feld(melden, "Wo in der Wohnung?").fill("Bad");
    await melden.getByRole("button", { name: "Meldung senden" }).click();
    await expect(melden.getByText("Bitte beschreiben, was passiert ist oder nicht funktioniert.")).toBeVisible();
    await feld(melden, "Beschreibung").fill("Seit gestern bleibt alles kalt.");
    await melden.getByLabel("Fotos vom Gerät").setInputFiles({ name: "heizung.png", mimeType: "image/png", buffer: testPng(60, 40) });
    await expect(melden.getByText("1 von höchstens 6")).toBeVisible();
    await melden.getByRole("button", { name: "Meldung senden" }).click();
    await expect(mieter).toHaveURL(/\/mein\/[^/]+\/schaeden\/[^/]+\?gemeldet=1$/);
    await expect(mieter.getByText("Ihre Meldung ist angekommen.", { exact: false })).toBeVisible();
    await expect(mieter.getByTestId("schaden-fotos").getByRole("img")).toHaveCount(1);
    expect(await mieter.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    const meinPfad = new URL(mieter.url()).pathname;
    const schadenId = meinPfad.split("/").pop()!;

    // Verwaltung: Meldung in der Liste, Status mit Notiz und Mitteilung
    await alsAdmin(page);
    await page.goto("/schaeden");
    await page.locator(`a[href="/schaeden/${schadenId}"]`).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(titel);
    await expect(page.getByRole("heading", { level: 1 }).getByText("Notfall", { exact: true })).toBeVisible();
    await expect(page.getByTestId("schaden-fotos").getByRole("img")).toHaveCount(1);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Status und Notiz" }).click();
    const status = page.getByRole("dialog", { name: "Status und Notiz" });
    await feld(status, "Neuer Status").selectOption("IN_PRUEFUNG");
    await feld(status, "Interne Notiz").fill(`Nur intern ${lauf}`);
    await feld(status, "Mitteilung an den Mieter").fill("Morgen früh kommt jemand.");
    await status.getByRole("button", { name: "Eintragen", exact: true }).click();
    await expect(status).toBeHidden();
    await expect(page.getByTestId("schaden-verlauf")).toContainText("Gemeldet → In Prüfung");

    // Handwerker neu anlegen, Kosten buchen
    await page.getByTestId("schaden-vorgang").getByRole("button", { name: "Eintragen", exact: true }).click();
    const vorgang = page.getByRole("dialog", { name: "Handwerker und Termin" });
    await feld(vorgang, "Handwerker").selectOption("neu");
    await feld(vorgang, "Firma").fill(`Heizungsbau ${lauf}`);
    await feld(vorgang, "Kostenschätzung").fill("321");
    await vorgang.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(vorgang).toBeHidden();
    await expect(page.getByTestId("schaden-vorgang")).toContainText(`Heizungsbau ${lauf}`);
    await page.getByRole("button", { name: "Ausgabe buchen" }).click();
    const buchung = page.getByRole("dialog", { name: "Ausgabe zum Schaden buchen" });
    await feld(buchung, "Betrag").fill("298");
    await buchung.getByRole("button", { name: "Buchen", exact: true }).click();
    await expect(buchung).toBeHidden();
    await expect(page.getByTestId("schaden-kosten")).toContainText(/298,00\s€/);

    // Mieter: Status und Mitteilung ja, Internes nein – auch nicht im Quelltext der Seite
    await mieter.goto(meinPfad);
    await expect(mieter.getByRole("heading", { level: 1 }).getByText("In Prüfung", { exact: true })).toBeVisible();
    await expect(mieter.getByTestId("mein-schaden-verlauf")).toContainText("Morgen früh kommt jemand.");
    const quelltext = await (await mieter.request.get(meinPfad)).text();
    for (const intern of [`Nur intern ${lauf}`, `Heizungsbau ${lauf}`, "298,00", "29800", "321,00", "32100"]) expect(quelltext).not.toContain(intern);
    // Die Verwaltungs-Adressen des Fotos und der Seite bleiben ihm verschlossen
    const foto = await mieter.getByTestId("schaden-fotos").getByRole("link").getAttribute("href");
    expect((await mieter.request.get(foto!)).status()).toBe(200);
    expect((await mieter.request.get(foto!.replace("/api/mein/", "/api/"))).status()).toBe(403);
    await mieter.goto(`/schaeden/${schadenId}`);
    await expect(mieter).toHaveURL(/\/mein/);

    // Ergänzung erscheint bei der Verwaltung
    await mieter.goto(meinPfad);
    await mieter.waitForLoadState("networkidle");
    await feld(mieter, "Ergänzung").fill(`Ab acht Uhr da ${lauf}`);
    await mieter.getByRole("button", { name: "Ergänzung senden" }).click();
    await expect(mieter.getByTestId("mein-schaden-verlauf")).toContainText(`Ab acht Uhr da ${lauf}`);
    await expect(feld(mieter, "Ergänzung")).toHaveValue("");
    await page.reload();
    await expect(page.getByTestId("schaden-verlauf")).toContainText(`Ab acht Uhr da ${lauf}`);
    expect(meldungen, "CSP-Verstöße oder Konsolenfehler (Mieter)").toEqual([]);
  } finally {
    await ctx.close();
  }
});

// Paket „nacharbeit6“: Termin und Status erscheinen beim Mieter mit dem Hinweis „Neues“, bis er die Meldung öffnet; wer kommt, sieht er nicht.
test("Mieter sieht Termin und „Neues zu Ihrer Meldung“, bis er sie geöffnet hat", async ({ page, browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin", viewport: { width: 390, height: 844 } });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  const mieter = await ctx.newPage();
  try {
    await mieter.goto("/anmelden");
    await feld(mieter, "E-Mail-Adresse").fill(mieterEmail);
    await feld(mieter, "Passwort").fill(mieterPasswort);
    await mieter.getByRole("button", { name: "Anmelden", exact: true }).click();
    await expect(mieter).toHaveURL(/\/mein\/[^/]+$/);
    const uebersicht = new URL(mieter.url()).pathname;
    await mieter.getByRole("link", { name: "Schaden melden", exact: true }).click();
    await expect(mieter).toHaveURL(/\/schaeden\/neu$/);
    await mieter.waitForLoadState("networkidle");
    const melden = mieter.getByRole("form", { name: "Schaden melden" });
    await feld(melden, "Was ist beschädigt?").fill(`Rolltor klemmt ${lauf}`);
    await feld(melden, "Beschreibung").fill("Es bleibt auf halber Höhe stehen.");
    await melden.getByRole("button", { name: "Meldung senden" }).click();
    await expect(mieter).toHaveURL(/\?gemeldet=1$/);
    const schadenId = new URL(mieter.url()).pathname.split("/").pop()!;
    const ansehen = mieter.getByTestId("neues-zu-meldungen").locator(`a[href$="/schaeden/${schadenId}"]`);
    await expect(mieter.getByTestId("mein-schaden-termin")).toHaveCount(0);
    await mieter.goto(uebersicht);
    await expect(mieter.getByRole("tab", { name: /^Schäden/ })).toBeVisible();
    await expect(ansehen).toHaveCount(0);

    await alsAdmin(page);
    await page.goto(`/schaeden/${schadenId}`);
    await page.waitForLoadState("networkidle");
    await page.getByTestId("schaden-vorgang").getByRole("button", { name: "Eintragen", exact: true }).click();
    const vorgang = page.getByRole("dialog", { name: "Handwerker und Termin" });
    await expect(vorgang).toContainText("nicht aber, wer kommt");
    await feld(vorgang, "Handwerker").selectOption("neu");
    await feld(vorgang, "Firma").fill(`Torbau ${lauf}`);
    await feld(vorgang, "Termin").fill("2030-01-10");
    await feld(vorgang, "von").fill("08:00");
    await feld(vorgang, "bis").fill("10:00");
    await feld(vorgang, "Status danach").selectOption("TERMIN");
    await vorgang.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(vorgang).toBeHidden();

    await mieter.goto(uebersicht);
    await expect(ansehen).toBeVisible();
    await expect(mieter.getByTestId("neues-zu-meldungen")).toContainText(`Neues zu Ihrer Meldung „Rolltor klemmt ${lauf}“ vom`);
    expect(await mieter.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await ansehen.click();
    await expect(mieter.getByTestId("mein-schaden-termin")).toContainText("10.01.2030, zwischen 08:00 und 10:00 Uhr");
    expect(await (await mieter.request.get(new URL(mieter.url()).pathname)).text()).not.toContain(`Torbau ${lauf}`);
    await mieter.waitForLoadState("networkidle");
    // Zurück über den Link: die Übersicht ist neu geladen, der Hinweis weg
    await mieter.getByRole("link", { name: "Übersicht", exact: true }).click();
    await expect(mieter.getByRole("tab", { name: /^Schäden/ })).toBeVisible();
    await expect(ansehen).toHaveCount(0);
    expect(meldungen, "CSP-Verstöße oder Konsolenfehler (Mieter)").toEqual([]);
  } finally {
    await ctx.close();
  }
});

// Paket „kontakte“: allgemeiner Handwerker mit Gewerk → zwei Objekte → Adressbuch (Filter, Handy) → Angebot im Schaden; Dublette.
test("Adressbuch: allgemeinen Handwerker anlegen, zwei Objekten zuordnen, filtern und finden; im Schaden steht er oben", async ({ page }) => {
  const firma = `Blitz Elektro ${lauf}`;
  const nummer = `0341 ${Date.now().toString().slice(-8)}`;
  await alsAdmin(page);
  await page.goto("/kontakte");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Kontakt anlegen" }).click();
  let neu = formular(page, "Kontakt anlegen");
  await expect(feld(neu, "Gilt für")).toContainText("Allgemein");
  await expect(neu.getByRole("checkbox", { name: "Elektro", exact: true })).toHaveCount(0);
  await feld(neu, "Rolle").selectOption("HANDWERKER");
  await neu.getByRole("checkbox", { name: "Elektro", exact: true }).check();
  await neu.getByRole("checkbox", { name: "Dach", exact: true }).check();
  await neu.getByRole("checkbox", { name: /^Bevorzugt/ }).check();
  await feld(neu, "Firma").fill(firma);
  await feld(neu, "Telefon").fill(nummer);
  await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(neu).toBeHidden();

  // Finden über die Nummer in anderer Schreibweise, „allgemein“ als Ort
  const liste = page.getByTestId("adressbuch");
  await page.goto(`/kontakte?ort=allgemein&art=handwerker&suche=${encodeURIComponent(`+49 341/${nummer.slice(5)}`)}`);
  const link = liste.getByRole("link", { name: firma, exact: true });
  await expect(liste.locator("tbody tr")).toHaveCount(1);
  await expect(liste).toContainText("Elektro, Dach");
  const karte = (await link.getAttribute("href"))!;

  // Zwei Objekten zuordnen; je Objekt eigene Freigabe
  await page.goto(karte);
  await page.waitForLoadState("networkidle");
  const objekte = page.getByTestId("kontakt-objekte");
  await expect(objekte).toContainText("Für alle Objekte wählbar");
  for (const name of [objektName, hausName]) {
    await objekte.getByRole("button", { name: "Objekt zuordnen" }).click();
    const dialog = page.getByRole("dialog", { name: "Objekt zuordnen" });
    const auswahl = feld(dialog, "Wohnobjekt");
    await auswahl.click();
    await dialog.locator("[data-ortsliste]").getByRole("option", { name, exact: true }).first().click();
    if (name === hausName) await dialog.getByRole("checkbox", { name: /^Für alle Mieter/ }).check();
    await dialog.getByRole("button", { name: "Zuordnen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(objekte.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(objekte.getByText("für Mieter", { exact: true })).toHaveCount(1);
  await page.reload();
  await expect(objekte.getByRole("listitem")).toHaveCount(2);

  // Im Adressbuch nach Ort und Art filtern; Handy ohne waagerechtes Scrollen
  await page.goto("/kontakte");
  await page.waitForLoadState("networkidle");
  await page.getByRole("checkbox", { name: "Handwerker, Hausmeister und Versorger" }).check();
  await page.getByRole("button", { name: "Anwenden" }).click();
  await expect(page).toHaveURL(/art=handwerker/);
  await waehleOrt(page, "Ort", { objekt: hausName });
  await expect(page).toHaveURL(/ort=wohnobjekt/);
  await expect(page).toHaveURL(/art=handwerker/);
  await expect(link).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(liste.locator('a[href^="tel:"]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });

  // Noch einmal anlegen: Hinweis auf den vorhandenen
  await page.getByRole("button", { name: "Kontakt anlegen" }).click();
  neu = formular(page, "Kontakt anlegen");
  await feld(neu, "Rolle").selectOption("HANDWERKER");
  await feld(neu, "Firma").fill(firma);
  await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(neu.getByTestId("dubletten")).toContainText("gleicher Name");
  await expect(neu.getByTestId("dubletten").locator(`a[href="${karte}"]`)).toBeVisible();
  await neu.getByRole("button", { name: "Abbrechen" }).click();

  // Schaden am Objekt mit passender Kategorie: Er steht als Erster zur Wahl
  await page.goto("/schaeden");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Schaden erfassen" }).click();
  const erfassen = formular(page, "Schaden erfassen");
  await waehleOrt(erfassen, "Ort", { objekt: objektName });
  await feld(erfassen, "Was ist beschädigt?").fill(`Licht im Flur ${lauf}`);
  await feld(erfassen, "Kategorie").selectOption("ELEKTRO");
  await erfassen.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(erfassen).toBeHidden();
  await expect(page).toHaveURL(/\/schaeden\/[^/?]+/); // Anlegen führt zum Schaden
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Licht im Flur ${lauf}`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId("schaden-vorgang").getByRole("button", { name: "Eintragen", exact: true }).click();
  const vorgang = page.getByRole("dialog", { name: "Handwerker und Termin" });
  const erster = feld(vorgang, "Handwerker").locator("option").nth(1);
  await expect(erster).toHaveText(`${firma} (Handwerker · Elektro, Dach · bevorzugt)`);
  await feld(vorgang, "Handwerker").selectOption(karte.split("/").pop()!);
  await vorgang.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(vorgang).toBeHidden();
  await page.goto(karte);
  await expect(page.getByTestId("verlauf-schaeden")).toContainText(`Licht im Flur ${lauf}`);
});

// Paket „nacharbeit7“: Erklärung, Zustand je Gerät, ein- und ausschalten mit nachgestelltem Abonnement (kein echter Push-Dienst);
// Schalter der Verwaltung. Wer eine Mitteilung bekommt, prüfen die Dienst-Tests.
test("Mieter schaltet Mitteilungen aufs Gerät ein und aus; die Verwaltung schaltet sie für alle ab", async ({ page, browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin", viewport: { width: 390, height: 844 } });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  const mieter = await ctx.newPage();
  await alsAdmin(page);
  const schalte = async (an: boolean) => {
    await page.goto("/einstellungen/erinnerungen");
    await page.waitForLoadState("networkidle");
    const karte = page.getByTestId("mieter-mitteilungen-schalter");
    await expect(karte).toContainText("Zu Ihrer Schadensmeldung gibt es eine Neuigkeit.");
    await expect(karte).toContainText("zwischen 21 und 7 Uhr");
    const feldSchalter = karte.getByRole("checkbox", { name: /^Mieter per Push/ });
    await feldSchalter.setChecked(an);
    await karte.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page.getByRole("status").getByText("Gespeichert")).toBeVisible();
  };
  try {
    // Ein abgebrochener früherer Lauf könnte ihn ausgeschaltet hinterlassen haben
    await schalte(true);
    await nachgestelltesAbonnement(mieter);
    await mieter.goto("/anmelden");
    await feld(mieter, "E-Mail-Adresse").fill(mieterEmail);
    await feld(mieter, "Passwort").fill(mieterPasswort);
    await mieter.getByRole("button", { name: "Anmelden", exact: true }).click();
    await expect(mieter).toHaveURL(/\/mein\/[^/]+$/);
    await mieter.goto("/mein/konto");
    const karte = mieter.getByTestId("mieter-mitteilungen");
    await expect(karte.locator("[data-geraete-zustand=aus]")).toBeVisible();
    await expect(karte).toContainText("nicht auf dem Sperrbildschirm");
    await expect(karte).toContainText("Zwischen 21 und 7 Uhr kommt nichts");
    expect(await mieter.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await karte.getByRole("button", { name: "Auf diesem Gerät einschalten" }).click();
    await expect(karte.locator("[data-geraete-zustand=an]")).toBeVisible();
    await expect(karte.getByRole("button", { name: "Auf diesem Gerät ausschalten" })).toBeVisible();

    // Verwaltung schaltet ab: Erklärung statt Knopf, das Gerät lässt sich weiter abmelden
    await schalte(false);
    await mieter.reload();
    await expect(karte).toContainText("sind hier nicht eingeschaltet");
    await expect(karte.getByRole("button", { name: "Auf diesem Gerät einschalten" })).toHaveCount(0);
    await karte.getByRole("button", { name: /^Mitteilungen ausschalten:/ }).click();
    await expect(karte.getByRole("listitem")).toHaveCount(0);
    await schalte(true);
    await mieter.reload();
    await expect(karte.locator("[data-geraete-zustand=aus]")).toBeVisible();
    await karte.getByRole("button", { name: "Auf diesem Gerät einschalten" }).click();
    await karte.getByRole("button", { name: "Auf diesem Gerät ausschalten" }).click();
    await expect(karte.locator("[data-geraete-zustand=aus]")).toBeVisible();
    expect(meldungen, "CSP-Verstöße oder Konsolenfehler (Mieter)").toEqual([]);
  } finally {
    await ctx.close();
  }
});

// Paket „nacharbeit7“: „für alle Objekte“ bleibt neben einer Zuordnung bestehen; ausschalten geht nur mit Zuordnung.
test("Kontakt für alle Objekte und zusätzlich an einem Objekt: überall wählbar, am Objekt für Mieter sichtbar", async ({ page }) => {
  const firma = `Rund ums Haus ${lauf}`;
  await alsAdmin(page);
  await page.goto("/kontakte");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Kontakt anlegen" }).click();
  const neu = formular(page, "Kontakt anlegen");
  await feld(neu, "Rolle").selectOption("HANDWERKER");
  await feld(neu, "Firma").fill(firma);
  await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(neu).toBeHidden();
  const suche = (ort: string) => page.goto(`/kontakte?ort=${ort}&suche=${encodeURIComponent(firma)}`);
  await suche("allgemein");
  const link = page.getByTestId("adressbuch").getByRole("link", { name: firma, exact: true });
  const karte = (await link.getAttribute("href"))!;
  await page.goto(karte);
  await page.waitForLoadState("networkidle");
  const objekte = page.getByTestId("kontakt-objekte");
  // Ohne Zuordnung gibt es nichts auszuschalten
  await expect(objekte.getByRole("button", { name: "Für alle Objekte ändern" })).toHaveCount(0);
  await objekte.getByRole("button", { name: "Objekt zuordnen" }).click();
  const zuordnen = page.getByRole("dialog", { name: "Objekt zuordnen" });
  await expect(zuordnen).toContainText("bleibt für alle Objekte wählbar");
  await feld(zuordnen, "Wohnobjekt").click();
  await zuordnen.locator("[data-ortsliste]").getByRole("option", { name: objektName, exact: true }).first().click();
  await zuordnen.getByRole("checkbox", { name: /^Für alle Mieter/ }).check();
  await zuordnen.getByRole("button", { name: "Zuordnen", exact: true }).click();
  await expect(zuordnen).toBeHidden();
  await expect(objekte.getByRole("link", { name: objektName, exact: true })).toBeVisible();
  await expect(objekte).toContainText("Für alle Objekte wählbar");
  await suche("allgemein");
  await expect(link).toBeVisible();
  await expect(page.getByTestId("adressbuch").locator("tbody tr")).toContainText([/allgemein, dazu.*/]);

  // An einem anderen Objekt steht er weiter zur Wahl
  await page.goto("/schaeden");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Schaden erfassen" }).click();
  const erfassen = formular(page, "Schaden erfassen");
  await waehleOrt(erfassen, "Ort", { objekt: hausName });
  await feld(erfassen, "Was ist beschädigt?").fill(`Zaun ${lauf}`);
  await erfassen.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Zaun ${lauf}`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId("schaden-vorgang").getByRole("button", { name: "Eintragen", exact: true }).click();
  const vorgang = page.getByRole("dialog", { name: "Handwerker und Termin" });
  await expect(feld(vorgang, "Handwerker").locator("option", { hasText: firma })).toHaveText(`${firma} (Handwerker · allgemein)`);
  await vorgang.getByRole("button", { name: "Abbrechen" }).click();

  // Kennzeichen aus: Er gilt nur noch für das zugeordnete Objekt
  await page.goto(karte);
  await page.waitForLoadState("networkidle");
  await objekte.getByRole("button", { name: "Für alle Objekte ändern" }).click();
  const alle = page.getByRole("dialog", { name: "Für alle Objekte wählbar" });
  await alle.getByRole("checkbox", { name: /^Für alle Objekte wählbar/ }).uncheck();
  await alle.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(alle).toBeHidden();
  await expect(objekte).toContainText("Nur für die genannten Objekte wählbar");
  await suche("allgemein");
  await expect(link).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(karte);
  await expect(objekte).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// Paket „kleinkram“: zwei von Hand angelegte Kontakte vereinen – Vorschau, Tauschen, ein Klick; der andere ist danach weg.
test("Zwei Kontakte zusammenführen: Vorschau mit übernommenen und entfallenden Angaben, Tauschen, danach nur noch einer", async ({ page }) => {
  const [erster, zweiter] = [`Rita Rohr ${lauf}`, `R. Rohr ${lauf}`];
  await alsAdmin(page);
  const lege = async (name: string, felder: Record<string, string>) => {
    await page.goto("/kontakte");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Kontakt anlegen" }).click();
    const neu = formular(page, "Kontakt anlegen");
    await feld(neu, "Rolle").selectOption("HANDWERKER");
    await feld(neu, "Name").fill(name);
    for (const [f, w] of Object.entries(felder)) await feld(neu, f).fill(w);
    await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(neu).toBeHidden();
    await page.goto(`/kontakte?ort=allgemein&suche=${encodeURIComponent(name)}`);
    return (await page.getByTestId("adressbuch").getByRole("link", { name, exact: true }).getAttribute("href"))!;
  };
  const a = await lege(erster, { Telefon: "0341 700001" });
  const b = await lege(zweiter, { Telefon: "0341 700002", Firma: `Rohr GmbH ${lauf}` });

  await page.goto(a);
  await page.getByRole("link", { name: "Mit anderem Kontakt zusammenführen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kontakte zusammenführen");
  await page.locator('select[name="mit"]').selectOption(b.split("/").pop()!);
  await page.getByRole("button", { name: "Vorschau", exact: true }).click();
  const vorschau = page.getByTestId("zusammenfuehren-vorschau");
  await expect(vorschau).toContainText(`Es bleibt: ${erster}`);
  await expect(vorschau.locator('[data-feld="firma"]')).toContainText("übernommen");
  await expect(vorschau.locator('[data-feld="telefon"]')).toContainText("Entfällt: 0341 700002");
  await vorschau.getByRole("link", { name: "Tauschen" }).click();
  await expect(vorschau).toContainText(`Es bleibt: ${zweiter}`);
  await vorschau.getByRole("link", { name: "Tauschen" }).click();
  await expect(vorschau).toContainText(`Es bleibt: ${erster}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Zusammenführen", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${a}$`));
  await expect(page.locator("main")).toContainText(`Rohr GmbH ${lauf}`);
  expect((await page.request.get(b)).status()).toBe(404);
});
