// Browser-Durchlauf, Gruppe „browser“: was zwischen Chromium, Firefox und WebKit (Safari) wirklich abweicht. Sie läuft als einzige in allen drei
// (`browserFuer` in e2e/lauf-logik.mjs), nacheinander gegen denselben Server und dieselbe Datenbank; darum tragen eigene Einträge den Namen des Browsers.
// Die Schritte bauen nicht aufeinander auf. Fachliche Wege gehören in die anderen Gruppen; hierher kommt nur, was am Browser hängt.

import type { Locator, Page } from "@playwright/test";
import { expect, test, vorDerHydrierung, warteAufHydrierung } from "./fixtures";
import { lauf, mieterEmail, mieterPasswort, mietverhaeltnisPfad, objektName, wohnungName, wohnungPfad } from "./grundlage";
import { alsAdmin, feld, formular, fotoDatei, ladeHoch, verwerfen, waehleOrt } from "./hilfen";

const ueberlauf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("Anmeldung: Verwaltung; Mieterbereich mit gesperrtem Knopf, bis die Seite bereit ist – Eingaben bleiben stehen", async ({ browser, page: verwaltung, baseURL }) => {
  await alsAdmin(verwaltung);
  await expect(verwaltung.getByRole("heading", { level: 1 })).toBeVisible();

  const { ctx, page, anfragen, gibFrei } = await vorDerHydrierung(browser, baseURL);
  await page.goto("/anmelden", { waitUntil: "domcontentloaded" });
  const knopf = page.getByRole("button", { name: "Anmelden", exact: true });
  await expect(knopf).toBeDisabled();
  await feld(page, "E-Mail-Adresse").fill(mieterEmail);
  await feld(page, "Passwort").fill(mieterPasswort);
  gibFrei();
  await expect(knopf).toBeEnabled();
  await expect(feld(page, "E-Mail-Adresse")).toHaveValue(mieterEmail);
  await knopf.click();
  await expect(page).toHaveURL(/\/mein\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(anfragen.filter((a) => /passwort/i.test(a) || a.includes(encodeURIComponent(mieterPasswort)))).toEqual([]);
  await ctx.close();
});

test("Formular: Text, Zahl, Betrag, Auswahl und Datum speichern; Monat im Kaufrechner Zeichen für Zeichen", async ({ page, browserName }) => {
  await alsAdmin(page);
  const name = `Kandidat ${browserName} ${lauf}`;
  await page.goto("/kaufkandidaten/neu");
  const neu = formular(page, "Kaufkandidat anlegen");
  for (const [beschriftung, wert] of Object.entries({ Name: name, "Straße und Hausnummer": "Gartenweg 1", PLZ: "04109", Ort: "Leipzig", "Wohnfläche (m²)": "70,5", "Kaufpreis (Angebot)": "250.000,50", "Kaltmiete im Monat": "900" })) {
    await feld(neu, beschriftung).pressSequentially(wert);
  }
  await feld(neu, "Bundesland").selectOption("SN");
  await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/wohnobjekte\/[^/]+\/rechner/);
  await expect(page.getByLabel("Kaufpreis (€)")).toHaveValue("250.000,50");

  // `<input type="month">` ist in Firefox und Safari am Rechner nur ein Textfeld: darum Auswahl und Jahr
  const beginn = page.getByRole("group", { name: "Beginn", exact: true });
  const [monat, jahr] = [beginn.getByLabel("Beginn: Monat"), beginn.getByLabel("Beginn: Jahr")];
  await monat.selectOption({ label: "März" });
  await expect(beginn).toContainText("Jahr vierstellig angeben");
  for (const [zeichen, stand] of [["2", "2"], ["0", "20"], ["3", "203"], ["1", "2031"]]) {
    await jahr.press(zeichen);
    await expect(jahr).toHaveValue(stand);
    await expect(monat).toHaveValue("03");
  }
  await expect(beginn.getByRole("status")).toHaveCount(0);
  // Er wirkt: Die Zinsbindung von zehn Jahren endet im selben Monat.
  await expect(page.getByRole("region", { name: "Finanzierung", exact: true })).toContainText("03/2041");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await page.reload();
  await expect(monat).toHaveValue("03");
  await expect(jahr).toHaveValue("2031");

  await page.goto("/aufgaben?formular=aufgabe-neu");
  const aufgabe = page.getByRole("dialog", { name: "Aufgabe anlegen" });
  await waehleOrt(aufgabe, "Ort", { objekt: objektName, einheit: wohnungName });
  await feld(aufgabe, "Titel").fill(`Frist ${browserName} ${lauf}`);
  await feld(aufgabe, "Fällig am").fill("2031-03-09");
  await aufgabe.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(aufgabe).toBeHidden();
  await expect(page.getByRole("row").filter({ hasText: `Frist ${browserName} ${lauf}` })).toContainText("09.03.2031");
});

test("Detailfeld: Escape und Eingaben zählen vom ersten Augenblick an; Popup schließt mit Escape", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/aufgaben");
  const oeffnen = page.getByRole("button", { name: "Aufgabe anlegen" }).first();
  const detail = page.getByRole("dialog", { name: "Aufgabe anlegen" });
  /** Tastendruck oder Eingabe in dem Augenblick, in dem das Detailfeld im Dokument steht – so schnell ist kein Mensch, aber jeder Test */
  const sofort = (tun: "escape" | "eingabe") =>
    page.evaluate((t) => {
      new MutationObserver((_, beobachter) => {
        const titel = document.querySelector<HTMLInputElement>('[data-detailfeld] input[name="titel"]');
        if (!titel) return;
        beobachter.disconnect();
        if (t === "eingabe") {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(titel, "sofort");
          titel.dispatchEvent(new InputEvent("input", { bubbles: true }));
        } else document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        document.body.dataset.sofort = t;
      }).observe(document.body, { childList: true, subtree: true });
    }, tun);

  await sofort("escape");
  await oeffnen.click();
  await expect(page.locator('body[data-sofort="escape"]')).toBeAttached();
  await expect(detail).toBeHidden();
  await expect(page).toHaveURL(/\/aufgaben$/);

  // Die Eingabe gilt als ungespeichert: Escape fragt nach, statt sie zu verwerfen.
  await sofort("eingabe");
  await oeffnen.click();
  await expect(feld(detail, "Titel")).toHaveValue("sofort");
  await page.keyboard.press("Escape");
  const frage = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
  await expect(frage).toBeVisible();
  // Die Rückfrage ist ein Popup: Escape schließt nur sie.
  await page.keyboard.press("Escape");
  await expect(frage).toBeHidden();
  await expect(feld(detail, "Titel")).toHaveValue("sofort");
  await detail.getByRole("button", { name: "Schließen", exact: true }).click();
  await verwerfen(page);
  await expect(detail).toBeHidden();
});

test("Formularseite: Was vor dem Laden getippt ist, geht nicht ohne Rückfrage verloren", async ({ page: verwaltung, browser, baseURL }) => {
  await alsAdmin(verwaltung);
  const { ctx, page, gibFrei } = await vorDerHydrierung(browser, baseURL);
  await ctx.addCookies(await verwaltung.context().cookies());
  await page.goto(`${wohnungPfad}/bearbeiten`, { waitUntil: "domcontentloaded" });
  const name = page.locator('[data-formularseite] input[name="bezeichnung"]');
  await name.fill("vor dem Laden");
  gibFrei();
  await warteAufHydrierung(page);
  await page.getByRole("link", { name: "Zurück", exact: true }).click();
  const frage = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
  await expect(frage).toBeVisible();
  await frage.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(name).toHaveValue("vor dem Laden");
  await page.getByRole("link", { name: "Zurück", exact: true }).click();
  await verwerfen(page);
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}(\\?|$)`));
  await ctx.close();
});

test("Karten in Spalten: mehrere Spalten beginnen auf gleicher Höhe, keine Karte ist geteilt, nichts läuft über den Rand", async ({ page }) => {
  await alsAdmin(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const pfad of ["/wissen", `${wohnungPfad}?reiter=geld`, "/wissen#probe"]) {
    await page.goto(pfad);
    // Feste Höhen, bei denen WebKit ohne Abhilfe in globals.css den Abstand einer Karte in die nächste Spalte mitnähme
    if (pfad.endsWith("#probe")) {
      await page.locator("main .spalten-breit").first().evaluate((b) => {
        b.replaceChildren(
          ...[300, 180, 240, 200, 310, 150, 260].map((h) => {
            const karte = document.createElement("div");
            karte.style.height = `${h}px`;
            return karte;
          }),
        );
      });
    }
    const behaelter = page.locator("main").locator(".spalten-karte, .spalten-breit, .spalten-liste").filter({ visible: true }).first();
    await expect(behaelter).toBeVisible();
    const stand = await behaelter.evaluate((b) => {
      const karten = [...b.children].filter((k) => k.checkVisibility()).map((k) => ({ teile: k.getClientRects().length, ...(k.getBoundingClientRect().toJSON() as { left: number; top: number }) }));
      const spalten = new Map<number, number>();
      for (const k of karten) spalten.set(Math.round(k.left), Math.min(spalten.get(Math.round(k.left)) ?? Infinity, k.top));
      return { anfaenge: [...spalten.values()], geteilt: karten.filter((k) => k.teile > 1).length };
    });
    expect(stand.anfaenge.length, `${pfad}: Spalten`).toBeGreaterThan(1);
    expect(Math.max(...stand.anfaenge) - Math.min(...stand.anfaenge), `${pfad}: Oberkanten ${stand.anfaenge.join(", ")}`).toBeLessThanOrEqual(1);
    expect(stand.geteilt, `${pfad}: geteilte Karten`).toBe(0);
    expect(await ueberlauf(page), pfad).toBeLessThanOrEqual(0);
  }
});

test("Ausdruck: hell und ohne Bedienung, auch bei dunklem Erscheinungsbild", async ({ page }) => {
  await alsAdmin(page);
  await page.evaluate(() => localStorage.setItem("thema", "dunkel"));
  await page.setViewportSize({ width: 703, height: 1000 });
  await page.goto(`${wohnungPfad}?reiter=geld`);
  const titel = page.getByRole("heading", { level: 1 });
  /** Helligkeit 0 bis 1, unabhängig von der Schreibweise der Farbe */
  const helligkeit = (element: Locator, art: "color" | "backgroundColor") =>
    element.evaluate((e, a) => {
      const bild = document.createElement("canvas").getContext("2d")!;
      bild.fillStyle = getComputedStyle(e)[a];
      bild.fillRect(0, 0, 1, 1);
      return Math.max(...bild.getImageData(0, 0, 1, 1).data.slice(0, 3)) / 255;
    }, art);
  await expect(titel).toBeVisible();
  expect(await helligkeit(page.locator("body"), "backgroundColor")).toBeLessThan(0.3);
  await page.emulateMedia({ media: "print" });
  await expect(titel).toBeVisible();
  await expect(page.locator("nav, aside, [data-handyleiste], .kopf-aktionen, .knopf").filter({ visible: true })).toHaveCount(0);
  expect(await helligkeit(page.locator("body"), "backgroundColor")).toBe(1);
  expect(await helligkeit(titel, "color")).toBeLessThan(0.3);
  expect(await ueberlauf(page)).toBeLessThanOrEqual(0);
});

test("Datei hochladen und in der Dateiansicht öffnen; „Zurück“ führt zum Dokument", async ({ page, browserName }) => {
  await alsAdmin(page);
  await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
  await page.getByRole("region", { name: "Vertrag und Korrespondenz" }).getByRole("button", { name: "Hochladen", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
  const titel = `Bild ${browserName} ${lauf}`;
  await feld(dialog, "Titel").fill(titel);
  await feld(dialog, "Kategorie").selectOption("FOTO");
  await feld(dialog, "Datei").setInputFiles(fotoDatei(`${browserName}.png`, 300, 200));
  await ladeHoch(dialog, titel);
  await page.getByRole("link", { name: titel, exact: true }).click();
  await expect(page).toHaveURL(/\/dokumente\/[^/?]+$/);
  const dokument = new URL(page.url()).pathname;
  await page.goto(dokument.replace("/dokumente/", "/datei/dokument/"));
  await expect.poll(() => page.getByRole("main").getByRole("img").first().evaluate((b: HTMLImageElement) => b.naturalWidth)).toBe(300);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${dokument}$`));
});

test("Handy: Leiste unten mit treffbaren Knöpfen, Menü und zurück; das Ende der Seite liegt darüber", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await alsAdmin(page);
  const leiste = page.getByRole("navigation", { name: "Schnellzugriff" });
  const ziele = leiste.locator("a, button");
  await expect(ziele).toHaveText(["Start", "Wohnungen", "Hinzufügen", "Suche", "Menü"]);
  for (const ziel of await ziele.all()) {
    const kasten = (await ziel.boundingBox())!;
    expect(Math.min(kasten.width, kasten.height)).toBeGreaterThanOrEqual(44);
    expect(kasten.y + kasten.height).toBeLessThanOrEqual(844);
  }
  await leiste.getByRole("link", { name: "Wohnungen" }).click();
  await expect(page).toHaveURL(/\/wohnungen$/);
  await expect(page.getByRole("heading", { level: 1, name: "Einheiten" })).toBeVisible();
  expect(await ueberlauf(page)).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const unten = await page.locator("main > div").first().evaluate((e) => e.getBoundingClientRect().bottom);
  expect(unten).toBeLessThanOrEqual((await leiste.boundingBox())!.y + 1);
  await leiste.getByRole("button", { name: "Menü" }).click();
  await expect(page.getByRole("dialog", { name: "Menü" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Menü" })).toBeHidden();
  await expect(leiste.getByRole("button", { name: "Menü" })).toBeFocused();
});
