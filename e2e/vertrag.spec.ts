// Browser-Durchlauf, Gruppe „vertrag“: Mietvertrag, Schreiben mit Anrede und Konto der Einheit, Mieterhöhung, Kündigungen und
// Aufhebungsvertrag, Neuvermietung mit Interessent bis zum neuen Mietverhältnis.

import { randomUUID } from "node:crypto";
import { PDFDocument } from "@cantoo/pdf-lib";
import { chromium, devices } from "@playwright/test";
import { sichtbareAktionen, type AktionsArt } from "../src/lib/kopf-aktionen";
import { testPdf } from "../src/server/dienste/test-pdf";
import { kamerabild, lesePdf, testPng, ZETTEL } from "../src/server/pdf/test-hilfe";
import { beobachte, expect, test, waehleDokument, warteAufHydrierung } from "./fixtures";
import { lauf, mieterEmail, mieterPasswort, mietverhaeltnisPfad, objektName, wohnungPfad } from "./grundlage";
import { beginneVersand } from "./versand-hilfe";
import { alsAdmin, bilderImPdf, dialogAbschicken, einheitReiter, feld, formular, fuelleMietvertrag, inDatenbank, mvReiter, pdfUnter, PNG, unterschriftFoto, vomPdfZumVertrag, wegSchritt, ladeHoch, warteAufGeschlossen } from "./hilfen";

// Paket „vertrag“: Vertrag erzeugen, unterschriebenes Exemplar anhängen (Datei) → „unterschrieben“; Nachtrag anhängen;
// für Mieter freigeben (derselbe Schalter wie am Dokument); der Mieter sieht beides unter „Dokumente“.
test("Mietvertrag: erzeugen, unterschriebenes Exemplar anhängen, Nachtrag, für Mieter freigeben; Mieter sieht es", async ({ page, browser, baseURL }) => {
  await alsAdmin(page);
  await page.goto(`${mietverhaeltnisPfad}?reiter=vertrag`);
  const abschnitt = page.getByRole("region", { name: "Mietvertrag", exact: true });
  await abschnitt.getByRole("button", { name: "Mietvertrag erstellen" }).first().click();
  await page.getByRole("dialog", { name: "Mietvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(page).toHaveURL(/\/mietvertraege\/[^/]+$/);
  const vertragPfad = new URL(page.url()).pathname;
  await page.waitForLoadState("networkidle");

  // Pflichtangaben, die der Bestand nicht vorbelegt
  await page.getByRole("button", { name: "Vertrag erzeugen" }).click();
  await fuelleMietvertrag(page);
  await page.getByRole("button", { name: "Vertrag erzeugen" }).click();
  await page.getByRole("dialog", { name: "Vertrag erzeugen?" }).getByRole("button", { name: "Vertrag erzeugen" }).click();
  // Paket „vertragrest“: Das PDF geht von selbst auf (ohne neues Fenster), „Zurück“ führt zum erzeugten Vertrag
  await vomPdfZumVertrag(page, vertragPfad);
  expect(page.context().pages()).toHaveLength(1);
  await expect(page.getByRole("link", { name: "PDF öffnen (Fassung ohne Unterschrift)" })).toBeVisible();
  await expect(page.getByText("keine Rechtsberatung")).toHaveCount(0);

  // Unterschriebenes Exemplar als Datei
  const karte = page.getByTestId("exemplar-karte");
  await karte.getByRole("button", { name: "Unterschriebenes Exemplar anhängen" }).click();
  const anhaengen = page.getByRole("dialog", { name: "Unterschriebenes Exemplar anhängen" });
  await expect(anhaengen.getByRole("checkbox", { name: /^Vermieter hat unterschrieben/ })).toBeChecked();
  await expect(anhaengen.getByRole("checkbox", { name: /^Mieter hat unterschrieben/ })).toBeChecked();
  await feld(anhaengen, "Datei oder Foto").setInputFiles({ name: "vertrag-unterschrieben.png", mimeType: "image/png", buffer: PNG });
  await feld(anhaengen, "Notiz").fill("Original im Ordner Mietverträge");
  await anhaengen.getByRole("button", { name: "Anhängen", exact: true }).click();
  await expect(anhaengen).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 }).getByText("unterschrieben", { exact: true })).toBeVisible();
  await expect(karte.getByText(/^Unterschrieben am \d\d\.\d\d\.\d{4} von Vermieter/)).toBeVisible();

  // Nachtrag
  await karte.getByRole("button", { name: "Nachtrag oder Anlage anhängen" }).click();
  const nachtrag = page.getByRole("dialog", { name: "Nachtrag oder Anlage anhängen" });
  await feld(nachtrag, "Bezeichnung").fill(`Mieterhöhung ${lauf}`);
  await feld(nachtrag, "Datei oder Foto").setInputFiles({ name: "nachtrag.png", mimeType: "image/png", buffer: PNG });
  await nachtrag.getByRole("button", { name: "Anhängen", exact: true }).click();
  await expect(nachtrag).toBeHidden();
  const zeile = karte.getByTestId("vertragsdokument").filter({ hasText: `Mieterhöhung ${lauf}` });
  await expect(zeile).toBeVisible();
  await expect(zeile.getByRole("link", { name: "Mietstufe am Mietverhältnis anpassen" })).toBeVisible();

  // Für Mieter freigeben: Exemplar und Nachtrag
  for (const bereich of [karte.locator("div").filter({ has: page.getByText(/^Unterschrieben am/) }).first(), zeile]) {
    await bereich.getByRole("button", { name: "Für Mieter freigeben" }).first().click();
    const freigabe = page.getByRole("dialog", { name: "Für Mieter freigeben" });
    await freigabe.getByRole("checkbox", { name: /Für Mieter freigeben/ }).check();
    await freigabe.getByRole("button", { name: "Speichern" }).click();
    await expect(freigabe).toBeHidden();
  }
  await expect(karte.getByText("für Mieter", { exact: true })).toHaveCount(2);

  // Liste am Mietverhältnis: Zustand und geltender Vertrag
  await page.goto(`${mietverhaeltnisPfad}?reiter=vertrag`);
  const liste = page.getByRole("region", { name: "Mietvertrag", exact: true });
  await expect(liste.locator(`a[href="${vertragPfad}"]`)).toBeVisible();
  await expect(liste.getByText("unterschrieben", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("geltender-vertrag").getByText(/unterschrieben am \d\d\.\d\d\.\d{4}/)).toBeVisible();

  // Mieter sieht beides
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin" });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  const mieter = await ctx.newPage();
  try {
    await mieter.goto("/anmelden");
    await feld(mieter, "E-Mail-Adresse").fill(mieterEmail);
    await feld(mieter, "Passwort").fill(mieterPasswort);
    await mieter.getByRole("button", { name: "Anmelden", exact: true }).click();
    await expect(mieter).toHaveURL(/\/mein\/[^/]+$/);
    await mieter.goto(`${new URL(mieter.url()).pathname}?reiter=dokumente`);
    const tab = mieter.getByRole("tabpanel");
    await expect(tab.getByText(/Mietvertrag \(unterschrieben\) · unterschrieben am/)).toBeVisible();
    await expect(tab.getByText(/Nachtrag zum Mietvertrag · unterschrieben am/)).toBeVisible();
    expect(meldungen, "CSP-Verstöße oder Konsolenfehler (Mieter)").toEqual([]);
  } finally {
    await ctx.close();
  }
});

// Paket „vertragpdf“: PDF beginnt mit dem Vertrag; Unterschriftsbild nur unbefristet ohne Staffel und Index; „Per E-Mail senden“ öffnet einen
// Entwurf an die Mieter und sendet nichts.
test("Mietvertrag mit Unterschriftsbild: kein Haken bei Indexmiete, sonst nie vorbelegt; PDF ohne Hinweisblatt, Entwurf an die Mieter", async ({ page }) => {
  const post = await beginneVersand("U");
  const rueckfrage = page.getByRole("dialog", { name: "Vertrag erzeugen?" });
  const haken = rueckfrage.getByRole("checkbox", { name: /^Meine Unterschrift einsetzen/ });
  const frage = () => page.getByRole("button", { name: "Vertrag erzeugen", exact: true }).click();
  const abbrechen = () => rueckfrage.getByRole("button", { name: "Abbrechen", exact: true }).click();
  try {
    await alsAdmin(page);
    await page.goto(`/eigentuemer/${post.ids.eigentuemer}`);
    await page.getByTestId("unterschriftsbild").getByRole("button", { name: "Hinterlegen", exact: true }).click();
    const bild = formular(page, "Unterschriftsbild hinterlegen");
    await feld(bild, "Bild der Unterschrift").setInputFiles(await unterschriftFoto("unterschrift.jpg"));
    await expect(bild.getByRole("img", { name: "Vorschau der Unterschrift" })).toBeVisible();
    await bild.getByRole("button", { name: "Speichern", exact: true }).click();
    await warteAufGeschlossen(bild);

    await page.goto(`/mietverhaeltnisse/${post.ids.mv}?reiter=vertrag`);
    await page.getByRole("button", { name: "Mietvertrag erstellen" }).first().click();
    await page.getByRole("dialog", { name: "Mietvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).click();
    await expect(page).toHaveURL(/\/mietvertraege\/[^/]+$/);
    await page.waitForLoadState("networkidle");
    await fuelleMietvertrag(page);
    for (const [pfad, wert] of [["mietsache.wohnflaeche", "50"], ["mietsache.zimmer", "2"], ["betriebskosten.betrag", "100"], ["kaution.betrag", "1000"], ["abschluss.datum", ""]]) await page.locator(`[id$="-${pfad}"]`).fill(wert);

    // Paket „belegung“: vorbelegt mit der Zahl der Mieter; weniger Personen als Mieter ist nur eine Warnung
    const personen = page.getByLabel("Personen bei Einzug");
    await expect(personen).toHaveValue("2");
    await personen.fill("1");
    await expect(page.getByText("Im Vertrag stehen 2 Mieter, also mehr als hier Personen.")).toBeVisible();
    await personen.fill("3");
    await expect(page.getByText("also mehr als hier Personen")).toHaveCount(0);

    // Paket „mieterkontakt“: ungültige E-Mail als Fehler am Feld, gültige Angaben im Vertragskopf der Vorschau
    const mail = page.locator('[id$="-mieter.0.email"]');
    await mail.fill("mieter@example");
    await expect(page.getByText("Bitte eine gültige E-Mail-Adresse angeben.")).toBeVisible();
    await mail.fill("mieter@example.com");
    await expect(page.getByText("Bitte eine gültige E-Mail-Adresse angeben.")).toHaveCount(0);
    await page.locator('[id$="-mieter.0.telefon"]').fill("0170 1234567");
    await page.getByRole("button", { name: "Vorschau", exact: true }).click();
    const vorschau = page.getByRole("dialog", { name: "Vorschau des Vertragstexts" });
    await expect(vorschau).toContainText(/E-Mail: mieter@example\.com\s*Telefon: 0170 1234567/);
    await page.keyboard.press("Escape");
    await expect(vorschau).toBeHidden();

    // Paket „reste“: Die Vorschau verlässt das Formular nicht; ein Link fragt nach den ungespeicherten Angaben, sie bleiben stehen
    await page.locator('nav a[href="/kontakte"]').filter({ visible: true }).first().click();
    const verlassen = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
    await expect(verlassen).toContainText("Die Eingaben in „Mietvertrag“ sind noch nicht gespeichert.");
    await verlassen.getByRole("button", { name: "Weiter bearbeiten" }).click();
    await expect(verlassen).toBeHidden();
    await expect(mail).toHaveValue("mieter@example.com");

    // Indexmiete verlangt Schriftform: kein Haken, sondern der Grund
    const erhoehung = page.getByRole("group").filter({ has: page.getByRole("radio", { name: /^Indexmiete/ }) }).last();
    await erhoehung.getByRole("radio", { name: /^Indexmiete/ }).check();
    await frage();
    await expect(rueckfrage).toContainText("Ohne Unterschriftsbild, weil eine Indexmiete vereinbart ist");
    await expect(rueckfrage).not.toContainText("Rechtsberatung");
    await expect(haken).toHaveCount(0);
    await abbrechen();

    // Sonst mit Haken, auch beim zweiten Öffnen nie gesetzt
    await erhoehung.getByRole("radio", { name: /^Gesetzlich/ }).check();
    await frage();
    await expect(haken).not.toBeChecked();
    await haken.check();
    await abbrechen();
    await frage();
    await expect(haken).not.toBeChecked();
    await haken.check();
    const vertragPfad = new URL(page.url()).pathname;
    await rueckfrage.getByRole("button", { name: "Vertrag erzeugen", exact: true }).click();
    await vomPdfZumVertrag(page, vertragPfad);
    const link = page.getByRole("link", { name: "PDF öffnen (mit Unterschriftsbild)" });
    await expect(link).toBeInViewport();
    const href = (await link.getAttribute("href"))!;
    const pdf = await pdfUnter(page, href);
    expect(pdf.seiten[0]).toContain("Seite 1 von");
    expect(pdf.text).not.toContain("Hinweise zu diesem Vertragsmuster");
    expect(pdf.text).toContain("Ort, Datum (Vermieter):");
    expect(pdf.text.replace(/\s+/g, " ")).toContain("von 3 Personen bewohnt");
    expect(pdf.seiten[0].replace(/\s+/g, " ")).toContain("E-Mail: mieter@example.com Telefon: 0170 1234567");
    expect(await bilderImPdf(page, href)).toBe(1);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.setViewportSize({ width: 1280, height: 720 });

    // Liste am Mietverhältnis: derselbe Knopf; der Entwurf geht an beide Mieter, gesendet wird nichts
    await page.goto(`/mietverhaeltnisse/${post.ids.mv}?reiter=vertrag`);
    const liste = page.getByRole("region", { name: "Mietvertrag", exact: true });
    await expect(liste).toContainText("mit Unterschriftsbild des Vermieters");
    await liste.getByRole("button", { name: "Per E-Mail senden", exact: true }).click();
    const entwurf = page.getByRole("form", { name: "E-Mail-Entwurf" });
    await expect(feld(entwurf, "Betreff")).toHaveValue(`Mietvertrag – ${post.einheit}`);
    expect((await feld(entwurf, "An").inputValue()).split(", ").sort()).toEqual([post.adressen.max, post.adressen.mia]);
    await expect(page.getByRole("list", { name: "Anhänge" }).getByRole("listitem")).toHaveCount(1);
    expect(post.mails()).toHaveLength(0);
  } finally {
    await post.beenden();
  }
});

// Paket „breitbild“: Detailseiten nutzen einen breiten Monitor, ohne dass die Seite waagerecht scrollt; am Handy bleibt
// alles einspaltig in der bisherigen Reihenfolge.
test("Mietverhältnis nutzt einen breiten Monitor und bleibt am Handy einspaltig", async ({ page }) => {
  await alsAdmin(page);
  const ohneQuerScrollen = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const kasten = async (name: string) => (await page.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!;

  await page.setViewportSize({ width: 2560, height: 1300 });
  await page.goto(`${mietverhaeltnisPfad}?reiter=geld`);
  await expect(page.getByRole("heading", { level: 2, name: "Mietkonto", exact: true })).toBeVisible();
  expect((await page.locator("#inhalt .detail").boundingBox())!.width).toBeGreaterThan(1152);
  expect((await kasten("Mietkonto")).x).toBeGreaterThan((await kasten("Miete")).x + 300);
  expect(await ohneQuerScrollen()).toBe(true);
  // Der Seitenkopf beginnt auf breiten und schmalen Seiten an derselben Kante.
  const links = (await page.getByRole("heading", { level: 1 }).boundingBox())!.x;
  await page.goto("/hilfe");
  expect((await page.getByRole("heading", { level: 1 }).boundingBox())!.x).toBeCloseTo(links, 0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${mietverhaeltnisPfad}?reiter=geld`);
  await expect(page.getByRole("heading", { level: 2, name: "Mietkonto", exact: true })).toBeVisible();
  // am Handy zuerst, was sich ändert: Konto vor Mietverlauf
  const [miete, konto] = [await kasten("Miete"), await kasten("Mietkonto")];
  expect(miete.y).toBeGreaterThan(konto.y + 300);
  expect(Math.abs(konto.x - miete.x)).toBeLessThan(40);
  expect(await ohneQuerScrollen()).toBe(true);

  // Alte Adresse mit Anker führt in den Reiter; von der Übersicht führt „Was steht an“ bzw. die Leiste weiter
  await page.goto(`${mietverhaeltnisPfad}#mietvertrag-titel`);
  await expect(page).toHaveURL(/\?reiter=vertrag#mietvertrag$/);
  await expect(page.getByRole("region", { name: "Mietvertrag", exact: true })).toBeInViewport();
  await page.goto(`${mietverhaeltnisPfad}?formular=mietstufe-neu`);
  await expect(page.getByRole("dialog", { name: "Miete ändern ab …" })).toBeVisible();
  await expect(page).toHaveURL(/[?&]reiter=geld/);
  await page.goto(mietverhaeltnisPfad);
  await mvReiter(page, "Vorgänge");
  await expect(page.getByRole("navigation", { name: "Bereiche des Mietverhältnisses" }).getByRole("link", { name: /^Vorgänge/ })).toBeInViewport({ ratio: 0.9 });
});

// Paket „kopfzeile“: dieselbe Leiste über Einheit, Mietverhältnis, Mietvertrag, Mietkonto, Neuvermietung und Interessent; jeder Wechsel ein Klick.
test("Kopfzeile je Wohnung: ein Klick zwischen Wohnung, Mieter, Mietvertrag, Mietkonto und Neuvermietung, auch am Handy", async ({ page }) => {
  const ids = { wohnung: randomUUID(), mv: randomUUID(), neuvermietung: randomUUID(), interessent: randomUUID() };
  const [einheit, mieter] = [`WE Leiste ${lauf}`, `Lina Leiste${lauf}`];
  await inDatenbank([
    ['INSERT INTO "Wohnung" (id, "wohnobjektId", bezeichnung, "geaendertAm") SELECT $1, "wohnobjektId", $2, now() FROM "Wohnung" WHERE id = $3', [ids.wohnung, einheit, wohnungPfad.split("/").at(-1)]],
    ['INSERT INTO "Mietverhaeltnis" (id, "wohnungId", beginn, ende, "kaltmieteCent", "geaendertAm") VALUES ($1, $2, \'2024-01-01\', current_date + 60, 70000, now())', [ids.mv, ids.wohnung]],
    ['INSERT INTO "Mieter" (id, "mietverhaeltnisId", name, "geaendertAm") VALUES ($1, $2, $3, now())', [randomUUID(), ids.mv, mieter]],
    ['INSERT INTO "Neuvermietung" (id, "wohnungId", "begonnenAm", "kaltmieteCent", "geaendertAm") VALUES ($1, $2, now(), 70000, now())', [ids.neuvermietung, ids.wohnung]],
    ['INSERT INTO "Interessent" (id, "wohnungId", "neuvermietungId", stand, "standSeit", "geaendertAm") VALUES ($1, $2, $3, \'ANFRAGE\', now(), now())', [ids.interessent, ids.wohnung, ids.neuvermietung]],
    ['INSERT INTO "InteressentPerson" (id, "interessentId", reihenfolge, vorname, name) VALUES ($1, $2, 0, \'Ivo\', $3)', [randomUUID(), ids.interessent, `Neu${lauf}`]],
  ]);
  await alsAdmin(page);
  const leiste = page.getByRole("navigation", { name: `Seiten zu ${einheit}` });
  const wechsle = async (name: string | RegExp, pfad: string | RegExp) => {
    const ziel = leiste.getByRole("link", { name, exact: true });
    await ziel.click();
    await expect(page).toHaveURL((u) => (typeof pfad === "string" ? u.pathname + u.search === pfad : pfad.test(u.pathname)));
    await expect(ziel).toHaveAttribute("aria-current", "page");
    await expect(leiste.locator("[aria-current]")).toHaveCount(1);
    await expect(page.getByRole("complementary").getByRole("navigation", { name: "Hauptnavigation" }).locator('[aria-current="page"]')).toHaveText("Objekte");
  };

  await page.goto(`/wohnungen/${ids.wohnung}`);
  await expect(leiste.getByRole("link")).toHaveText(["Wohnung", `Mieter: ${mieter}`, "Mietvertrag erstellen", "Mietkonto", "Neuvermietung"]);
  await wechsle("Mietvertrag erstellen", `/mietverhaeltnisse/${ids.mv}?reiter=vertrag`);
  await page.getByRole("region", { name: "Mietvertrag", exact: true }).getByRole("button", { name: "Mietvertrag erstellen" }).first().click();
  await page.getByRole("dialog", { name: "Mietvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(page).toHaveURL(/\/mietvertraege\/[^/]+$/);
  await expect(leiste.getByRole("link", { name: "Mietvertrag", exact: true })).toHaveAttribute("aria-current", "page");

  // Wohnung → Mieter → Mietvertrag → Wohnung → Neuvermietung: vier Klicks, vier Seitenwechsel
  await wechsle("Wohnung", `/wohnungen/${ids.wohnung}`);
  await wechsle(`Mieter: ${mieter}`, `/mietverhaeltnisse/${ids.mv}`);
  await wechsle("Mietvertrag", /^\/mietvertraege\/[^/]+$/);
  await wechsle("Wohnung", `/wohnungen/${ids.wohnung}`);
  await wechsle("Neuvermietung", `/neuvermietungen/${ids.neuvermietung}`);
  await wechsle("Mietkonto", `/mietverhaeltnisse/${ids.mv}?reiter=geld`);

  // Unterseite: Der Bereich bleibt markiert, ist aber nicht die Seite selbst.
  await page.goto(`/neuvermietungen/${ids.neuvermietung}/bedingungen`);
  await expect(leiste.getByRole("link", { name: "Neuvermietung", exact: true })).toHaveAttribute("aria-current", "true");

  // Handy: markiertes Ziel im Bild, höchstens zwei Zeilen, Tippflächen ab 40 px, die Seite scrollt nicht quer
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/interessenten/${ids.interessent}`);
  const interessent = leiste.getByRole("link", { name: `Interessent: Ivo Neu${lauf}` });
  await expect(interessent).toBeInViewport({ ratio: 0.9 });
  for (const link of await page.getByTestId("einheit-leiste").getByRole("link").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  expect((await page.getByTestId("einheit-leiste").boundingBox())!.height).toBeLessThan(115);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // Paket „feinschliff“: „Stand und Notiz“ frei, „Bearbeiten“ und „Löschen“ im Menü; CSS und Regel sagen dasselbe
  const kopf = page.locator("[data-kopfaktionen]");
  for (const [breite, schmal] of [[1280, false], [390, true]] as const) {
    await page.setViewportSize({ width: breite, height: 844 });
    const knoepfe = await kopf.locator(":scope > :is(a, button):not(.kopf-mehr)").evaluateAll((alle) =>
      alle.map((k) => ({ text: k.textContent, sichtbar: k.checkVisibility(), art: k.classList.contains("knopf-primaer") ? "hervorgehoben" : ((k as HTMLElement).dataset.aktion ?? "sonst") })),
    );
    expect(knoepfe.map((k) => k.text)).toEqual(["Stand und Notiz", "Bearbeiten", "Löschen"]);
    expect(knoepfe.flatMap((k, i) => (k.sichtbar ? [i] : []))).toEqual(sichtbareAktionen(knoepfe.map((k) => k.art as AktionsArt), schmal));
  }
  await expect(kopf.getByRole("button", { name: "Stand und Notiz" })).toBeVisible();
  await kopf.getByRole("button", { name: "Weitere Aktionen" }).click();
  await expect(page.getByRole("menu", { name: "Weitere Aktionen" }).getByRole("menuitem")).toHaveText(["Bearbeiten", "Löschen"]);
  await page.keyboard.press("Escape");

  // Zurück zur Liste der Interessenten, von hier und von der Neuvermietung
  const zurListe = page.getByTestId("einheit-leiste").getByRole("link", { name: "Alle Interessenten" });
  await zurListe.click();
  await expect(page).toHaveURL(/\/interessenten$/);
  await page.goto(`/interessenten/${ids.interessent}`);
  await leiste.getByRole("link", { name: "Neuvermietung", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/neuvermietungen/${ids.neuvermietung}$`));
  await expect(zurListe).toHaveAttribute("href", "/interessenten");
  await page.goto(`/mietverhaeltnisse/${ids.mv}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(zurListe).toHaveCount(0);
});

test.describe("Kette: Anrede, Anschrift und Konto der Einheit", () => {
  test.describe.configure({ mode: "serial" });

  // Paket „schreiben2“
  test("Schreiben: Anrede setzen → „Sehr geehrter Herr …“; Anschrift und abweichendes Konto der Einheit; Messdienst-Anlage mit Seitenbereich; Zahlungsziel im Mietkonto", async ({ page }) => {
    await alsAdmin(page);
    const haus = `Haus Anrede ${lauf}`;
    const mieter = `Max Anrede${lauf}`;
    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: "Haus anlegen" }).first().click();
    await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: haus, "Straße und Hausnummer": "Lindenallee 12 + 14", PLZ: "22041", Ort: "Hamburg" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
    const einheit = new URL(page.url()).pathname;

    // Anschrift der Einheit
    await page.locator(`a[href^="${einheit}/bearbeiten"]`).first().click();
    await dialogAbschicken(page, "Haus bearbeiten", { "Straße und Hausnummer der Einheit": "Lindenallee 12", "Zusatz zur Anschrift": "App. 3" }, "Speichern");
    await expect(page.getByText("Lindenallee 12, App. 3")).toBeVisible();

    // Abweichendes Konto: falsche Prüfziffer am Feld, dann gespeichert
    const konto = page.getByTestId("bankverbindung-karte");
    await konto.getByRole("button", { name: "Abweichend festlegen" }).click();
    const kontoDialog = page.getByRole("dialog", { name: "Abweichendes Konto für Mietzahlungen" });
    await feld(kontoDialog, "IBAN").fill("DE88 3704 0044 0532 0130 00");
    await feld(kontoDialog, "Kontoinhaber").fill("Mietkonto Lindenallee");
    await kontoDialog.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(kontoDialog.getByText(/Die Prüfziffer der IBAN stimmt nicht/).first()).toBeVisible();
    await feld(kontoDialog, "IBAN").fill("DE89 3704 0044 0532 0130 00");
    await kontoDialog.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(kontoDialog).toBeHidden();
    await expect(konto.getByText("DE89 3704 0044 0532 0130 00")).toBeVisible();

    // Mietverhältnis mit Anrede: Vorschau im Formular
    await page.goto(`${einheit}?reiter=vermietung`);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
    const mv = formular(page, "Mietverhältnis anlegen");
    await feld(mv, "Beginn").fill("2025-03-01");
    await feld(mv, "Kaltmiete (€ im Monat)").fill("900");
    await feld(mv, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("10");
    await feld(mv, "Name").fill(mieter);
    await expect(mv.getByTestId("anrede-vorschau")).toContainText(`Guten Tag ${mieter},`);
    await feld(mv, "Anrede in Schreiben").selectOption("HERR");
    await expect(mv.getByTestId("anrede-vorschau")).toContainText(`Sehr geehrter Herr Anrede${lauf},`);
    await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mv).toBeHidden();
    await page.getByRole("link", { name: mieter }).first().click();
    await expect(page.getByText(`Anrede in Schreiben: „Sehr geehrter Herr Anrede${lauf},“`)).toBeVisible();
    const mvPfad = new URL(page.url()).pathname;

    // Abrechnung mit einem Posten und der Abrechnung des Messdienstes (vier Seiten)
    await mvReiter(page, "Geld");
    await page.getByRole("button", { name: "Nebenkostenabrechnung erstellen" }).first().click();
    const erstellen = page.getByRole("dialog", { name: "Nebenkostenabrechnung erstellen" });
    await feld(erstellen, "Abrechnungsjahr").fill("2025");
    await erstellen.getByRole("button", { name: "Erstellen", exact: true }).click();
    await expect(page).toHaveURL(/\/abrechnungen\/[^/]+\/nebenkosten/);
    const wegPfad = new URL(page.url()).pathname;
    await page.goto(`${wegPfad}?schritt=kosten`);
    await page.getByRole("button", { name: "Eigenen Posten hinzufügen" }).click();
    const posten = page.getByRole("dialog", { name: "Posten mit Angaben" });
    await feld(posten, "Bezeichnung").fill("Frischwasser");
    await feld(posten, "Kostenart (§ 2 BetrKV)").selectOption("2");
    await feld(posten, "Schlüssel").selectOption("VERBRAUCH");
    await feld(posten, "Gesamtbetrag").fill("6000");
    await feld(posten, "Anteil der Einheit: Zähler").fill("73");
    await feld(posten, "Anteil: Nenner").fill("600");
    await feld(posten, "Einheit der Mengen").selectOption("m³");
    await posten.getByRole("button", { name: "Hinzufügen", exact: true }).click();
    await expect(posten).toBeHidden();

    const messdienst = await PDFDocument.create();
    for (let i = 1; i <= 4; i++) messdienst.addPage([595, 842]).drawText(`Messdienst Blatt ${i}`, { x: 60, y: 700, size: 18 });
    await page.goto(wegPfad.replace("/nebenkosten", ""));
    await page.getByRole("region", { name: "Dokumente" }).getByRole("button", { name: "Hochladen" }).click();
    const hochladen = page.getByRole("dialog", { name: "Dokument hochladen" });
    await hochladen.locator('input[type="file"]').first().setInputFiles({ name: "messdienst.pdf", mimeType: "application/pdf", buffer: Buffer.from(await messdienst.save()) });
    await feld(hochladen, "Titel").fill(`Messdienst ${lauf}`);
    await feld(hochladen, "Rolle in der Abrechnung").selectOption("HEIZKOSTENABRECHNUNG");
    await ladeHoch(hochladen, `Messdienst ${lauf}`);

    // Schreiben: Seitenbereich außerhalb → Fehler am Feld; 1–2 → Anlage hinten, Anrede, Anschrift, Konto, Einheit des Verbrauchs
    await page.goto(`${wegPfad}?schritt=ergebnis`);
    await page.getByRole("button", { name: "Schreiben erzeugen (PDF)" }).click();
    const d = page.getByRole("dialog", { name: "Schreiben an den Mieter erzeugen" });
    await expect(d.getByText(/Anrede: „Sehr geehrter Herr Anrede/)).toBeVisible();
    await feld(d, "Datum des Schreibens").fill("2026-12-01");
    await feld(d, "Zahlbar bzw. Erstattung bis").fill("2027-01-15");
    await waehleDokument(feld(d, "Dokument als Anlage anhängen"), `Messdienst ${lauf}`);
    await feld(d, "Seiten der Anlage").fill("1–9");
    await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(d.getByText("Das Dokument hat nur 4 Seiten.").first()).toBeVisible();
    await feld(d, "Seiten der Anlage").fill("1–2");
    await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(d).toBeHidden();
    const link = page.locator('a[href^="/api/dokumente/"]').filter({ hasText: "Betriebskostenabrechnung 01.03. bis 31.12.2025" });
    await expect(link).toBeVisible();
    const pdf = await pdfUnter(page, (await link.getAttribute("href"))!);
    expect(pdf.text).toContain(`Sehr geehrter Herr Anrede${lauf},`);
    expect(pdf.text).toContain(`Herrn ${mieter} Lindenallee 12, App. 3 22041 Hamburg`);
    expect(pdf.text).toContain("auf das Konto von Mietkonto Lindenallee, IBAN DE89 3704 0044 0532 0130 00");
    expect(pdf.text).toContain("Verbrauch 73 von 600 m³");
    expect(pdf.seiten.at(-1)).toContain("Messdienst Blatt 2");
    expect(pdf.text).not.toContain("Messdienst Blatt 3");
    expect(pdf.text).not.toContain("Mustertext");

    // Versenden: das Zahlungsziel steht im Mietkonto
    await page.getByRole("button", { name: "Als versendet markieren" }).click();
    const versand = page.getByRole("dialog", { name: "Abrechnung versendet?" });
    await expect(versand.getByText(/Fällig laut Schreiben am 15\.01\.2027/)).toBeVisible();
    await versand.getByRole("button", { name: "Versendet", exact: true }).click();
    await expect(versand).toBeHidden();
    await page.goto(wegPfad.replace("/nebenkosten", ""));
    await expect(page.getByText("15.01.2027").first()).toBeVisible();
    await page.goto(`${mvPfad}?reiter=geld`);
    await expect(page.getByText(/Nebenkostenabrechnung 2025/).first()).toBeVisible();
  });

  // Paket „nacharbeit3“: am Haus aus „Schreiben: Anrede setzen“ (eigene Anschrift und eigenes Konto der Einheit)
  test("Eigentümer als Person kennzeichnen; Mietvertrag übernimmt Anschrift und Konto der Einheit", async ({ page }) => {
    await alsAdmin(page);
    const name = `Muster Bau ${lauf}`;
    await page.goto("/eigentuemer");
    await page.getByRole("button", { name: "Eigentümer anlegen" }).first().click();
    await dialogAbschicken(page, "Eigentümer anlegen", { "Name oder Firma": name, Anschrift: "Eigenweg 2, 10115 Berlin" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText(/nach dem Namen angenommen: Gesellschaft oder Gemeinschaft, Schreiben mit „wir“/)).toBeVisible();
    await page.getByRole("button", { name: "Bearbeiten", exact: true }).click();
    const bearbeiten = page.getByRole("dialog", { name: "Eigentümer bearbeiten" });
    await feld(bearbeiten, "Person oder Gesellschaft").selectOption("PERSON");
    await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(bearbeiten).toBeHidden();
    await expect(page.getByText("natürliche Person – Schreiben als alleiniger Vermieter mit „ich“")).toBeVisible();

    await page.goto("/mieter");
    await page.getByRole("link", { name: `Max Anrede${lauf}` }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(`Max Anrede${lauf}`) })).toBeVisible();
    await mvReiter(page, "Vertrag");
    await page.getByRole("button", { name: "Mietvertrag erstellen" }).first().click();
    await page.getByRole("dialog", { name: "Mietvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).click();
    await expect(page).toHaveURL(/\/mietvertraege\/[^/]+$/);
    await page.waitForLoadState("networkidle");
    await expect(page.locator('[id$="-mietsache.strasse"]')).toHaveValue("Lindenallee 12, App. 3");
    await expect(page.locator('[id$="-zahlung.iban"]')).toHaveValue("DE89 3704 0044 0532 0130 00");
    await expect(page.locator('[id$="-zahlung.inhaber"]')).toHaveValue("Mietkonto Lindenallee");
    await fuelleMietvertrag(page);
    const vertragPfad = new URL(page.url()).pathname;
    await page.getByRole("button", { name: "Vertrag erzeugen" }).click();
    await page.getByRole("dialog", { name: "Vertrag erzeugen?" }).getByRole("button", { name: "Vertrag erzeugen" }).click();
    await vomPdfZumVertrag(page, vertragPfad);
    const pdf = await pdfUnter(page, (await page.getByRole("link", { name: "PDF öffnen (Fassung ohne Unterschrift)" }).getAttribute("href"))!);
    expect(pdf.text).toContain("Lindenallee 12, App. 3, 22041 Hamburg");
    expect(pdf.text).toContain("Mietkonto Lindenallee");
    expect(pdf.text).toContain("DE89 3704 0044 0532 0130 00");
  });
});

// Paket „luecken“: Am Handy bettet der Browser PDFs nicht ein; das gerade erzeugte geht trotzdem ohne weiteren Tipp auf.
test("Handy: Nach „Vertrag erzeugen“ geht das PDF von selbst auf, zurück geht es über die Dateiansicht zum Vertrag; installiert bleibt es bei „Anzeigen“", async ({ baseURL }) => {
  // Eigener Start: Nur das volle Chromium hat den PDF-Betrachter; die Kurzfassung ohne Fenster lüde das PDF herunter.
  const voll = await chromium.launch({ channel: "chromium" });
  try {
    for (const { geraet, installiert } of [{ geraet: "Pixel 7", installiert: false }, { geraet: "iPhone 15", installiert: false }, { geraet: "Pixel 7", installiert: true }]) {
      const { defaultBrowserType: _, ...profil } = devices[geraet];
      const ctx = await voll.newContext({ locale: "de-DE", timezoneId: "Europe/Berlin", ...profil, baseURL });
      const meldungen: string[] = [];
      await beobachte(ctx, meldungen);
      if (installiert) {
        await ctx.addInitScript(() => {
          const echt = window.matchMedia.bind(window);
          window.matchMedia = (frage) => echt(frage === "(display-mode: standalone)" ? "all" : frage);
        });
      }
      const page = await ctx.newPage();
      // Als ganze Seite geöffnet, fragt der Browser zu einer Datei /favicon.ico an; die App hat nur /icon.svg (404 in der Konsole).
      await page.route("**/favicon.ico", (r) => r.fulfill({ status: 204 }));
      await alsAdmin(page);
      await page.goto(`${mietverhaeltnisPfad}?reiter=vertrag`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("region", { name: "Mietvertrag", exact: true }).getByRole("button", { name: "Mietvertrag erstellen" }).first().tap();
      await page.getByRole("dialog", { name: "Mietvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).tap();
      await expect(page).toHaveURL(/\/mietvertraege\/[^/]+$/);
      const vertragPfad = new URL(page.url()).pathname;
      await page.waitForLoadState("networkidle");
      await fuelleMietvertrag(page);
      const abrufe: string[] = [];
      page.on("request", (r) => /^\/api\/dokumente\/[^/]+\/datei$/.test(new URL(r.url()).pathname) && abrufe.push(r.url()));
      await page.getByRole("button", { name: "Vertrag erzeugen" }).tap();
      await page.getByRole("dialog", { name: "Vertrag erzeugen?" }).getByRole("button", { name: "Vertrag erzeugen" }).tap();
      if (!installiert) {
        await expect(page).toHaveURL(/\/api\/dokumente\/[^/]+\/datei$/);
        // ein Abruf je Ansicht, sonst stimmt das Protokoll nicht
        expect(new Set(abrufe).size, geraet).toBe(1);
        expect(ctx.pages()).toHaveLength(1);
        await page.goBack();
      }
      // Zurück in der Ansicht: kein zweites Öffnen, die Knöpfe stehen da
      await expect(page).toHaveURL(/\/datei\/dokument\/[^/]+$/);
      await expect(page.getByRole("link", { name: "Anzeigen", exact: true })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page).toHaveURL(/\/datei\/dokument\/[^/]+$/);
      expect(abrufe.length, geraet).toBe(installiert ? 0 : 1);
      await page.getByRole("button", { name: "Zurück", exact: true }).tap();
      await expect(page).toHaveURL(new RegExp(`${vertragPfad}$`));
      expect(meldungen, "CSP-Verstöße oder Konsolenfehler").toEqual([]);
      await ctx.close();
    }
  } finally {
    await voll.close();
  }
});

// Paket „mieterhoehung“: Verlangen vom Prüfen bis zur neuen Mietstufe, Wechsel auf Index- und Staffelmiete am selben Mietverhältnis
test("Mieterhöhung prüfen, Verlangen als PDF, Zustimmung legt die Stufe an; Indexmiete rechnet mit Rechenweg; Staffeln stehen als künftige Stufen", async ({ page }) => {
  await alsAdmin(page);
  const mieter = `Mona Miete${lauf}`;
  const inTagen = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const deutsch = (s: string) => s.split("-").reverse().join(".");
  /** Erster des Monats `n` Monate nach dem Monat eines Tages. */
  const erster = (s: string, n: number) => new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 10);

  await page.goto("/wohnobjekte/neu?art=haus");
  await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: `Haus Miete ${lauf}`, "Straße und Hausnummer": "Mietweg 5", PLZ: "04109", Ort: "Leipzig", "Wohnfläche (m²)": "80" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
  const einheit = new URL(page.url()).pathname;
  await page.goto(`${einheit}?reiter=vermietung`);
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
  const anlegen = formular(page, "Mietverhältnis anlegen");
  await feld(anlegen, "Beginn").fill("2020-01-01");
  await feld(anlegen, "Kaltmiete (€ im Monat)").fill("800");
  await feld(anlegen, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("190");
  await feld(anlegen, "Name").fill(mieter);
  await anlegen.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(anlegen).toBeHidden();
  await page.getByRole("link", { name: mieter }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(mieter) })).toBeVisible();
  const mv = new URL(page.url()).pathname;
  await mvReiter(page, "Geld");
  const bereich = page.getByRole("region", { name: "Mietanpassung" });

  // Ohne Vergleichsmiete: Was fehlt, steht mit Link da; eingetragen wird es an der Einheit.
  await bereich.getByRole("link", { name: "Mieterhöhung prüfen" }).click();
  await expect(page.getByRole("list", { name: "Was fehlt" })).toContainText("die ortsübliche Vergleichsmiete je m²");
  await page.goto(einheit);
  await page.getByRole("button", { name: "Abweichend eintragen" }).click();
  const vergleich = page.getByRole("dialog", { name: "Vergleichsmiete dieser Einheit" });
  await feld(vergleich, "Vergleichsmiete von (je m²)").fill("9");
  await feld(vergleich, "bis (je m²)").fill("13");
  await feld(vergleich, "Mittelwert (je m², optional)").fill("11");
  await feld(vergleich, "Quelle").fill("Mietspiegel Musterstadt 2026, Feld B 4");
  await feld(vergleich, "Art der Begründung").selectOption("MIETSPIEGEL");
  await vergleich.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(vergleich).toBeHidden();

  // 80 m² × 11 € = 880 € liegt unter der Kappungsgrenze von 960 €
  await page.goto(`${mv}/mieterhoehung`);
  await expect(page.locator("[data-hoechstmiete]")).toHaveText(/880,00\s€ \(80,00\s€ mehr als bisher\)/);
  const form = page.getByRole("form", { name: "Mieterhöhung prüfen" });
  await feld(form, "Neue Kaltmiete im Monat").fill("990");
  await expect(form.getByText(/Über der Kappungsgrenze: nach den eingetragenen Werten höchstens 960,00\s€/)).toBeVisible();
  await expect(form.getByRole("button", { name: "PDF erzeugen", exact: true })).toBeDisabled();
  await form.getByRole("button", { name: /^Höchstbetrag 880,00\s€ einsetzen$/ }).click();
  await form.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === mv);
  const verlangen = bereich.locator('[data-mieterhoehung="VERGLEICHSMIETE"]');
  await expect(verlangen).toContainText("erzeugt, noch nicht versendet");
  await verlangen.getByRole("link", { name: "PDF ansehen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Mieterhöhungsverlangen vom/ })).toBeVisible();
  const dokumentId = new URL(page.url()).pathname.split("/").pop();
  const pdf = await pdfUnter(page, `/api/dokumente/${dokumentId}/datei`);
  expect(pdf.seiten.at(-1)).toContain("Zustimmung zur Mieterhöhung");
  expect(pdf.text).toMatch(/Mietspiegel Musterstadt 2026, Feld B 4/);

  // Versand, Zustimmung → neue Stufe; vorher ist die Miete unverändert
  await page.goto(`${mv}?reiter=geld`);
  await verlangen.getByRole("button", { name: "Als versendet vermerken" }).click();
  await page.getByRole("dialog", { name: "Als versendet vermerken" }).getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(verlangen).toContainText("versendet am");
  const wirksam = deutsch(erster(inTagen(3), 3));
  await expect(page.getByText(`ab ${wirksam}`, { exact: true })).toHaveCount(0);
  await verlangen.getByRole("button", { name: "Zustimmung erhalten" }).click();
  const zustimmung = page.getByRole("dialog", { name: "Zustimmung erhalten" });
  await expect(feld(zustimmung, "Neue Kaltmiete im Monat")).toHaveValue("880,00");
  await zustimmung.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(zustimmung).toBeHidden();
  await expect(verlangen).toContainText("Zustimmung erhalten am");
  const stufe = page.getByRole("listitem").filter({ hasText: `ab ${wirksam}` }).filter({ hasText: "warm" });
  await expect(stufe).toContainText("künftig");
  await expect(stufe).toContainText(/880,00\s€ kalt · 190,00\s€ Vorauszahlung/);
  await expect(stufe).toContainText("Vergleichsmiete");

  // Indexmiete: § 558 entfällt mit Begründung; Rechnung und verschiedene Basisjahre
  await bereich.getByRole("button", { name: "Art ändern" }).click();
  const art = page.getByRole("dialog", { name: "Art der Mietanpassung" });
  await feld(art, "Wie ändert sich die Miete?").selectOption("INDEXMIETE");
  await feld(art, "Monat des Indexstands").fill("11.2025");
  await feld(art, "Verbraucherpreisindex").fill("120,0");
  await feld(art, "Basisjahr (= 100)").fill("2020");
  await art.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(art).toBeHidden();
  await expect(bereich.getByText(/ausgeschlossen \(§ 557b Abs. 2 BGB\)/)).toBeVisible();
  await expect(bereich.getByRole("link", { name: "Mieterhöhung prüfen" })).toHaveCount(0);
  await bereich.getByRole("link", { name: "Indexanpassung prüfen" }).click();
  const index = page.getByRole("form", { name: "Indexanpassung prüfen" });
  // Zugang erst zwei Jahre nach der neuen Stufe, damit die Jahresfrist passt
  await feld(index, "Datum des Schreibens").fill(erster(inTagen(3), 24));
  await feld(index, "Monat").fill("11.2026");
  await feld(index, "Verbraucherpreisindex").fill("123,0");
  await feld(index, "Basisjahr (= 100)").fill("2025");
  await expect(index.getByText(/verschiedene Basisjahre \(2020 und 2025\)/)).toBeVisible();
  await feld(index, "Basisjahr (= 100)").fill("2020");
  await expect(index.locator("[data-indexmiete]")).toHaveText(/Neue Kaltmiete: 902,00\s€ statt 880,00\s€ \(22,00\s€ mehr\)/);
  await expect(index.getByText(/noch nicht verkündet/)).toBeVisible();
  await index.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === mv);
  const erklaerung = bereich.locator('[data-mieterhoehung="INDEX"]');
  await erklaerung.getByRole("button", { name: "Zurückziehen" }).click();
  await page.getByRole("dialog", { name: "Als zurückgezogen vermerken" }).getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(erklaerung).toContainText("zurückgezogen am");

  // Staffelmiete: zwei Staffeln, die zweite zu früh → Warnung, gespeichert wird trotzdem
  await bereich.getByRole("button", { name: "Art ändern" }).click();
  await feld(art, "Wie ändert sich die Miete?").selectOption("STAFFELMIETE");
  await art.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(art).toBeHidden();
  await bereich.getByRole("link", { name: "Staffeln erfassen" }).click();
  const staffeln = page.getByRole("form", { name: "Staffeln erfassen" });
  const [s1, s2] = [erster(inTagen(3), 15), erster(inTagen(3), 21)];
  await feld(staffeln, "Staffel 1: gilt ab").fill(s1);
  await staffeln.locator('[data-staffel="1"]').getByLabel("Neue Kaltmiete im Monat").fill("900");
  await staffeln.getByRole("button", { name: "Weitere Staffel" }).click();
  await feld(staffeln, "Staffel 2: gilt ab").fill(s2);
  await staffeln.locator('[data-staffel="2"]').getByLabel("Neue Kaltmiete im Monat").fill("920");
  await expect(staffeln.getByText(/liegt weniger als ein Jahr \(§ 557a Abs. 2 BGB\)/)).toBeVisible();
  await staffeln.getByRole("button", { name: "Staffeln eintragen", exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === mv);
  await expect(bereich.getByRole("list", { name: "Nächste Staffeln" }).getByRole("listitem")).toHaveText([new RegExp(`ab ${deutsch(s1)}: 900,00\\s€ kalt`), new RegExp(`ab ${deutsch(s2)}: 920,00\\s€ kalt`)]);

  // Am Handy scrollt nichts waagerecht
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// Paket „kuendigung“: eigenes Haus mit einem Mietverhältnis, damit andere Schritte unberührt bleiben
test("Kündigung erfassen, bestätigen, Schreiben und Aufgaben, zurücknehmen; Aufhebungsvertrag bis zum übernommenen Mietende", async ({ page }) => {
  await alsAdmin(page);
  const haus = `Haus Auszug ${lauf}`;
  const mieter = `Karla Auszug${lauf}`;
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: haus, "Straße und Hausnummer": "Auszugweg 3", PLZ: "20095", Ort: "Hamburg" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: haus, exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: "Whg. links" }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: "Whg. links", exact: true }).click();
  await einheitReiter(page, "Vermietung");
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  const anlegen = await dialogAbschicken(page, "Mietverhältnis anlegen", { Beginn: "2026-01-01", "Kaltmiete (€ im Monat)": "700", "Kaution (€)": "2100", Name: mieter }, "Anlegen");
  await expect(anlegen).toBeHidden();
  await page.getByRole("link", { name: mieter }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: mieter })).toBeVisible();
  const mvPfad = new URL(page.url()).pathname;

  await mvReiter(page, "Vertrag");
  // Erfassen: Zugang Montag, 03.08.2026 → Ende 31.10.2026; Abweichung verlangt eine Begründung
  await page.getByRole("button", { name: "Kündigung erfassen" }).click();
  const erfassen = page.getByRole("dialog", { name: "Kündigung erfassen" });
  await feld(erfassen, "Zugang am").fill("2026-08-03");
  await expect(erfassen.locator("[data-frist]")).toContainText("Berechnetes Mietende: 31.10.2026");
  await feld(erfassen, "Gekündigt hat").selectOption("VERMIETER");
  await expect(erfassen.locator("[data-frist]")).toContainText("noch keine fünf Jahre");
  await feld(erfassen, "Gekündigt hat").selectOption("MIETER");
  await feld(erfassen, "Mietende festlegen").fill("2026-09-30");
  await feld(erfassen, "Dokument der Kündigung").selectOption("datei");
  await erfassen.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(erfassen.getByText(/Bitte eine Datei wählen/)).toBeVisible();
  await feld(erfassen, "Dokument der Kündigung").selectOption("kein");
  await erfassen.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(erfassen.getByText(/Bitte kurz begründen/)).toBeVisible();
  await feld(erfassen, "Mietende festlegen").fill("");
  await expect(feld(erfassen, "Begründung für das abweichende Mietende")).toHaveCount(0);
  await erfassen.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(erfassen).toBeHidden();
  await expect(page.locator('[data-kuendigung="ERFASST"]')).toContainText("31.10.2026");

  await page.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await page.getByRole("dialog", { name: "Kündigung bestätigen?" }).getByRole("button", { name: "Bestätigen", exact: true }).click();
  const fest = page.locator('[data-kuendigung="BESTAETIGT"]');
  await expect(fest).toBeVisible();

  await fest.getByRole("button", { name: "Bestätigung schreiben" }).click();
  const schreiben = page.getByRole("dialog", { name: "Bestätigung Ihrer Kündigung" });
  await expect(schreiben.getByText(/Muster ohne Rechtsberatung/)).toBeVisible();
  await feld(schreiben, "Datum des Schreibens").fill("2026-08-05");
  await schreiben.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(schreiben).toBeHidden();
  const dokument = (await fest.locator('a[href^="/dokumente/"]').first().getAttribute("href"))!.split("/").pop();
  const pdf = await pdfUnter(page, `/api/dokumente/${dokument}/datei`);
  expect(pdf.text).toContain("Bestätigung Ihrer Kündigung");
  expect(pdf.text).toContain("31.10.2026");

  // Aufgaben: eine abgewählt, danach nicht noch einmal angeboten
  await fest.getByRole("button", { name: "Aufgaben zum Auszug" }).click();
  const aufgaben = page.getByRole("dialog", { name: "Aufgaben zum Auszug anlegen" });
  await aufgaben.getByRole("checkbox", { name: /^Neuvermietung vorbereiten/ }).uncheck();
  await aufgaben.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page.getByText("6 Aufgaben angelegt")).toBeVisible();
  await expect(aufgaben).toBeHidden();
  await fest.getByRole("button", { name: "Aufgaben zum Auszug" }).click();
  await expect(aufgaben.getByRole("link", { name: "schon angelegt" })).toHaveCount(6);
  await aufgaben.getByRole("button", { name: "Abbrechen", exact: true }).click();

  await fest.getByRole("button", { name: "Zurücknehmen", exact: true }).click();
  const zurueck = page.getByRole("dialog", { name: "Kündigung zurücknehmen?" });
  await expect(zurueck).toContainText("Das Mietende am 31.10.2026 entfällt");
  await zurueck.getByRole("button", { name: "Zurücknehmen", exact: true }).click();
  await expect(page.getByText(/6 offene Aufgaben zum Auszug bleiben bestehen/)).toBeVisible();
  await expect(page.getByText("seit 01.01.2026").first()).toBeVisible();

  // Aufhebungsvertrag
  await page.getByRole("button", { name: "Aufhebungsvertrag erstellen" }).click();
  await page.getByRole("dialog", { name: "Aufhebungsvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(page).toHaveURL(/\/aufhebungsvertraege\/[^/]+$/);
  await page.waitForLoadState("networkidle");
  const vertrag = page.getByRole("form", { name: "Aufhebungsvertrag" });
  await expect(page.getByText(/Zum Erzeugen fehlt noch:.*Ende des Mietverhältnisses/)).toBeVisible();
  await feld(vertrag, "Ende des Mietverhältnisses").fill("2027-03-31");
  await feld(vertrag, "Rückgabe spätestens am").fill("2027-03-31");
  await feld(vertrag, "Vermieter").fill("Vera Beispiel");
  await feld(vertrag, "Anschrift des Vermieters").fill("Beispielweg 1, 20095 Hamburg");
  await feld(vertrag, "Ausgleichszahlung").selectOption("MIETER");
  await feld(vertrag, "Betrag").fill("1500");
  await feld(vertrag, "Fällig am").fill("2027-04-05");
  await expect(page.getByText(/zuerst zwischenspeichern/)).toBeVisible();
  await vertrag.getByRole("button", { name: "Zwischenspeichern" }).click();
  await expect(page.getByRole("article")).toContainText(/Der Vermieter zahlt an den Mieter einmalig 1\.500,00\s€/);
  await page.getByRole("button", { name: "Vertrag erzeugen", exact: true }).click();
  await page.getByRole("dialog", { name: "Aufhebungsvertrag erzeugen?" }).getByRole("button", { name: "Vertrag erzeugen", exact: true }).click();
  await expect(page.getByRole("link", { name: "PDF öffnen (Fassung ohne Unterschrift)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mietende übernehmen" })).toHaveCount(0);

  await page.getByRole("button", { name: "Unterschriebenes Exemplar anhängen" }).click();
  const exemplar = page.getByRole("dialog", { name: "Unterschriebenes Exemplar anhängen" });
  await feld(exemplar, "Datei oder Foto").setInputFiles({ name: "aufhebung.png", mimeType: "image/png", buffer: testPng(40, 60) });
  await exemplar.getByRole("button", { name: "Anhängen", exact: true }).click();
  await expect(exemplar).toBeHidden();
  await page.getByRole("button", { name: "Mietende übernehmen" }).click();
  await page.getByRole("dialog", { name: "Mietende übernehmen?" }).getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(page.getByText("Das Mietende am 31.03.2027 ist am Mietverhältnis eingetragen.")).toBeVisible();
  await page.goto(mvPfad);
  await expect(page.getByText("01.01.2026 – 31.03.2027").first()).toBeVisible();
});

// Paket „nacharbeit5“: eigenes Haus; der Vermieter kündigt zuerst, der Mieter danach zu einem späteren und dann zu einem früheren Tag
test("Kündigungen beider Seiten: das frühere Ende gilt, beim Zurücknehmen das der anderen", async ({ page }) => {
  await alsAdmin(page);
  const haus = `Haus Zweiseitig ${lauf}`;
  const mieter = `Zoe Zweiseitig${lauf}`;
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: haus, "Straße und Hausnummer": "Doppelweg 2", PLZ: "20095", Ort: "Hamburg" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: haus, exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: "Whg. rechts" }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: "Whg. rechts", exact: true }).click();
  await einheitReiter(page, "Vermietung");
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  await expect(await dialogAbschicken(page, "Mietverhältnis anlegen", { Beginn: "2026-01-01", "Kaltmiete (€ im Monat)": "700", Name: mieter }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: mieter }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: mieter })).toBeVisible();

  await mvReiter(page, "Vertrag");
  const karte = page.locator("#kuendigung");
  const seite = (von: "Mieters" | "Vermieters") => karte.getByRole("region", { name: `Kündigung des ${von}`, exact: true });
  const bestaetigen = async (von: "Mieters" | "Vermieters", text: RegExp) => {
    await seite(von).getByRole("button", { name: "Bestätigen", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Kündigung bestätigen?" });
    await expect(dialog).toContainText(text);
    await dialog.getByRole("button", { name: "Bestätigen", exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  const zuruecknehmen = async (von: "Mieters" | "Vermieters", text: RegExp) => {
    await seite(von).getByRole("button", { name: "Zurücknehmen", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Kündigung zurücknehmen?" });
    await expect(dialog).toContainText(text);
    await dialog.getByRole("button", { name: "Zurücknehmen", exact: true }).click();
    await expect(dialog).toBeHidden();
  };

  // Vermieter: Zugang 03.08.2026 → Ende 31.10.2026
  await karte.getByRole("button", { name: "Kündigung erfassen", exact: true }).click();
  const erste = page.getByRole("dialog", { name: "Kündigung erfassen", exact: true });
  await feld(erste, "Gekündigt hat").selectOption("VERMIETER");
  await feld(erste, "Zugang am").fill("2026-08-03");
  await erste.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(erste).toBeHidden();
  await bestaetigen("Vermieters", /auf den 31\.10\.2026 gesetzt/);
  await seite("Vermieters").getByRole("button", { name: "Aufgaben zum Auszug" }).click();
  const aufgaben = page.getByRole("dialog", { name: "Aufgaben zum Auszug anlegen" });
  await expect(aufgaben.getByLabel("Fällig: Nebenkosten für die Mietzeit abrechnen")).toHaveValue("2027-12-31");
  await aufgaben.getByLabel("Fällig: Zähler ablesen").fill("2099-10-31");
  await aufgaben.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(aufgaben).toBeHidden();

  // Mieter: nur diese Seite steht zur Wahl; ein späteres Ende ändert nichts
  const erfasseMieter = async (ende: string, hinweis: string) => {
    await karte.getByRole("button", { name: "Kündigung des Mieters erfassen", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Kündigung des Mieters erfassen" });
    await expect(feld(dialog, "Gekündigt hat").getByRole("option")).toHaveText(["Mieter"]);
    await feld(dialog, "Art der Kündigung").selectOption("SONDERKUENDIGUNG");
    await feld(dialog, "Zugang am").fill("2026-08-10");
    await feld(dialog, "Mietende festlegen").fill(ende);
    await expect(dialog.locator("[data-frist]")).toContainText(hinweis);
    await dialog.getByRole("button", { name: "Erfassen", exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  await erfasseMieter("2026-12-31", "Bestätigen ändert es nicht");
  await expect(karte.getByRole("button", { name: /^Kündigung .*erfassen$/ })).toHaveCount(0);
  await bestaetigen("Mieters", /Das Mietende bleibt der 31\.10\.2026; nach dieser Kündigung wäre es der 31\.12\.2026/);
  await expect(page.getByText(/Bestätigt\. Das Mietende bleibt der 31\.10\.2026/)).toBeVisible();
  await expect(seite("Vermieters")).toContainText("bestimmt das Mietende");
  await expect(seite("Mieters")).not.toContainText("bestimmt das Mietende");
  await expect(karte.getByRole("button", { name: "Aufgaben zum Auszug" })).toHaveCount(0);

  await seite("Mieters").getByRole("button", { name: "Bestätigung schreiben" }).click();
  const schreiben = page.getByRole("dialog", { name: "Bestätigung Ihrer Kündigung" });
  await expect(schreiben).toContainText("ergibt sich aus der Kündigung des Vermieters");
  await feld(schreiben, "Datum des Schreibens").fill("2026-08-12");
  await schreiben.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(schreiben).toBeHidden();
  const dokument = (await seite("Mieters").locator('a[href^="/dokumente/"]').first().getAttribute("href"))!.split("/").pop();
  expect((await pdfUnter(page, `/api/dokumente/${dokument}/datei`)).text.replace(/\s+/g, " ")).toContain("vom früheren Ende am 31.10.2026 aus");

  // Mieter kündigt neu zu einem früheren Tag: das Ende rückt vor, die zu spät fällige Aufgabe wird genannt
  await zuruecknehmen("Mieters", /Das Mietende am 31\.10\.2026 bleibt/);
  await erfasseMieter("2026-09-30", "Bestätigen setzt es auf den 30.09.2026");
  await bestaetigen("Mieters", /auf den 30\.09\.2026 gesetzt \(bisher 31\.10\.2026\)/);
  await expect(seite("Mieters")).toContainText("bestimmt das Mietende");
  await expect(page.getByText("01.01.2026 – 30.09.2026").first()).toBeVisible();
  await expect(karte.getByRole("list", { name: "Zu spät fällige Aufgaben" })).toContainText("Zähler ablesen – fällig 31.10.2099");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });

  await zuruecknehmen("Mieters", /auf den 31\.10\.2026 gesetzt \(Kündigung des Vermieters\)/);
  await expect(page.getByText("01.01.2026 – 31.10.2026").first()).toBeVisible();
  await zuruecknehmen("Vermieters", /Das Mietende am 31\.10\.2026 entfällt/);
  await expect(page.getByText("seit 01.01.2026").first()).toBeVisible();
});

// Paket „nacharbeit6“: Schreiben an den Mieter erzeugt, danach rückt das Ende durch den Vermieter vor
test("Überholte Bestätigung einer Kündigung: Hinweis in der Karte, neu erzeugt ist er weg", async ({ page }) => {
  await alsAdmin(page);
  const haus = `Haus Überholt ${lauf}`;
  const mieter = `Uwe Überholt${lauf}`;
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: haus, "Straße und Hausnummer": "Rückweg 6", PLZ: "20095", Ort: "Hamburg" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: haus, exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: "Whg. links" }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: "Whg. links", exact: true }).click();
  await einheitReiter(page, "Vermietung");
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  await expect(await dialogAbschicken(page, "Mietverhältnis anlegen", { Beginn: "2026-01-01", "Kaltmiete (€ im Monat)": "700", Name: mieter }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: mieter }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: mieter })).toBeVisible();

  await mvReiter(page, "Vertrag");
  const karte = page.locator("#kuendigung");
  const seite = (von: "Mieters" | "Vermieters") => karte.getByRole("region", { name: `Kündigung des ${von}`, exact: true });
  const bestaetigen = async (von: "Mieters" | "Vermieters") => {
    await seite(von).getByRole("button", { name: "Bestätigen", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Kündigung bestätigen?" });
    await dialog.getByRole("button", { name: "Bestätigen", exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  const schreibe = async (knopf: string, datum: string) => {
    await seite("Mieters").getByRole("button", { name: knopf, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Bestätigung Ihrer Kündigung" });
    await feld(dialog, "Datum des Schreibens").fill(datum);
    await dialog.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  const hinweis = karte.getByTestId("bestaetigung-hinweis");

  // Mieter: Zugang 03.08.2026 → 31.10.2026
  await karte.getByRole("button", { name: "Kündigung erfassen", exact: true }).click();
  const erste = page.getByRole("dialog", { name: "Kündigung erfassen", exact: true });
  await feld(erste, "Zugang am").fill("2026-08-03");
  await erste.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(erste).toBeHidden();
  await bestaetigen("Mieters");
  await schreibe("Bestätigung schreiben", "2026-08-05");
  await expect(seite("Mieters").locator('a[href^="/dokumente/"]')).toHaveCount(1);
  await expect(hinweis).toHaveCount(0);

  // Vermieter kündigt zu einem früheren Tag: das Schreiben nennt den falschen
  await karte.getByRole("button", { name: "Kündigung des Vermieters erfassen", exact: true }).click();
  const zweite = page.getByRole("dialog", { name: "Kündigung des Vermieters erfassen" });
  await feld(zweite, "Art der Kündigung").selectOption("SONDERKUENDIGUNG");
  await feld(zweite, "Zugang am").fill("2026-08-10");
  await feld(zweite, "Mietende festlegen").fill("2026-09-30");
  await zweite.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(zweite).toBeHidden();
  await bestaetigen("Vermieters");
  await expect(hinweis).toContainText("Es nennt den 31.10.2026 als Mietende. Am Mietverhältnis gilt der 30.09.2026.");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });

  await schreibe("Bestätigung neu erzeugen", "2026-08-12");
  await expect(hinweis).toHaveCount(0);
  await expect(seite("Mieters").getByRole("button", { name: "Bestätigung schreiben", exact: true })).toBeVisible();
});

test("Neuvermietung beginnen; Interessent: Link erzeugen, ohne Anmeldung ausfüllen, Vorschläge übernehmen, widerrufen; als Mieter übernehmen; Wohnungsgeberbestätigung", async ({ page, browser, baseURL }) => {
  await alsAdmin(page);
  const einheit = `Freie ${lauf}`;
  const nachname = `Neumieter${lauf}`;
  const objektId = await page.goto(wohnungPfad).then(() => page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().getAttribute("href"));
  await page.goto(`${objektId}?reiter=einheiten`);
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: einheit, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
  await einheitReiter(page, "Vermietung");
  await page.getByRole("button", { name: "Neuvermietung beginnen" }).click();
  await dialogAbschicken(page, "Neuvermietung beginnen", { "Kaltmiete im Monat": "700", "Kalte Nebenkosten im Monat": "120", "Heizkosten im Monat": "80", Kaution: "2100" }, "Beginnen");
  await expect(page).toHaveURL(/\/neuvermietungen\/[^/?]+$/);
  const neuvermietung = page.url();
  await page.getByTestId("angebot-karte").getByRole("button", { name: "Ändern" }).click();
  await expect(await dialogAbschicken(page, "Angebot ändern", { "Haushaltsstrom über die Nebenkosten": "30" }, "Speichern")).toBeHidden();
  await expect(page.getByTestId("angebot-karte")).toContainText(/820,00\s€/); // Bruttokaltmiete
  // Vertragsbedingungen: gelten für den Vertragsentwurf und später für den Mietvertrag
  // Die Schrittleiste nennt früh, was dem Vertrag später fehlte
  await expect(wegSchritt(page, "bedingungen")).toContainText("Zustand bei Übergabe");
  await page.getByTestId("bedingungen-karte").getByRole("link", { name: "Festlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vertragsbedingungen" })).toBeVisible();
  await page.getByRole("radio", { name: "renoviert", exact: true }).check();
  await page.getByRole("button", { name: "Kostenart hinzufügen" }).click();
  await page.getByLabel("Kostenart 1", { exact: true }).selectOption("8");
  await page.getByLabel("Umlageschlüssel für Nr. 8 Straßenreinigung und Müll").selectOption("EINHEITEN");
  // Strom aus einer Anlage des Hauses: Standard aus mit rotem Hinweis, an in der Vorauszahlung auf Betriebskosten
  await expect(page.getByTestId("strom-risiko")).toContainText("auf den Kosten sitzen bleiben");
  await expect(page.getByTestId("haushaltsstrom-hinweis")).toBeVisible();
  await page.getByRole("checkbox", { name: /^Strom der Wohnung aus einer Anlage des Hauses/ }).check();
  await expect(page.getByTestId("haushaltsstrom-hinweis")).toHaveCount(0);
  await expect(page.getByTestId("haushaltsstrom-geregelt")).toContainText(/30,00\s€/);
  await page.getByLabel("Bezeichnung der Anlage (freiwillig)").fill("Blockheizkraftwerk im Keller");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText(/^Gespeichert um /)).toBeVisible();
  await page.goto(neuvermietung);
  await expect(page.getByTestId("bedingungen-karte")).toContainText("Einheiten (zu gleichen Teilen)");
  await page.getByRole("link", { name: "Interessent anlegen" }).click();
  await feld(formular(page, "Interessent anlegen"), "Stand").selectOption("WILL_ANMIETEN");
  await dialogAbschicken(page, "Interessent anlegen", { Vorname: "Nele", Name: nachname, Telefon: "030 111" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Nele ${nachname}`);
  await expect(page).toHaveURL(/\/interessenten\/[^/?]+$/);
  const interessent = page.url();

  const setzeStand = async (stand: string, text: string) => {
    await page.getByRole("button", { name: "Stand und Notiz" }).click();
    const dialog = page.getByRole("dialog", { name: "Stand und Notiz" });
    await feld(dialog, "Stand").selectOption(stand);
    await dialog.getByRole("button", { name: "Eintragen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(text);
  };
  // Selbstauskunft ab „will anmieten“ (gleich beim Anlegen gewählt), Nachweise erst nach der Auswahl
  await expect(page.getByRole("heading", { level: 1 })).toContainText("will anmieten");
  // Von hier direkt zur Einheit und zu den Vertragsbedingungen
  await expect(page.locator(`header a[href="${new URL(neuvermietung).pathname}/bedingungen"]`)).toBeVisible();
  await expect(page.getByTestId("einheit-leiste").getByRole("link", { name: einheit, exact: true })).toBeVisible();
  const phase = page.locator('[data-phase="ANMIETUNG"]');
  await expect(page.locator('[data-phase="ENTSCHEIDUNG"]')).toContainText("Erst zulässig, wenn Sie sich für die Person entschieden haben.");
  await phase.getByRole("button", { name: "Link erzeugen", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /^Link erzeugen/ });
  await expect(feld(dialog, "Kaltmiete zeigen")).toHaveValue("700,00");
  await expect(feld(dialog, "Nebenkosten zeigen")).toHaveValue("230,00");
  await expect(feld(dialog, "Betrag im Monat (netto)")).toHaveValue(/^2\.?790,00$/);
  await feld(dialog, "Betrag im Monat (netto)").fill("2500");
  await dialog.getByRole("button", { name: "Link erzeugen", exact: true }).click();
  const link = await page.getByRole("dialog", { name: "Link zum Weitergeben" }).getByLabel("Einladungslink", { exact: true }).inputValue();
  expect(new URL(link).pathname).toMatch(/^\/angaben\/[A-Za-z0-9_-]{43}$/);

  // Ohne Sitzung am Handy ausfüllen
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin", viewport: { width: 390, height: 844 } });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  const gast = await ctx.newPage();
  const antwort = await gast.goto(new URL(link).pathname);
  expect(antwort!.headers()).toMatchObject({ "referrer-policy": "no-referrer", "x-robots-tag": expect.stringContaining("noindex") });
  await feld(gast, "Vorname").fill("Nele");
  await feld(gast, "Name").fill(nachname);
  await feld(gast, "Derzeit ausgeübter Beruf").fill(`Beruf ${lauf}`);
  await feld(gast, "Zahl der Erwachsenen").fill("2");
  await gast.getByRole("group", { name: /mindestens 2\.500,00/ }).getByText("Ja", { exact: true }).click();
  await gast.getByRole("group", { name: /öffentliche Stelle/ }).getByText("Ja", { exact: true }).click();
  await expect(gast.getByRole("group", { name: /mindestens 2\.500,00/ })).toHaveCount(0);
  await gast.getByRole("group", { name: /öffentliche Stelle/ }).getByText("Nein", { exact: true }).click();
  await gast.getByRole("button", { name: "Angaben speichern" }).click();
  await expect(gast.getByText(/Zuletzt gespeichert am/)).toBeVisible();
  expect(await gast.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await gast.reload();
  await expect(feld(gast, "Derzeit ausgeübter Beruf")).toHaveValue(`Beruf ${lauf}`);
  expect(await ctx.cookies()).toEqual([]);

  // Verwaltung: Vorschlag neben dem bisherigen Wert, übernehmen
  await page.goto(interessent);
  await expect(page.getByTestId("eingaben-karte")).toContainText(`Beruf ${lauf}`);
  await expect(page.getByTestId("vorschlaege")).toContainText("Einziehende Erwachsene");
  await page.getByRole("button", { name: "Alle übernehmen" }).click();
  await expect(page.getByTestId("interessent-angaben")).toContainText("2 Erwachsene");
  await expect(page.getByTestId("vorschlaege")).toHaveCount(0);

  // Widerrufen → neutrale Seite, auch für unbekannte Links dieselbe
  await phase.getByRole("button", { name: "Widerrufen", exact: true }).click();
  await page.getByRole("dialog", { name: "Link widerrufen?" }).getByRole("button", { name: "Widerrufen", exact: true }).click();
  await expect(phase.getByText("Link gültig")).toHaveCount(0);
  await gast.reload();
  await expect(gast.getByText(/Dieser Link ist nicht mehr gültig/)).toBeVisible();
  const widerrufen = await gast.locator("main").innerText();
  await gast.goto(`/angaben/${"x".repeat(43)}`);
  expect(await gast.locator("main").innerText()).toBe(widerrufen);

  // Nachweise und Vertragsdaten über einen Link mit PIN: ohne PIN nichts, falsche PIN, richtige PIN, Formular
  await setzeStand("AUSGEWAEHLT", "ausgewählt");
  const phaseC = page.locator('[data-phase="ENTSCHEIDUNG"]');
  await phaseC.getByRole("button", { name: "Link erzeugen", exact: true }).click();
  const dialogC = page.getByRole("dialog", { name: /^Link erzeugen/ });
  await expect(dialogC).toContainText("Empfohlen: Hier werden Nachweise und Bankdaten eingegeben.");
  await expect(feld(dialogC, "Kaltmiete zeigen")).toHaveValue("700,00");
  await dialogC.getByLabel("Eine öffentliche Stelle zahlt die Miete vollständig und direkt").check();
  await expect(dialogC).toContainText("Erzeugen Sie zuerst ein Mietangebot");
  await dialogC.getByLabel("Eine öffentliche Stelle zahlt die Miete vollständig und direkt").uncheck();
  await dialogC.getByLabel(/Mit PIN schützen/).check();
  await dialogC.getByRole("button", { name: "Link erzeugen", exact: true }).click();
  const weitergeben = page.getByRole("dialog", { name: "Link zum Weitergeben" });
  const linkC = new URL(await weitergeben.getByLabel("Einladungslink", { exact: true }).inputValue()).pathname;
  const pin = await weitergeben.getByLabel("PIN", { exact: true }).inputValue();
  expect(pin).toMatch(/^\d{6}$/);
  await weitergeben.getByRole("button", { name: "Schließen" }).click();
  await expect(phaseC.getByText("mit PIN")).toBeVisible();
  await gast.goto(linkC);
  await expect(gast.getByRole("heading", { level: 1, name: "Bitte PIN eingeben" })).toBeVisible();
  await expect(gast).toHaveTitle("Angaben zur Mietanfrage");
  expect(await gast.content()).not.toMatch(new RegExp(`Durchlaufweg|${nachname}|${einheit}|10115`));
  await gast.getByLabel(/^PIN/).fill(pin === "000000" ? "111111" : "000000");
  await gast.getByRole("button", { name: "Weiter" }).click();
  await expect(gast.getByText("Diese PIN stimmt nicht.")).toBeVisible();
  await gast.getByLabel(/^PIN/).fill(pin);
  await gast.getByRole("button", { name: "Weiter" }).click();
  await expect(gast.getByRole("heading", { level: 1, name: "Nachweise und Vertragsdaten" })).toBeVisible();
  expect(await ctx.cookies(new URL(linkC, gast.url()).href)).toMatchObject([{ name: "angaben-freigabe", httpOnly: true, sameSite: "Strict", path: linkC }]);
  // Was schon eingetippt ist, bleibt beim Verlängern der Freigabe stehen
  await feld(gast, "Vorname").fill("Nele");
  await feld(gast, "Name").first().fill(nachname);
  await feld(gast, "Geburtsdatum").fill("1990-05-06");
  await feld(gast, "Bisherige Anschrift").fill(`Altweg ${lauf}`);
  await gast.getByRole("button", { name: "Angaben speichern" }).click();
  await expect(gast.getByText(/Zuletzt gespeichert am/)).toBeVisible();
  await expect(feld(gast, "Bisherige Anschrift")).toHaveValue(`Altweg ${lauf}`);
  const nachweis = gast.locator("form").filter({ has: gast.getByRole("button", { name: "Einkommensnachweis hochladen" }) });
  await nachweis.locator('input[type="file"]').setInputFiles({ name: "lohn.pdf", mimeType: "application/pdf", buffer: testPdf(`Lohn ${lauf}`) });
  await nachweis.getByRole("button", { name: "Einkommensnachweis hochladen" }).click();
  await expect(gast.getByRole("list", { name: "Hochgeladene Nachweise" })).toContainText("Einkommensnachweis");

  // Übersicht „Offene Links“: Stand, dort widerrufen
  await page.goto("/interessenten/links");
  const zeileC = page.getByRole("row").filter({ hasText: nachname });
  await expect(zeileC).toContainText("mit PIN");
  await expect(zeileC).toContainText("Nachweise vorhanden");
  await expect(zeileC).toContainText("läuft in 14 Tagen ab");
  await zeileC.getByRole("button", { name: "Widerrufen", exact: true }).click();
  await page.getByRole("dialog", { name: "Link widerrufen?" }).getByRole("button", { name: "Widerrufen", exact: true }).click();
  await expect(zeileC).toHaveCount(0);
  await gast.reload();
  await expect(gast.getByText(/Dieser Link ist nicht mehr gültig/)).toBeVisible();
  await ctx.close();
  expect(meldungen, "CSP-Verstöße oder Konsolenfehler").toEqual([]);

  // Als Mieter übernehmen (Prüfmaske), dann die Wohnungsgeberbestätigung
  await page.goto(interessent);
  await page.getByRole("button", { name: "Alle übernehmen" }).click();
  await expect(page.getByTestId("vorschlaege")).toHaveCount(0);
  // Vertragsentwurf aus Angebot und Vertragsbedingungen
  await page.getByRole("button", { name: "Vertragsentwurf erzeugen" }).click();
  const entwurfDialog = page.getByRole("dialog", { name: "Vertragsentwurf erzeugen?" });
  // Paket „vertragrest“: Personenzahl hier ändern; sie bleibt am Interessenten und geht bis in den Mietvertrag mit
  await feld(entwurfDialog, "Einziehende Erwachsene").fill("2");
  await feld(entwurfDialog, "Einziehende Kinder").fill("3");
  await entwurfDialog.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(entwurfDialog).toBeHidden();
  await expect(page.getByTestId("interessent-angaben")).toContainText("2 Erwachsene, 3 Kinder");
  const entwurfHref = await page.getByTestId("schreiben-karte").getByRole("link", { name: /^Vertragsentwurf/ }).getAttribute("href");
  const entwurfPdf = (await lesePdf(await (await page.request.get(entwurfHref!)).body())).text.replace(/\s+/g, " ");
  for (const t of ["von 5 Personen bewohnt", "zu gleichen Teilen je Wohneinheit", "übergibt die Wohnung renoviert", "aus einer Anlage des Hauses (Blockheizkraftwerk im Keller)", "eine monatliche Vorauszahlung von 150,00 €", "Monatlich insgesamt 930,00 €"]) expect(entwurfPdf).toContain(t);
  await page.getByRole("link", { name: "Als Mieter übernehmen" }).click();
  const maske = formular(page, "Als Mieter übernehmen");
  const heute = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  await feld(maske, "Beginn").fill(heute);
  await expect(feld(maske, "Kaltmiete (€ im Monat)")).toHaveValue("700,00");
  await expect(feld(maske, "Nebenkosten-Vorauszahlung (€ im Monat)")).toHaveValue("230,00");
  await expect(maske.getByText("Eine Summe: Betriebskosten mit dem Strom der Wohnung")).toBeVisible();
  await expect(maske.getByLabel(/Wohnungsgeberbestätigung ausstellen/)).toBeChecked();
  await expect(maske.getByTestId("nachweise-uebernehmen")).toContainText(`löschen ab ${heute.slice(8)}.${heute.slice(5, 7)}.${Number(heute.slice(0, 4)) + 1}`);
  await maske.getByRole("button", { name: "Mietverhältnis anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/mietverhaeltnisse\/[^/?]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Nele ${nachname}`);
  const uebernommen = page.url();
  await mvReiter(page, "Dokumente & Post");
  const geschuetzt = page.getByRole("row").filter({ hasText: "geschützt" });
  await expect(geschuetzt).toHaveCount(2);
  await expect(geschuetzt.filter({ hasText: "Einkommensnachweis" })).toContainText("zu löschen ab");
  const auskunft = await geschuetzt.locator('a[href^="/dokumente/"]').filter({ hasText: "Selbstauskunft vom" }).getAttribute("href");
  const niederschrift = await lesePdf(await (await page.request.get(`/api${auskunft}/datei`)).body());
  for (const t of [`Beruf ${lauf}`, `Altweg ${lauf}`, "06.05.1990", "Vorgelegte Nachweise"]) expect(niederschrift.text).toContain(t);
  await mvReiter(page, "Vertrag");
  const karte = page.getByTestId("wohnungsgeber-karte");
  await expect(karte).toContainText("offen, Frist");
  await karte.getByRole("button", { name: "PDF erzeugen" }).click();
  const erzeugen = page.getByRole("dialog", { name: "Wohnungsgeberbestätigung erzeugen" });
  await feld(erzeugen, "Weitere einziehende Personen").fill(`Kind ${lauf}`);
  await erzeugen.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(karte).toContainText("ausgestellt am");
  await mvReiter(page, "Dokumente & Post");
  const dokument = await page.locator('a[href^="/dokumente/"]').filter({ hasText: "Wohnungsgeberbestätigung" }).first().getAttribute("href");
  const pdf = await lesePdf(await (await page.request.get(`/api${dokument}/datei`)).body());
  for (const t of [`Nele ${nachname}`, `Kind ${lauf}`, "Durchlaufweg 7", "10115 Berlin"]) expect(pdf.text).toContain(t);

  // Woher das Mietverhältnis kommt, steht an den Vertragsdaten; die Neuvermietung ist damit abgeschlossen und nur noch lesbar
  await page.goto(uebernommen);
  const vorgang = new URL(neuvermietung).pathname;
  await expect(page.locator(`main a[href="${new URL(interessent).pathname}"]`)).toHaveText("Interessent");
  await expect(page.locator(`main a[href="${vorgang}/bedingungen"]`)).toHaveText("Vertragsbedingungen");
  await page.getByRole("main").getByRole("link", { name: "Neuvermietung abgeschlossen", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("vermietet");
  await expect(page.getByRole("link", { name: "Interessent anlegen" })).toHaveCount(0);
  await page.goto(uebernommen);

  // Die Schritte gehen am Mietverhältnis weiter, auch bei späteren Aufrufen: Entwurf mit den Vertragsdaten
  await expect(wegSchritt(page, "mietvertrag")).toHaveAttribute("aria-current", "step");
  await wegSchritt(page, "mietvertrag").getByRole("button", { name: "Mietvertrag erstellen" }).click();
  await expect(page).toHaveURL(/\/mietvertraege\/[^/?]+/);
  await expect(page.getByLabel("Geburtsdatum").first()).toHaveValue("1990-05-06");
  await expect(page.getByLabel("Bisherige Anschrift").first()).toHaveValue(`Altweg ${lauf}`);
  await expect(page.getByTestId("abweichungen")).toContainText("stimmt mit ihnen überein");
  await expect(page.getByLabel("Vorauszahlung monatlich")).toHaveValue("150,00");
  await expect(page.getByLabel("Personen bei Einzug")).toHaveValue("5");
  await page.getByRole("radio", { name: "unrenoviert", exact: true }).check();
  await expect(page.getByTestId("abweichungen")).toContainText("Anders als dort: Zustand bei Übergabe");

  // Fehlende Angaben mit Namen und Sprung zum Feld; Weg zurück zur Neuvermietung
  await expect(page.locator(`header a[href="${vorgang}"]`)).toBeVisible();
  await page.getByLabel("Personen bei Einzug").fill("viele");
  await page.getByRole("button", { name: "Schlüssel hinzufügen" }).click();
  await page.locator('[data-feld="mietsache.schluessel.0.art"] input').fill("Haustür");
  await page.locator('[data-feld="mietsache.schluessel.0.anzahl"] input').fill("");
  await page.getByRole("button", { name: "Vertrag erzeugen", exact: true }).click();
  const fehlende = page.getByTestId("fehlende-angaben");
  await expect(fehlende).toBeInViewport();
  await expect(fehlende).toContainText("Personen bei Einzug – Bitte eine ganze Zahl");
  await fehlende.getByRole("button", { name: "Anzahl der Schlüssel „Haustür“" }).click();
  await expect(page.locator('[data-feld="mietsache.schluessel.0.anzahl"] input')).toBeFocused();
  await expect(page.locator('[data-feld="mietsache.schluessel.0.anzahl"] input')).toBeInViewport();
  await page.getByRole("button", { name: "Zwischenspeichern" }).click();
  await expect(page.getByText(/^Gespeichert um /)).toBeVisible();
  await page.goto(uebernommen);
  await expect(wegSchritt(page, "mietvertrag").getByRole("link", { name: "Entwurf fertigstellen" })).toBeVisible();
  // Ein Punkt führt zum Feld im Entwurf
  await wegSchritt(page, "mietvertrag").getByRole("link", { name: "Zahl der Schlüssel" }).click();
  await expect(page.locator('[data-feld="mietsache.schluessel.0.art"] input')).toBeInViewport();
});

// Paket „unterschrift“: Bild am Eigentümer mit Vorschau hinterlegen, Haken vorbelegen, Schreiben mit und ohne Bild; bei der
// Wohnungsgeberbestätigung (Schriftform) und beim Vertragsentwurf fehlt der Haken, beim Mietangebot gibt es ihn.
test("Schlüssel an der Einheit pflegen; Vertragsbedingungen und Übergabeprotokoll schlagen sie vor", async ({ page }) => {
  await alsAdmin(page);
  const einheit = `Schlüssel ${lauf}`;
  const objektId = await page.goto(wohnungPfad).then(() => page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().getAttribute("href"));
  await page.goto(`${objektId}?reiter=einheiten`);
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: einheit, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
  const pfad = new URL(page.url()).pathname;

  // am Handy: Zeilen hinzufügen, Fehler an der Zeile, entfernen, speichern
  await page.setViewportSize({ width: 390, height: 844 });
  // Paket „wegweiser“: leere Felder führen gleich zu ihrer Stelle im Formular
  const formularEinheit = formular(page, "Wohnung bearbeiten");
  await page.getByRole("link", { name: "Zimmer eintragen" }).click();
  await expect(formularEinheit.getByLabel("Zimmer", { exact: true })).toBeFocused();
  await expect(formularEinheit.getByLabel("Zimmer", { exact: true })).toBeInViewport();
  await page.goto(pfad);
  await page.getByRole("link", { name: "Schlüssel eintragen" }).click();
  await expect(formularEinheit.getByRole("heading", { name: "Schlüssel" })).toBeInViewport();
  const hinzufuegen = formularEinheit.getByRole("button", { name: "Schlüssel hinzufügen" });
  for (const [i, art, anzahl] of [[1, "Haustürschlüssel", "2"], [2, "Kellerschlüssel", "0"], [3, "Tor", "1"]] as const) {
    await hinzufuegen.click();
    await formularEinheit.getByLabel(`Schlüssel ${i}`, { exact: true }).fill(art);
    await formularEinheit.getByLabel("Anzahl", { exact: true }).nth(i - 1).fill(anzahl);
  }
  await formularEinheit.getByRole("button", { name: "Schlüssel 3 entfernen" }).click();
  await formularEinheit.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(formularEinheit.getByText("Bitte eine Anzahl von 1 bis 99 angeben.")).toBeVisible();
  await formularEinheit.getByLabel("Anzahl", { exact: true }).nth(1).fill("1");
  await formularEinheit.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${pfad}(\\?|$)`));
  await expect(page.getByText("Haustürschlüssel: 2, Kellerschlüssel: 1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Schlüssel ändern" })).toHaveAttribute("href", `${pfad}/bearbeiten#schluessel`);
  await page.setViewportSize({ width: 1280, height: 800 });

  // Vertragsbedingungen: Vorschlag; nach dem Leeren bietet der Knopf ihn wieder an
  await page.goto(`${pfad}?reiter=vermietung`);
  await page.getByRole("button", { name: "Neuvermietung beginnen" }).click();
  await dialogAbschicken(page, "Neuvermietung beginnen", { "Kaltmiete im Monat": "700" }, "Beginnen");
  await expect(page).toHaveURL(/\/neuvermietungen\/[^/?]+$/);
  await page.getByTestId("bedingungen-karte").getByRole("link", { name: "Festlegen" }).click();
  const mietsache = page.locator("#mietsache");
  await expect(mietsache.getByLabel("Schlüssel", { exact: true }).first()).toHaveValue("Haustürschlüssel");
  await expect(mietsache.getByLabel("Anzahl", { exact: true }).first()).toHaveValue("2");
  await expect(page.getByTestId("schluessel-der-wohnung")).toHaveCount(0);
  await mietsache.getByRole("button", { name: "Schlüssel 2 entfernen" }).click();
  await mietsache.getByRole("button", { name: "Schlüssel 1 entfernen" }).click();
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText(/^Gespeichert um /)).toBeVisible();
  await page.getByRole("button", { name: "Schlüssel der Wohnung übernehmen" }).click();
  await expect(mietsache.getByLabel("Anzahl", { exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Alles gespeichert")).toBeVisible();

  // Übergabeprotokoll: Arten und Anzahl vorbelegt, „Haustür“ steht nicht doppelt da
  await page.goto(`${pfad}?reiter=vermietung`);
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  const mv = formular(page, "Mietverhältnis anlegen");
  await feld(mv, "Beginn").fill("2026-01-01");
  await feld(mv, "Kaltmiete (€ im Monat)").fill("700");
  await feld(mv, "Name").fill(`Schlüsselmieter ${lauf}`);
  await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(mv).toBeHidden();
  await page.getByRole("link", { name: `Schlüsselmieter ${lauf}` }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: `Schlüsselmieter ${lauf}` })).toBeVisible();
  const mvPfad = new URL(page.url()).pathname;
  await page.goto(`${mvPfad}?reiter=vertrag`);
  await page.getByRole("button", { name: "Protokoll aufnehmen" }).first().click();
  await page.getByRole("dialog", { name: "Übergabeprotokoll Einzug" }).getByRole("button", { name: "Aufnahme beginnen" }).click();
  await expect(page).toHaveURL(/\/uebergaben\/[^/?]+/);
  await page.goto(`${new URL(page.url()).pathname}?schritt=schluessel`);
  await expect(page.getByLabel("Anzahl Haustürschlüssel")).toHaveText("2");
  await expect(page.getByLabel("Anzahl Kellerschlüssel")).toHaveText("1");
  await expect(page.getByLabel("Anzahl Wohnungstür")).toHaveText("0");
  await expect(page.getByLabel("Anzahl Haustür", { exact: true })).toHaveCount(0);

  // Paket „vertragrest“: im angelegten Vertragsentwurf angeboten, sobald die Felder von der Wohnung abweichen; gespeichert erst mit dem Formular
  await page.goto(`${mvPfad}?reiter=vertrag`);
  await page.getByRole("button", { name: "Mietvertrag erstellen" }).first().click();
  await page.getByRole("dialog", { name: "Mietvertrag erstellen" }).getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(page).toHaveURL(/\/mietvertraege\/[^/]+$/);
  await page.waitForLoadState("networkidle");
  const angebot = page.getByTestId("schluessel-der-wohnung");
  await expect(angebot).toHaveCount(0);
  await mietsache.getByLabel("Anzahl", { exact: true }).first().fill("5");
  await expect(angebot).toContainText("Haustürschlüssel: 2, Kellerschlüssel: 1");
  await angebot.getByRole("button", { name: "Schlüssel der Wohnung übernehmen" }).click();
  await expect(mietsache.getByLabel("Anzahl", { exact: true }).first()).toHaveValue("2");
  await expect(angebot).toHaveCount(0);
});

test("Amt zahlt die Miete: Vermieter lädt den Bescheid selbst hoch, Schritt 2 erledigt, entfernen; die Person lädt ihn über einen schon erzeugten Link hoch, auch im Browser des Vermieters", async ({ page, browser, baseURL }) => {
  await alsAdmin(page);
  const nachname = `Amtmann${lauf}`;
  const objekt = await page.goto(wohnungPfad).then(() => page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().getAttribute("href"));
  await page.goto(`${objekt}?reiter=einheiten`);
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: `Amt ${lauf}` }, "Anlegen")).toBeHidden();
  const einheit = (await page.getByRole("link", { name: `Amt ${lauf}`, exact: true }).getAttribute("href"))!.split(/[/?]/)[2];
  await page.goto(`/interessenten/neu?wohnung=${einheit}`);
  await dialogAbschicken(page, "Interessent anlegen", { Vorname: "Ada", Name: nachname, Telefon: "030 222" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Ada ${nachname}`);
  const interessent = page.url();
  const id = new URL(interessent).pathname.split("/")[2];

  // Schon bei der Anfrage da: Der Dialog fragt, ob der Stand mitwechseln soll; Abbrechen ändert nichts
  await page.getByRole("button", { name: "Bescheid hochladen" }).click();
  const zuFrueh = page.getByRole("dialog", { name: "Bescheid hochladen" });
  await expect(zuFrueh).toContainText("Der Stand wechselt von „Anfrage“ auf „will anmieten“.");
  await zuFrueh.getByRole("button", { name: "Abbrechen" }).click();
  await expect(zuFrueh).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Anfrage");
  // Mietangebot und Standwechsel in einem Zug
  await page.goto(`/neuvermietungen/${await page.locator('a[href^="/neuvermietungen/"]').first().getAttribute("href").then((h) => h!.split(/[/?]/)[2])}`);
  await page.getByTestId("angebot-karte").getByRole("button", { name: "Ändern" }).click();
  await expect(await dialogAbschicken(page, "Angebot ändern", { "Kaltmiete im Monat": "500", "Kalte Nebenkosten im Monat": "100", "Heizkosten im Monat": "60" }, "Speichern")).toBeHidden();
  await page.goto(interessent);
  await page.getByRole("button", { name: "Mietangebot erzeugen" }).click();
  await expect(await dialogAbschicken(page, "Mietangebot erzeugen", {}, "Stand ändern und PDF erzeugen")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("will anmieten");
  await expect(page.locator('[data-schreiben="MIETANGEBOT"]')).toBeVisible();
  await expect(page.getByTestId("interessent-verlauf")).toContainText("Anfrage → will anmieten");
  await page.getByRole("button", { name: "Stand und Notiz" }).click();
  const standDialog = page.getByRole("dialog", { name: "Stand und Notiz" });
  await feld(standDialog, "Stand").selectOption("AUSGEWAEHLT");
  await standDialog.getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ausgewählt");

  // Link erzeugt, bevor „öffentliche Stelle“ eingetragen ist
  const phase = page.locator('[data-phase="ENTSCHEIDUNG"]');
  await phase.getByRole("button", { name: "Link erzeugen", exact: true }).click();
  const linkDialog = page.getByRole("dialog", { name: /^Link erzeugen/ });
  await expect(linkDialog.getByLabel("Eine öffentliche Stelle zahlt die Miete vollständig und direkt")).not.toBeChecked();
  await linkDialog.getByRole("button", { name: "Link erzeugen", exact: true }).click();
  const weitergeben = page.getByRole("dialog", { name: "Link zum Weitergeben" });
  const link = new URL(await weitergeben.getByLabel("Einladungslink", { exact: true }).inputValue()).pathname;
  await weitergeben.getByRole("button", { name: "Schließen" }).click();
  await expect(phase.getByText("Link gültig")).toBeVisible();

  // Vermieter lädt den Bescheid selbst hoch, ohne vorher etwas einzuschalten; danach stehen die Schritte da
  const schritt = wegSchritt(page, "bescheid");
  await expect(schritt).toHaveAttribute("data-zustand", "entfaellt");
  await page.getByTestId("bescheid-zeile").getByRole("button", { name: "Bescheid hochladen" }).click();
  const dialog = page.getByRole("dialog", { name: "Bescheid hochladen" });
  await expect(dialog).toContainText("Zugleich wird eingetragen, dass eine öffentliche Stelle die Miete zahlen soll.");
  await dialog.locator('input[type="file"][name="datei"]').setInputFiles({ name: "bescheid.pdf", mimeType: "application/pdf", buffer: testPdf(`Bescheid ${lauf}`) });
  await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(schritt).toHaveAttribute("data-zustand", "erledigt");
  const nachweise = page.getByTestId("nachweise-karte");
  await expect(nachweise).toContainText("Nachweis der Kostenübernahme");
  await expect(nachweise).toContainText("von der Verwaltung hochgeladen");
  await nachweise.getByRole("button", { name: "Nachweis der Kostenübernahme entfernen" }).click();
  await page.getByRole("dialog", { name: "Nachweis entfernen?" }).getByRole("button", { name: "Entfernen", exact: true }).click();
  await expect(nachweise).toHaveCount(0);
  await expect(schritt).not.toHaveAttribute("data-zustand", "erledigt");
  // Der Schritt öffnet den Dialog gleich mit
  await schritt.getByRole("link", { name: "Bescheid hochladen" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText("Zugleich wird eingetragen");
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await page.goto(`/interessenten/${id}/bearbeiten`);
  await expect(page.getByLabel(/^Eine öffentliche Stelle soll die Miete zahlen/)).toBeChecked();

  // Die Person lädt ihn über den schon erzeugten Link hoch, ohne Sitzung am Handy; danach der Vermieter im eigenen Browser
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin", viewport: { width: 390, height: 844 } });
  const meldungen: string[] = [];
  await beobachte(ctx, meldungen);
  const gast = await ctx.newPage();
  for (const [seite, anzahl] of [[gast, 1], [page, 2]] as const) {
    await seite.goto(link);
    await expect(seite.getByRole("button", { name: "Einkommensnachweis hochladen" })).toBeVisible();
    const form = seite.locator("form").filter({ has: seite.getByRole("button", { name: "Nachweis der Kostenübernahme hochladen" }) });
    await form.locator('input[type="file"]').setInputFiles({ name: "zusage.pdf", mimeType: "application/pdf", buffer: testPdf(`Zusage ${anzahl} ${lauf}`) });
    await form.getByRole("button", { name: "Nachweis der Kostenübernahme hochladen" }).click();
    await expect(seite.getByRole("list", { name: "Hochgeladene Nachweise" }).getByRole("listitem")).toHaveCount(anzahl);
  }
  await ctx.close();
  expect(meldungen, "CSP-Verstöße oder Konsolenfehler").toEqual([]);
  await page.goto(interessent);
  await expect(nachweise.getByText("über den Link")).toHaveCount(2);
  await expect(schritt).toHaveAttribute("data-zustand", "erledigt");
});

// Paket „gefuehrt“: vom Beginnen bis zum erzeugten Vertrag nur über die Hauptaktion des Schritts, der dran ist – ohne Menü und ohne „Stand und Notiz“.
test("Neuvermietung geführt: Schritt für Schritt über die Schrittleiste bis zum erzeugten Mietvertrag; am Handy kompakt", async ({ page }) => {
  await alsAdmin(page);
  const einheit = `Geführt ${lauf}`;
  const nachname = `Schritt${lauf}`;
  const objekt = await page.goto(wohnungPfad).then(() => page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().getAttribute("href"));
  await page.goto(`${objekt}?reiter=einheiten`);
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: einheit, exact: true }).click();
  await page.getByTestId("einheit-leiste").getByRole("link", { name: "Neuvermietung beginnen" }).click();
  await dialogAbschicken(page, "Neuvermietung beginnen", { "Kaltmiete im Monat": "700", "Kalte Nebenkosten im Monat": "120", "Heizkosten im Monat": "80", Kaution: "2100" }, "Beginnen");
  await expect(page).toHaveURL(/\/neuvermietungen\/[^/?]+$/);

  const leiste = page.getByTestId("weg-leiste");
  const dran = leiste.locator('[aria-current="step"]');
  await expect(leiste).toContainText("Schritt 2 von 7");
  await expect(wegSchritt(page, "angebot")).toHaveAttribute("data-zustand", "erledigt");
  await expect(wegSchritt(page, "uebernahme")).toContainText("Dafür braucht es zuerst einen Interessenten.");
  // Handy: nur der aktuelle Schritt, der Rest klappt auf; nichts läuft über den Rand, Knöpfe sind hoch genug
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(wegSchritt(page, "uebergabe")).toBeHidden();
  await expect(dran).toBeVisible();
  expect((await dran.getByRole("link").boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await leiste.getByRole("button", { name: /^Alle Schritte \(1 von 7 erledigt\)/ }).click();
  await expect(wegSchritt(page, "uebergabe")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Rechner: Erledigtes in einer Zeile, Gesperrtes mit Grund, zusammen höchstens gut halb so hoch wie früher (390 px)
  expect((await leiste.boundingBox())!.height).toBeLessThan(260);
  await expect(wegSchritt(page, "angebot").getByRole("link", { name: "Angebot: Ändern" })).toBeVisible();
  await expect(wegSchritt(page, "uebergabe")).toContainText("Geht erst nach der Übernahme als Mieter.");

  await dran.getByRole("link", { name: "Interessent anlegen" }).click();
  await dialogAbschicken(page, "Interessent anlegen", { Vorname: "Nora", Name: nachname, Telefon: "030 333" }, "Anlegen");
  await expect(page).toHaveURL(/\/interessenten\/[^/?]+$/);
  const interessent = new URL(page.url()).pathname;
  await dran.getByRole("link", { name: "Bedingungen festlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vertragsbedingungen" })).toBeVisible();
  await page.getByRole("radio", { name: "unrenoviert", exact: true }).check();
  for (let i = 0; i < 3; i++) await page.locator(`[data-feld="mietsache.schluessel.${i}.anzahl"] input`).fill("2");
  await page.locator('[id$="-zahlung.iban"]').fill("DE89 3704 0044 0532 0130 00");
  await page.getByRole("button", { name: "Speichern und weiter" }).click();
  await expect(page).toHaveURL(new RegExp(`${interessent}$`));
  await expect(wegSchritt(page, "bedingungen")).toHaveAttribute("data-zustand", "erledigt");

  // Auswählen und übernehmen: Rückfrage mit der Bedeutung des Stands, dann die Prüfmaske
  await dran.getByRole("button", { name: "Auswählen und übernehmen" }).click();
  const rueckfrage = page.getByRole("dialog", { name: `Nora ${nachname} auswählen?` });
  await expect(rueckfrage).toContainText("Der Stand wechselt von „Anfrage“ auf „ausgewählt“.");
  await rueckfrage.getByRole("button", { name: "Stand ändern und weiter" }).click();
  const maske = formular(page, "Als Mieter übernehmen");
  await feld(maske, "Beginn").fill(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
  await maske.getByRole("button", { name: "Mietverhältnis anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/mietverhaeltnisse\/[^/?]+$/);
  const mietverhaeltnis = page.url();

  await expect(leiste).toContainText("Schritt 1 von 2");
  await dran.getByRole("button", { name: "Mietvertrag erstellen" }).click();
  await expect(page).toHaveURL(/\/mietvertraege\/[^/?]+$/);
  const vertrag = new URL(page.url()).pathname;
  await warteAufHydrierung(page);
  // Nichts fehlt mehr: gleich die Rückfrage
  await page.getByRole("button", { name: "Vertrag erzeugen", exact: true }).click();
  await page.getByRole("dialog", { name: "Vertrag erzeugen?" }).getByRole("button", { name: "Vertrag erzeugen" }).click();
  await vomPdfZumVertrag(page, vertrag);

  // Danach geht es am Mietverhältnis mit Senden, Exemplar und Übergabe weiter
  await page.goto(mietverhaeltnis);
  await expect(dran.getByRole("link", { name: "Vertrag senden" })).toHaveAttribute("href", vertrag);
  await wegSchritt(page, "uebergabe").getByRole("link", { name: "Übergabe vorbereiten" }).click();
  await expect(page.getByRole("button", { name: "Protokoll aufnehmen" }).first()).toBeInViewport();
});

test("Unterschriftsbild: am Eigentümer hinterlegen, per Haken ins Schreiben setzen; bei Schriftform fehlt der Haken", async ({ page }) => {
  const [eigentuemer, objekt, einheit, mv, neuvermietung, interessent] = Array.from({ length: 6 }, () => randomUUID());
  const name = `Siegrid Signatur ${lauf}`;
  const vorTagen = (tage: number) => new Date(Date.now() - tage * 86_400_000).toISOString().slice(0, 10);
  await alsAdmin(page);
  await inDatenbank([
    ['INSERT INTO "Eigentuemer" (id, name, anschrift, "geaendertAm") VALUES ($1, $2, $3, now())', [eigentuemer, name, "Federweg 1, 12345 Musterstadt"]],
    ['INSERT INTO "Wohnobjekt" (id, name, strasse, plz, ort, "geaendertAm") VALUES ($1, $2, $3, $4, $5, now())', [objekt, `Federhaus ${lauf}`, "Federweg 2", "12345", "Musterstadt"]],
    ['INSERT INTO "Eigentumsanteil" (id, "eigentuemerId", "wohnobjektId", "anteilProzent") VALUES ($1, $2, $3, 100)', [randomUUID(), eigentuemer, objekt]],
    ['INSERT INTO "Wohnung" (id, "wohnobjektId", bezeichnung, "geaendertAm") VALUES ($1, $2, $3, now())', [einheit, objekt, `Feder ${lauf}`]],
    ['INSERT INTO "Mietverhaeltnis" (id, "wohnungId", beginn, ende, "kaltmieteCent", "geaendertAm") VALUES ($1, $2, $3, $4, 50000, now())', [mv, einheit, vorTagen(700), vorTagen(10)]],
    ['INSERT INTO "Mietstufe" (id, "mietverhaeltnisId", "gueltigAb", "kaltmieteCent", "geaendertAm") VALUES ($1, $2, $3, 50000, now())', [randomUUID(), mv, vorTagen(700)]],
    ['INSERT INTO "Mieter" (id, "mietverhaeltnisId", name, "geaendertAm") VALUES ($1, $2, $3, now())', [randomUUID(), mv, `Tom Tinte${lauf}`]],
    ['INSERT INTO "Neuvermietung" (id, "wohnungId", "begonnenAm", "kaltmieteCent", "geaendertAm") VALUES ($1, $2, $3, 60000, now())', [neuvermietung, einheit, vorTagen(5)]],
    ['INSERT INTO "Interessent" (id, "wohnungId", "neuvermietungId", stand, "standSeit", "geaendertAm") VALUES ($1, $2, $3, $4, $5, now())', [interessent, einheit, neuvermietung, "WILL_ANMIETEN", vorTagen(1)]],
    ['INSERT INTO "InteressentPerson" (id, "interessentId", reihenfolge, vorname, name) VALUES ($1, $2, 0, $3, $4)', [randomUUID(), interessent, "Ina", `Interesse${lauf}`]],
  ]);
  const auszug = page.getByRole("dialog", { name: "Bestätigung des Auszugs erzeugen" });
  const haken = auszug.getByRole("checkbox", { name: `Unterschriftsbild von ${name} einsetzen` });
  const oeffneAuszug = async () => {
    await page.goto(`/mietverhaeltnisse/${mv}?reiter=vertrag`);
    await page.getByRole("button", { name: "Auszug bestätigen" }).click();
    await expect(auszug).toBeVisible();
  };
  const oeffneDokument = async () => {
    await expect(auszug).toBeHidden();
    await page.goto(`/mietverhaeltnisse/${mv}?reiter=dokumente`);
    const titel = page.locator('a[href^="/dokumente/"]').filter({ hasText: "Bestätigung des Auszugs" }).first();
    await page.goto((await titel.getAttribute("href"))!);
  };

  // Ohne hinterlegtes Bild gibt es keinen Haken
  await oeffneAuszug();
  await expect(haken).toHaveCount(0);

  // Hinterlegen: erst die Vorschau, dann speichern
  await page.goto(`/eigentuemer/${eigentuemer}`);
  const karte = page.getByTestId("unterschriftsbild");
  await karte.getByRole("button", { name: "Hinterlegen", exact: true }).click();
  const dialog = formular(page, "Unterschriftsbild hinterlegen");
  // Zuerst ein großes Kamerafoto (über 10 MB, hochkant mit EXIF): Der Upload geht durch, die Vorschau steht aufrecht (Paket „luecken“).
  const vorschauBild = dialog.getByRole("img", { name: "Vorschau der Unterschrift" });
  const gross = Buffer.from(await kamerabild(ZETTEL));
  expect(gross.length).toBeGreaterThan(10 * 1024 * 1024);
  await feld(dialog, "Bild der Unterschrift").setInputFiles({ name: "IMG_0001.JPG", mimeType: "image/jpeg", buffer: gross });
  await expect(vorschauBild).toBeVisible();
  expect(await vorschauBild.evaluate((b: HTMLImageElement) => b.naturalWidth / b.naturalHeight)).toBeGreaterThan(3);
  await feld(dialog, "Bild der Unterschrift").setInputFiles(await unterschriftFoto("unterschrift.jpg"));
  await expect.poll(async () => ((await vorschauBild.count()) ? vorschauBild.evaluate((b: HTMLImageElement) => b.naturalWidth) : 999)).toBeLessThan(600);
  const vorschau = dialog.getByRole("img", { name: "Vorschau der Unterschrift" });
  const breite = () => vorschau.evaluate((b: HTMLImageElement) => b.naturalWidth);
  await expect(vorschau).toBeVisible();
  const beschnitten = await breite();
  await dialog.getByRole("checkbox", { name: /^Hintergrund entfernen/ }).uncheck();
  await expect.poll(async () => ((await vorschau.count()) ? breite() : 0)).toBeGreaterThan(beschnitten + 100);
  await dialog.getByRole("checkbox", { name: /^Hintergrund entfernen/ }).check();
  await expect.poll(async () => ((await vorschau.count()) ? breite() : 0)).toBe(beschnitten);
  await dialog.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(karte.getByRole("img", { name: "Hinterlegte Unterschrift" })).toBeVisible();
  await expect(karte).toContainText("keinem Schreiben");

  // Standard aus: Der Haken ist da, aber nicht gesetzt; mit Haken steht das Bild im PDF und der Vermerk am Dokument
  await oeffneAuszug();
  await expect(haken).not.toBeChecked();
  await haken.check();
  await auszug.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await oeffneDokument();
  await expect(page.getByText("mit Unterschriftsbild erzeugt, nicht eigenhändig unterschrieben")).toBeVisible();
  await expect(page.getByText("Gesendet wird nichts.")).toBeVisible(); // nie an eine KI
  expect(await bilderImPdf(page)).toBeGreaterThan(0);

  // Vorgabe: vorbelegt, aber änderbar
  await page.goto(`/eigentuemer/${eigentuemer}`);
  await karte.getByRole("button", { name: "Vorgaben ändern" }).click();
  const vorgaben = page.getByRole("dialog", { name: "Haken vorbelegen" });
  await expect(vorgaben.getByRole("checkbox", { name: /Mietvertrag|Aufhebungsvertrag|Wohnungsgeberbestätigung/ })).toHaveCount(0);
  await vorgaben.getByRole("checkbox", { name: "Bestätigung des Auszugs" }).check();
  await vorgaben.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(vorgaben).toBeHidden();
  await expect(karte.getByRole("list", { name: "Vorbelegte Schreiben" })).toHaveText("Bestätigung des Auszugs");
  await oeffneAuszug();
  await expect(haken).toBeChecked();
  await haken.uncheck();
  await auszug.getByRole("button", { name: "Abbrechen", exact: true }).click();

  // Schriftform (§ 19 BMG): kein Haken
  await page.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  const wgb = formular(page, "Wohnungsgeberbestätigung erzeugen");
  await expect(wgb.getByRole("checkbox", { name: /festhalten/ })).toBeVisible();
  await expect(wgb.getByRole("checkbox", { name: /Unterschriftsbild/ })).toHaveCount(0);

  // Mietangebot: mit Haken; Vertragsentwurf: ohne
  await page.goto(`/interessenten/${interessent}`);
  const schreiben = page.getByTestId("schreiben-karte");
  await schreiben.getByRole("button", { name: "Vertragsentwurf erzeugen" }).click();
  const entwurf = page.getByRole("dialog", { name: "Vertragsentwurf erzeugen?" });
  await expect(entwurf.getByRole("button", { name: "PDF erzeugen", exact: true })).toBeVisible();
  await expect(entwurf.getByRole("checkbox")).toHaveCount(0);
  await entwurf.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await schreiben.getByRole("button", { name: "Mietangebot erzeugen" }).click();
  const angebot = page.getByRole("dialog", { name: "Mietangebot erzeugen" });
  await angebot.getByRole("checkbox", { name: `Unterschriftsbild von ${name} einsetzen` }).check();
  await angebot.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(angebot).toBeHidden();
  await expect(schreiben).toContainText("mit Unterschriftsbild");
  expect(await bilderImPdf(page, (await schreiben.getByRole("link", { name: /^Mietangebot/ }).getAttribute("href"))!)).toBeGreaterThan(0);
});
