// Browser-Durchlauf, Gruppe „anlegen“: Eine neue Installation füllt sich über die Oberfläche. Beginnt als einzige Gruppe mit einer
// leeren Datenbank (e2e/lauf.mjs) und prüft das Anlegen, das die anderen Gruppen als Grunddaten vorfinden (e2e/grunddaten.ts):
// Objekt, Wohnung und Mietverhältnis, Dokument für den Mieter, Übergabeprotokoll, zwei Eigentümer, Mietkonto, Zugang des
// Mieters und seine Ansicht, Navigation; selbst genutztes Haus mit § 35a und Jahresmappe; Kaufkandidat bis in den Bestand.

import { beobachte, expect, test, vorDerHydrierung, waehleDokument } from "./fixtures";
import { dokumentInhalt, dokumentTitel, hausName, lauf, mieterEmail, mieterName, mieterPasswort, objektName, wohnungName } from "./grundlage";
import { abrechnungsjahr2025, alsAdmin, dialogAbschicken, einheitReiter, reiterLeiste, reiterLink, feld, formular } from "./hilfen";

test.describe("Kette: Vom Objekt bis zum Mieter", () => {
  test.describe.configure({ mode: "serial" });
  let mietverhaeltnisPfad = "";
  let wohnungPfad = "";
  let einladungslink = "";

  test("Admin legt Objekt, Wohnung und Mietverhältnis an", async ({ page }) => {
    await alsAdmin(page);

    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
    // Paket „schnell“: WEG ohne Vorgabe – bewusst wählen
    await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("ja");
    await dialogAbschicken(
      page,
      "Wohnobjekt anlegen",
      { Name: objektName, "Straße und Hausnummer": "Durchlaufweg 7", PLZ: "10115", Ort: "Berlin" },
      "Anlegen",
    );
    await expect(page.getByRole("heading", { level: 1, name: objektName, exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Einheit anlegen" }).click();
    const wohnungDialog = await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: wohnungName, Lage: "1. OG rechts", "Wohnfläche (m²)": "62,5" }, "Anlegen");
    await expect(wohnungDialog).toBeHidden();
    await page.getByRole("link", { name: wohnungName, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: wohnungName, exact: true })).toBeVisible();
    wohnungPfad = new URL(page.url()).pathname;

    await einheitReiter(page, "Vermietung");
    // Der Reiter steht in der Adresse (Links und „Zurück“ landen dort).
    await expect(page).toHaveURL(/[?&]reiter=vermietung/);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
    const mvDialog = formular(page, "Mietverhältnis anlegen");
    await expect(mvDialog).toBeVisible();
    await feld(mvDialog, "Beginn").fill("2025-03-01");
    await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("820");
    await feld(mvDialog, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("160");
    await feld(mvDialog, "Name").fill(mieterName);
    await feld(mvDialog, "E-Mail").fill(mieterEmail);
    await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mvDialog).toBeHidden();

    await page.getByRole("link", { name: mieterName }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: mieterName })).toBeVisible();
    mietverhaeltnisPfad = new URL(page.url()).pathname;
  });

  test("Mietzahlung am Mietverhältnis erfassen (vorbelegt, aufgeteilt); Hinweis bei Warmmiete; Grundsteuer mit vorhandenem Posten verknüpfen statt verdoppeln", async ({ page }) => {
    await alsAdmin(page);

    // Paket „mietkonto“: „Mietzahlung erfassen“ ist mit dem ältesten offenen Monat (März 2025, warm) vorbelegt.
    await page.goto(mietverhaeltnisPfad);
    await page.getByRole("button", { name: "Mietzahlung erfassen" }).click();
    const zahlung = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
    await expect(feld(zahlung, "Betrag")).toHaveValue("980,00");
    await expect(feld(zahlung, "Datum der Zahlung")).not.toHaveValue("");
    await feld(zahlung, "Datum der Zahlung").fill("2025-04-01");
    await zahlung.getByRole("button", { name: "Weiter", exact: true }).click();
    await expect(zahlung.locator("[data-aufteilung]")).toContainText(/820,00\s€ Miete/);
    await expect(zahlung.locator("[data-aufteilung]")).toContainText(/160,00\s€ Nebenkosten-Vorauszahlung/);
    await zahlung.getByRole("button", { name: "Erfassen", exact: true }).click();
    await expect(zahlung).toBeHidden();
    await page.goto(`${wohnungPfad}?reiter=geld`);
    await expect(page.getByRole("row").filter({ hasText: "820,00" }).filter({ hasText: "Miete" }).first()).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "160,00" }).filter({ hasText: "Nebenkosten-Vorauszahlung" }).first()).toBeVisible();

    // Warmmiete (820 + 160) als einzelne Buchung: Hinweis auf „Mietzahlung erfassen“
    await page.getByRole("button", { name: "Buchung anlegen" }).click();
    const buchung = page.getByRole("dialog", { name: "Buchung anlegen" });
    await buchung.getByRole("radio", { name: "Einnahme" }).check();
    await feld(buchung, "Kategorie").selectOption("MIETE");
    await feld(buchung, "Datum").fill("2025-05-02");
    await feld(buchung, "Mietverhältnis").selectOption({ index: 1 });
    await feld(buchung, "Betrag").fill("980");
    await expect(buchung.getByText(/Das ist die Warmmiete/)).toBeVisible();
    await expect(buchung.getByRole("link", { name: /Mietzahlung erfassen/ })).toBeVisible();
    // Paket „optik“: „Abbrechen“ verwirft ohne Rückfrage
    await buchung.getByRole("button", { name: "Abbrechen", exact: true }).click();
    await expect(buchung).toBeHidden();

    // Grundsteuer 2025 erfassen, Nebenkostenabrechnung 2025 mit einem von Hand angelegten Posten „Grundsteuer“
    await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
    await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: "2025", Jahresbetrag: "240" }, "Anlegen");
    await expect(page.getByRole("dialog", { name: "Grundsteuer anlegen" })).toBeHidden();
    await page.goto(`${mietverhaeltnisPfad}?reiter=geld`);
    // Paket „navigation“: am Mietverhältnis nur noch ein Knopf (geführt); von Hand an der Einheit im Reiter „Geld“
    await expect(page.getByRole("button", { name: "Nebenkostenabrechnung anlegen" })).toHaveCount(0);
    await page.getByRole("button", { name: "Nebenkostenabrechnung erstellen" }).first().click();
    // Vorschlag: das letzte abgeschlossene Jahr, in dem das Mietverhältnis lief (Beginn 01.03.2025)
    await abrechnungsjahr2025(feld(page.getByRole("dialog", { name: "Nebenkostenabrechnung erstellen" }), "Abrechnungsjahr"));
    await page.goto(`${wohnungPfad}?reiter=geld`);
    await page.getByRole("link", { name: "Abrechnung anlegen" }).click();
    const nk = formular(page, "Abrechnung anlegen");
    await feld(nk, "Art").selectOption("NEBENKOSTEN");
    await abrechnungsjahr2025(feld(nk, "Jahr"));
    await feld(nk, "Mietverhältnis").selectOption({ index: 1 });
    await nk.getByRole("button", { name: "Posten hinzufügen" }).click();
    await feld(nk, "Bezeichnung").fill("Grundsteuer");
    await feld(nk, "Betrag (€)").fill("200");
    await nk.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(page).toHaveURL(/\/abrechnungen\//);

    const hinweis = page.getByRole("region", { name: "Grundsteuer" });
    await expect(hinweis.getByRole("button", { name: "Als Posten übernehmen" })).toHaveCount(0);
    await hinweis.getByRole("button", { name: "Vorhandenen Posten mit der Grundsteuer verknüpfen" }).click();
    const rueckfrage = page.getByRole("dialog", { name: "Posten mit der Grundsteuer verknüpfen?" });
    await expect(rueckfrage.getByText(/ändert sich von 200,00\s€ auf 240,00\s€/)).toBeVisible();
    await rueckfrage.getByRole("button", { name: "Verknüpfen", exact: true }).click();
    await expect(rueckfrage).toBeHidden();
    await expect(page.getByRole("region", { name: "Grundsteuer" })).toHaveCount(0);
    // genau ein Posten „Grundsteuer“, Betrag aus der Grundsteuer (Zeitraum ganzes Jahr: 240 €)
    const posten = page.getByRole("row").filter({ hasText: "Grundsteuer" });
    await expect(posten).toHaveCount(1);
    await expect(posten).toContainText("240,00");
  });

  test("Admin lädt ein Dokument hoch und gibt es für den Mieter frei", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);

    const dokumente = page.getByRole("region", { name: "Vertrag und Korrespondenz" });
    await dokumente.getByRole("button", { name: "Hochladen" }).click();
    const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
    await feld(dialog, "Titel").fill(dokumentTitel);
    await feld(dialog, "Datei").setInputFiles({
      name: "mietvertrag.txt",
      mimeType: "text/plain",
      buffer: dokumentInhalt,
    });
    await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
    await expect(dialog).toBeHidden();

    await dokumente.getByRole("link", { name: dokumentTitel, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: dokumentTitel })).toBeVisible();
    await page.getByRole("button", { name: "Bearbeiten" }).click();
    const bearbeiten = page.getByRole("dialog", { name: "Dokument bearbeiten" });
    await bearbeiten.getByRole("checkbox", { name: /Für Mieter freigeben/ }).check();
    await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(bearbeiten).toBeHidden();
  });

  test("Admin lädt dasselbe Dokument noch einmal hoch und löscht das Duplikat unter Postfach › Bereinigen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
    const kopie = `Kopie ${lauf}`;
    const dokumente = page.getByRole("region", { name: "Vertrag und Korrespondenz" });
    await dokumente.getByRole("button", { name: "Hochladen" }).click();
    const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
    await feld(dialog, "Titel").fill(kopie);
    await feld(dialog, "Datei").setInputFiles({ name: "mietvertrag.txt", mimeType: "text/plain", buffer: dokumentInhalt });
    await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(dokumente.getByRole("link", { name: kopie, exact: true })).toBeVisible();

    await page.goto("/postfach");
    await page.getByRole("link", { name: "Bereinigen" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Bereinigen" })).toBeVisible();
    // Freigegeben = verwendet: das Original bleibt, nur die Kopie ist Kandidat.
    await expect(page.getByRole("checkbox", { name: `${dokumentTitel} auswählen` })).toHaveCount(0);
    const auswahl = page.getByRole("checkbox", { name: `${kopie} auswählen` });
    await expect(auswahl).toBeVisible();
    const karte = page.locator("form").filter({ has: auswahl });
    await karte.getByRole("button", { name: "Keine" }).click();
    await auswahl.check();
    await karte.getByRole("button", { name: /Auswahl löschen/ }).click();
    const frage = page.getByRole("dialog", { name: "Duplikate löschen: 1 ausgewählt" });
    await frage.getByRole("button", { name: "Endgültig löschen" }).click();
    await expect(auswahl).toHaveCount(0);

    await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
    await expect(dokumente.getByRole("link", { name: kopie, exact: true })).toHaveCount(0);
    await expect(dokumente.getByRole("link", { name: dokumentTitel, exact: true })).toBeVisible();
  });

  test("Admin nimmt ein Übergabeprotokoll auf und schließt es mit Unterschriften auf Papier ab", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${mietverhaeltnisPfad}?reiter=vertrag`);

    await page.getByRole("button", { name: "Protokoll aufnehmen" }).first().click();
    const start = page.getByRole("dialog", { name: "Übergabeprotokoll Einzug" });
    await feld(start, "Datum der Übergabe").fill("2025-03-01");
    await start.getByRole("button", { name: "Aufnahme beginnen" }).click();
    await expect(page).toHaveURL(/\/uebergaben\/[^/]+$/);

    const weiter = page.getByRole("button", { name: "Weiter" });
    const schritt = (n: number, titel: string) => expect(page.getByText(`Schritt ${n} von 6`)).toBeVisible().then(() => expect(page.getByRole("navigation", { name: "Fortschritt" })).toContainText(titel));

    await schritt(1, "Angaben");
    await feld(page, "Anwesende").fill(`Test-Admin, ${mieterName}`);
    await weiter.click();
    await schritt(2, "Zähler");
    await page.getByRole("checkbox", { name: "Keine Zähler in dieser Einheit" }).check();
    await weiter.click();
    await schritt(3, "Schlüssel");
    await weiter.click();
    await schritt(4, "Räume");
    await weiter.click();
    await schritt(5, "Zusammenfassung");
    await weiter.click();
    await schritt(6, "Unterschriften");

    await page.getByRole("checkbox", { name: /Unterschriften liegen auf Papier vor/ }).check();
    await feld(page, "Hinweis zu den Unterschriften (Pflicht)").fill(`Unterschrieben von Test-Admin und ${mieterName}.`);
    await waehleDokument(feld(page, "Scan des Papierprotokolls (optional)"), dokumentTitel);
    await page.getByRole("button", { name: "Abschließen" }).click();
    const rueckfrage = page.getByRole("dialog", { name: "Protokoll abschließen?" });
    await rueckfrage.getByRole("button", { name: "Endgültig abschließen" }).click();

    // Abgeschlossen: statt der Aufnahme die Ansicht mit Druckansicht.
    await expect(page.getByRole("link", { name: "Druckansicht" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Weiter" })).toHaveCount(0);
    await expect(page.getByText(/Auf Papier unterschrieben/).first()).toBeVisible();
  });

  test("Listen „Einheiten“ und „Mieter“ zeigen die neuen Einträge", async ({ page }) => {
    await alsAdmin(page);

    await page.goto("/wohnungen");
    await expect(page.getByRole("heading", { level: 1, name: "Einheiten" })).toBeVisible();
    await expect(page.getByRole("link", { name: wohnungName, exact: true })).toBeVisible();

    await page.goto("/mieter");
    await expect(page.getByRole("heading", { level: 1, name: "Mieter" })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: mieterName })).toBeVisible();
  });

  test("Admin legt zwei Eigentümer an, ordnet sie dem Objekt zu 50/50 zu und filtert die Objektliste", async ({ page }) => {
    await alsAdmin(page);
    const eigentuemer = [`Vera Eigen ${lauf}`, `Udo Eigen ${lauf}`];
    for (const name of eigentuemer) {
      await page.goto("/eigentuemer");
      await page.getByRole("button", { name: "Eigentümer anlegen" }).first().click();
      await dialogAbschicken(page, "Eigentümer anlegen", { "Name oder Firma": name, Anschrift: "Eigenweg 1, 10115 Berlin" }, "Anlegen");
      await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    }

    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: new RegExp(objektName) }).first().click();
    const karte = page.getByTestId("eigentum-karte");
    await karte.getByRole("button", { name: "Bearbeiten" }).click();
    const dialog = page.getByRole("dialog", { name: "Eigentümer und Anteile" });
    for (const [i, name] of eigentuemer.entries()) {
      await dialog.getByRole("button", { name: "Eigentümer hinzufügen" }).click();
      await dialog.getByLabel(`Eigentümer ${i + 1}`, { exact: true }).selectOption({ label: name });
    }
    await dialog.getByLabel("Anteil in %").nth(0).fill("50");
    await dialog.getByLabel("Anteil in %").nth(1).fill("50");
    await expect(dialog.getByText("Summe: 100 %")).toBeVisible();
    await dialog.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(dialog).toBeHidden();
    for (const name of eigentuemer) await expect(karte.getByRole("listitem").filter({ hasText: name })).toContainText("50 %");

    // Filter in der Objektliste
    await page.goto("/wohnobjekte");
    await page.getByLabel("Eigentümer").selectOption({ label: eigentuemer[0] });
    await page.getByRole("button", { name: "Anwenden" }).click();
    await expect(page).toHaveURL(/eigentuemer=/);
    await expect(page.getByRole("link", { name: new RegExp(objektName) })).toBeVisible();
    await expect(page.getByRole("link", { name: /Lindenhof/ })).toHaveCount(0);
  });

  test("Miete ändern, Mietzahlung: Teilzahlung → Rückstand (Übersicht), Restzahlung → ausgeglichen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${mietverhaeltnisPfad}?reiter=geld`);
    const jetzt = new Date();
    const tag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const vormonat = tag(new Date(jetzt.getFullYear(), jetzt.getMonth() - 1, 1));
    const naechster = tag(new Date(jetzt.getFullYear(), jetzt.getMonth() + 1, 1));

    // Zweite Stufe ab dem nächsten Monat (Mieterhöhung); heute gilt weiter die erste
    await page.getByRole("button", { name: "Miete ändern ab …" }).click();
    const stufe = page.getByRole("dialog", { name: "Miete ändern ab …" });
    await feld(stufe, "Gilt ab").fill(naechster);
    await feld(stufe, "Grund").selectOption("MIETSPIEGEL");
    await feld(stufe, "Kaltmiete im Monat").fill("850");
    await stufe.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(stufe).toBeHidden();
    await expect(page.getByText("künftig", { exact: true })).toBeVisible();
    await expect(page.getByText("heute gültig", { exact: true })).toBeVisible();

    // Konto ab dem Vormonat führen (frühere Monate gelten als ausgeglichen), mit Rückfrage
    await page.getByRole("button", { name: "Konto führen ab …" }).click();
    const ab = page.getByRole("dialog", { name: "Konto führen ab …" });
    await feld(ab, "Konto führen ab (Monat)").fill(vormonat);
    await ab.getByRole("button", { name: "Weiter" }).click();
    await expect(ab.getByText("bisher")).toBeVisible();
    await ab.getByRole("button", { name: "Übernehmen" }).click();
    await expect(ab).toBeHidden();

    // Teilzahlung: 500 € auf den Vormonat (980 €) → Rest rückständig
    await page.getByRole("button", { name: "Mietzahlung erfassen" }).click();
    let zahlung = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
    await expect(feld(zahlung, "Betrag")).toHaveValue("980,00");
    await feld(zahlung, "Betrag").fill("500");
    await zahlung.getByRole("button", { name: "Weiter", exact: true }).click();
    await expect(zahlung.locator("[data-aufteilung]")).toBeVisible();
    await zahlung.getByRole("button", { name: "Erfassen", exact: true }).click();
    await expect(zahlung).toBeHidden();
    // Rückstand: mindestens der Rest des Vormonats (je nach Tag auch der laufende Monat nach der Schonfrist)
    await expect(page.getByText(/Rückstand [\d.]+,\d\d\s€ seit/).first()).toBeVisible();
    await expect(page.locator("[data-monat]").filter({ hasText: "teilweise" }).or(page.locator("[data-monat]").filter({ hasText: "Rest rückständig" })).first()).toBeVisible();
    await page.goto("/");
    await expect(page.locator("[data-als-naechstes] [data-naechstes=rueckstand]").first()).toBeVisible();
    // Oben stehen nur die dringendsten, mehrere als eine Zeile; die Test-Datenbank sammelt Mietverhältnisse aus früheren Läufen.
    // Vollständig ist die Mieterliste mit dem Filter „mit Rückstand“ (Ziel der gemeinsamen Zeile).
    await page.goto("/mieter?konto=rueckstand&status=alle");
    await expect(page.getByText(mieterName).first()).toBeVisible();

    // Restzahlung: Rest des Vormonats und der laufende Monat → ausgeglichen
    await page.goto(`${mietverhaeltnisPfad}?reiter=geld`);
    await page.getByRole("button", { name: "Mietzahlung erfassen" }).click();
    zahlung = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
    await expect(feld(zahlung, "Betrag")).toHaveValue("480,00");
    await feld(zahlung, "Betrag").fill("1.460");
    await zahlung.getByRole("button", { name: "Weiter", exact: true }).click();
    await expect(zahlung.locator("[data-aufteilung]")).toBeVisible();
    await zahlung.getByRole("button", { name: "Erfassen", exact: true }).click();
    await expect(zahlung).toBeHidden();
    await expect(page.getByText("ausgeglichen", { exact: true })).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Als Nächstes" })).toBeVisible();
    await page.goto("/mieter?konto=rueckstand&status=alle");
    await expect(page.getByRole("heading", { name: "Mieter", exact: true })).toBeVisible();
    await expect(page.getByText(mieterName)).toHaveCount(0);
  });

  test("Admin erzeugt den Einladungslink für den Mieter", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(mietverhaeltnisPfad);

    await page.getByRole("button", { name: "Einladungslink erzeugen" }).click();
    const dialog = page.getByRole("dialog", { name: "Einladungslink" });
    const feld = dialog.getByRole("textbox", { name: "Einladungslink" });
    await expect(feld).toHaveValue(/\/einladung\/.+/);
    einladungslink = await feld.inputValue();
    await dialog.getByRole("button", { name: "Fertig" }).click();
    await expect(page.getByText("Einladung offen bis", { exact: false })).toBeVisible();
  });

  test("Mieter setzt sein Passwort, meldet sich an und sieht seine Mieteransicht", async ({ browser, baseURL }) => {
    // Eigener Browser-Kontext ohne die Sitzung des Admins.
    const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin" });
    const meldungen: string[] = [];
    await beobachte(ctx, meldungen);
    const page = await ctx.newPage();
    try {
      await page.goto(new URL(einladungslink).pathname);
      await feld(page, "Neues Passwort").fill(mieterPasswort);
      await feld(page, "Passwort wiederholen").fill(mieterPasswort);
      await page.getByRole("button", { name: "Passwort speichern" }).click();
      await expect(page).toHaveURL(/\/anmelden\?eingerichtet=1/);

      await feld(page, "E-Mail-Adresse").fill(mieterEmail);
      await feld(page, "Passwort").fill(mieterPasswort);
      await page.getByRole("button", { name: "Anmelden", exact: true }).click();
      await expect(page).toHaveURL(/\/mein\/[^/]+$/);
      await expect(page.getByRole("heading", { level: 1, name: new RegExp(`${objektName} · ${wohnungName}`) })).toBeVisible();
      await expect(page.getByRole("tabpanel", { name: "Übersicht" }).getByText(mieterName, { exact: true })).toBeVisible();
      // Paket „mietkonto“: ohne Freigabe kein Mietkonto
      await expect(page.getByRole("tab", { name: "Mietkonto" })).toHaveCount(0);

      // Reiter sind hier Knöpfe: erst nach der Hydrierung bedienbar (die Seite streamt, loading.tsx).
      await page.waitForLoadState("networkidle");
      await page.getByRole("tab", { name: /^Dokumente/ }).click();
      await expect(page).toHaveURL(/[?&]reiter=dokumente/);
      await expect(page.getByRole("tabpanel").getByText(dokumentTitel, { exact: true })).toBeVisible();

      await page.getByRole("tab", { name: /^Übergaben/ }).click();
      await page.getByRole("link", { name: "Ansehen" }).click();
      await expect(page).toHaveURL(/\/mein\/[^/]+\/uebergaben\/[^/]+$/);
      await expect(page.getByText(/Auf Papier unterschrieben/).first()).toBeVisible();

      // Verwalterseiten bleiben zu: Mieter landen wieder im eigenen Bereich.
      await page.goto("/wohnungen");
      await expect(page).toHaveURL(/\/mein/);

      await page.goto("/mein/konto");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.goto("/mein/hilfe");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(meldungen, "CSP-Verstöße oder Konsolenfehler (Mieter)").toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  test("Admin macht das Mietkonto für den Mieter sichtbar; der Mieter sieht Saldo und Monate", async ({ page, browser, baseURL }) => {
    await alsAdmin(page);
    await page.goto(`${mietverhaeltnisPfad}?reiter=geld`);
    await page.getByRole("button", { name: "Für Mieter sichtbar machen" }).click();
    const dialog = page.getByRole("dialog", { name: "Mietkonto für Mieter sichtbar machen?" });
    await dialog.getByRole("button", { name: "Sichtbar machen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Für Mieter ausblenden" })).toBeVisible();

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
      await mieter.waitForLoadState("networkidle");
      await mieter.getByRole("tab", { name: "Mietkonto" }).click();
      const panel = mieter.getByRole("tabpanel", { name: "Mietkonto" });
      await expect(panel.getByText("Kontostand")).toBeVisible();
      await expect(panel.getByText("ausgeglichen", { exact: true })).toBeVisible();
      expect(meldungen, "CSP-Verstöße oder Konsolenfehler (Mieter, Mietkonto)").toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  // Paket „navigation“: elf Menüpunkte (passen bei 1280×720 ohne Scrollen), Reiter über den Seiten wechseln zwischen
  // den bisherigen Adressen, frühere Reiter der Einheit führen auf den neuen Reiter mit Abschnitt, Übergabe am Handy.
  test("Gleiche Reiter an Wohnobjekt, Einheit und Mietverhältnis; frühere Adressen führen ans Ziel, „Bearbeiten“ steht auf jedem Reiter", async ({ page }) => {
    test.slow();
    await alsAdmin(page);
    // Einheit: frühere Reiter-Adressen führen auf den neuen Reiter und springen zum Abschnitt
    for (const [alt, neu, name] of [
      ["?reiter=ueberblick", "", "Übersicht"],
      ["?reiter=mietverhaeltnisse", "?reiter=vermietung", "Vermietung"],
      ["?reiter=finanzen#buchungen", "?reiter=geld#buchungen", "Geld"],
      ["?reiter=dokumente#zaehler", "?reiter=zaehler#zaehler", "Zähler"],
      ["?reiter=ueberblick#aufgaben", "?reiter=vorgaenge#aufgaben", "Vorgänge"],
      ["?reiter=aufgaben", "?reiter=vorgaenge#aufgaben", "Vorgänge"],
      ["?reiter=emails", "?reiter=dokumente#emails", "Dokumente & Post"],
      ["?reiter=abrechnungen", "?reiter=geld#abrechnungen", "Geld"],
      // Bestand ohne Kaufrechnung: kein Reiter „Kauf“, die Kaufdaten stehen auf der Übersicht
      ["?reiter=kauf", "#kauf", "Übersicht"],
    ]) {
      // Dazwischen eine andere Seite: Ein bloßer Wechsel des Ankers lädt nicht neu.
      await page.goto("/hilfe");
      await page.goto(`${wohnungPfad}${alt}`);
      await expect(page, alt).toHaveURL((u) => u.pathname + u.search + u.hash === `${wohnungPfad}${neu}`);
      await expect(reiterLink(page, name), alt).toHaveAttribute("aria-current", "page");
      if (neu.includes("#")) await expect(page.locator(neu.slice(neu.indexOf("#"))), alt).toBeInViewport();
    }
    await expect(reiterLink(page, "Kauf")).toHaveCount(0);
    await expect(page.locator("#kauf").getByText("Kaufpreis")).toBeVisible();

    // Paket „reiter“: Wohnobjekt, Einheit und Mietverhältnis mit denselben Namen in derselben Reihenfolge, „Bearbeiten“ auf jedem Reiter
    const objektPfad = (await page.getByRole("navigation", { name: /^Seiten zu/ }).locator('xpath=ancestor-or-self::*[.//a[starts-with(@href, "/wohnobjekte/")]][1]').locator('a[href^="/wohnobjekte/"]').first().getAttribute("href"))!;
    const gemeinsam = ["Geld", "Dokumente & Post", "Vorgänge"];
    for (const [pfad, thema, weiteres] of [
      [objektPfad, "Einheiten", ["Zähler", "Zustand"]],
      [wohnungPfad, "Vermietung", ["Zähler", "Exposé"]],
      [mietverhaeltnisPfad, "Vertrag", []],
    ] as const) {
      await page.goto(pfad);
      const reiter = reiterLeiste(page).getByRole("link");
      await expect(reiter).toHaveText(["Übersicht", thema, ...gemeinsam, ...weiteres].map((t) => new RegExp(`^${t}( \\d+)?$`)));
      for (const adresse of await reiter.evaluateAll((l) => l.map((a) => a.getAttribute("href")!))) {
        await page.goto(adresse);
        const bearbeiten = page.locator("[data-kopfaktionen]").getByRole("link", { name: "Bearbeiten", exact: true });
        await expect(bearbeiten, adresse).toBeVisible();
        // Danach geht es in denselben Reiter zurück.
        await expect(bearbeiten, adresse).toHaveAttribute("href", adresse === pfad ? `${pfad}/bearbeiten` : `${pfad}/bearbeiten?von=${encodeURIComponent(adresse)}`);
      }
    }
    // Umgezogene Abschnitte an Wohnobjekt und Mietverhältnis
    for (const [alt, neu] of [
      [`${objektPfad}?reiter=geld#vertraege`, `${objektPfad}?reiter=vorgaenge#vertraege`],
      [`${objektPfad}?reiter=vorgaenge#emails`, `${objektPfad}?reiter=dokumente#emails`],
      [`${mietverhaeltnisPfad}?reiter=abrechnungen`, `${mietverhaeltnisPfad}?reiter=geld#abrechnungen`],
    ]) {
      await page.goto("/hilfe");
      await page.goto(alt);
      await expect(page, alt).toHaveURL((u) => u.pathname + u.search + u.hash === neu);
    }
    // Am Handy stehen die ersten vier Reiter ohne Wischen im Bild, „Dokumente & Post“ in Kurzform
    await page.setViewportSize({ width: 390, height: 844 });
    for (const pfad of [objektPfad, wohnungPfad, mietverhaeltnisPfad]) {
      await page.goto(pfad);
      for (let i = 0; i < 4; i++) await expect(reiterLeiste(page).getByRole("link").nth(i), `${pfad} ${i}`).toBeInViewport({ ratio: 0.95 });
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    // Karte „Kauf“ springt zu ihrem Abschnitt im selben Formular
    await page.goto(wohnungPfad);
    await page.getByRole("link", { name: "Kaufdaten bearbeiten" }).click();
    await expect(formular(page, "Wohnung bearbeiten").getByLabel("Kaufdatum")).toBeFocused();
  });

  test("Navigation: elf Menüpunkte, Reiter, Übergabe am Handy bleibt im Schritt", async ({ page }) => {
    await alsAdmin(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    const nav = page.locator("aside").getByRole("navigation", { name: "Hauptnavigation" });
    const mitte = nav.getByTestId("nav-mitte");
    const punkte: [string, string][] = [
      ["Übersicht", "/"],
      ["Objekte", "/wohnobjekte"],
      ["Mieter", "/mieter"],
      ["Kontakte", "/kontakte"],
      ["Buchungen", "/finanzen"],
      ["Abrechnungen", "/abrechnungen"],
      ["Auswertungen", "/auswertungen"],
      ["Steuer", "/finanzen?reiter=report"],
      ["Aufgaben", "/aufgaben"],
      ["Post & Dokumente", "/postfach"],
      ["Kaufkandidaten", "/kaufkandidaten"],
    ];
    await expect(mitte.getByRole("link")).toHaveCount(punkte.length);
    for (const [titel, href] of punkte) await expect(mitte.locator(`a[href="${href}"]`)).toHaveText(new RegExp(`^${titel}`));
    await expect(nav.locator('a[href="/suche"]')).toBeVisible();
    await expect(nav.locator('a[href="/hilfe"]')).toBeVisible();
    await expect(page.getByText("Weitere Einträge")).toHaveCount(0);
    // ohne Scrollen: der Bereich ist nicht höher als sein Platz
    expect(await mitte.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);

    // Reiter: Objekte → Einheiten, Buchungen → Darlehen, Steuer → Jahresmappe; der Menüpunkt bleibt aktiv
    const reiter = page.getByTestId("reiterleiste");
    await mitte.locator('a[href="/wohnobjekte"]').click();
    await expect(page).toHaveURL(/\/wohnobjekte$/);
    await reiter.locator('a[href="/wohnungen"]').click();
    await expect(page).toHaveURL(/\/wohnungen$/);
    await expect(page.getByRole("heading", { level: 1, name: "Einheiten" })).toBeVisible();
    await expect(mitte.locator('a[href="/wohnobjekte"]')).toHaveAttribute("aria-current", "page");
    await mitte.locator('a[href="/finanzen"]').click();
    await expect(page.getByRole("heading", { level: 1, name: "Buchungen" })).toBeVisible();
    await reiter.locator('a[href="/finanzen?reiter=darlehen"]').click();
    await expect(page.getByRole("heading", { level: 1, name: "Darlehen" })).toBeVisible();
    await expect(mitte.locator('a[href="/finanzen"]')).toHaveAttribute("aria-current", "page");
    await mitte.locator('a[href="/finanzen?reiter=report"]').click();
    await expect(page.getByRole("heading", { level: 1, name: "Steuer-Report" })).toBeVisible();
    await expect(mitte.locator('a[href="/finanzen?reiter=report"]')).toHaveAttribute("aria-current", "page");
    await expect(mitte.locator('a[href="/finanzen"]')).not.toHaveAttribute("aria-current", "page");
    await reiter.locator('a[href="/belege"]').click();
    await expect(page).toHaveURL(/\/belege/);
    await expect(mitte.locator('a[href="/finanzen?reiter=report"]')).toHaveAttribute("aria-current", "page");
    await mitte.locator('a[href="/postfach"]').click();
    await expect(reiter.locator('a[href="/eingang"]')).toBeVisible();

    await page.goto(wohnungPfad);
    await einheitReiter(page, "Vermietung");
    await expect(page.getByRole("heading", { name: "Übergaben" })).toBeVisible();

    // Übergabe am Handy: Schritt in der Adresse, Schlüsselarten bleiben nach dem Neuladen, Leiste überdeckt die Unterschrift nicht
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${mietverhaeltnisPfad}?reiter=vertrag`);
    await page.getByRole("button", { name: "Protokoll aufnehmen" }).first().click();
    // Einzug ist im Durchlauf schon abgeschlossen, dann ist es der Auszug.
    const start = page.getByRole("dialog", { name: /^Übergabeprotokoll / });
    await feld(start, "Datum der Übergabe").fill("2026-12-31");
    await start.getByRole("button", { name: "Aufnahme beginnen" }).click();
    await expect(page).toHaveURL(/\/uebergaben\/[^/?]+/);
    const weiter = page.getByRole("button", { name: "Weiter", exact: true });
    await weiter.click();
    await expect(page.getByText("Schritt 2 von 6")).toBeVisible();
    await page.getByRole("checkbox", { name: "Keine Zähler in dieser Einheit" }).check();
    await weiter.click();
    await expect(page.getByText("Schritt 3 von 6")).toBeVisible();
    await expect(page).toHaveURL(/[?&]schritt=schluessel/);
    await page.getByRole("button", { name: "Wohnungstür: einen mehr" }).click();
    await weiter.click();
    await expect(page.getByText("Schritt 4 von 6")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Schritt 4 von 6")).toBeVisible();
    await page.getByRole("button", { name: "Zurück" }).click();
    await expect(page.getByText("Schritt 3 von 6")).toBeVisible();
    await expect(page.getByRole("button", { name: "Haustür: einen mehr" })).toBeVisible();
    await expect(page.getByLabel("Anzahl Wohnungstür")).toHaveText("1");
    for (const n of [4, 5, 6]) {
      await weiter.click();
      await expect(page.getByText(`Schritt ${n} von 6`)).toBeVisible();
    }
    await page.reload();
    await expect(page.getByText("Schritt 6 von 6")).toBeVisible();
    const leiste = page.getByTestId("aufnahme-leiste");
    expect(await leiste.evaluate((el) => getComputedStyle(el).position)).not.toBe("sticky");
    const feldMieter = page.locator("canvas").last();
    await feldMieter.scrollIntoViewIfNeeded();
    const [f, l] = [await feldMieter.boundingBox(), await leiste.boundingBox()];
    expect(f && l && f.y + f.height <= l.y).toBe(true);
  });
});

// Paket „formpost“
test("Formulare der Verwaltung vor dem Laden der Skripte abschicken: keine Eingabe in der Adresse, danach dieselbe Seite", async ({ browser, page: angemeldet, baseURL }) => {
  await alsAdmin(angemeldet);
  const { ctx, page, anfragen, gibFrei } = await vorDerHydrierung(browser, baseURL);
  const pruefe = async (adresse: string, eingaben: Record<string, string>, knopf: string, ueberschrift: string) => {
    await page.goto(adresse, { waitUntil: "domcontentloaded" });
    for (const [name, wert] of Object.entries(eingaben)) await page.locator(`input[name="${name}"]`).last().fill(wert);
    // Kein Warten auf den Wechsel im Klick: Die Skripte der neuen Seite hängen ebenfalls.
    await Promise.all([page.waitForEvent("domcontentloaded"), page.getByRole("button", { name: knopf, exact: true }).click({ noWaitAfter: true })]);
    await expect(page).toHaveURL(`${baseURL}${adresse}`);
    await expect(page.getByRole("heading", { level: 1, name: ueberschrift })).toBeVisible();
    expect(anfragen).toContain(`POST ${baseURL}${adresse}`);
    for (const wert of Object.values(eingaben)) expect(anfragen.filter((a) => a.includes(encodeURIComponent(wert)))).toEqual([]);
  };
  await pruefe("/anmelden", { email: "frueh@example.com" }, "Als Testperson anmelden", "Immobilienverwaltung");
  await ctx.addCookies(await angemeldet.context().cookies());
  await pruefe("/wohnobjekte/neu", { name: `Zufrüh-${lauf}` }, "Anlegen", "Wohnobjekt anlegen");
  gibFrei();
  await ctx.close();
  // Es ist nichts entstanden.
  await angemeldet.goto(`/suche?q=${encodeURIComponent(`Zufrüh-${lauf}`)}`);
  await expect(angemeldet.locator('main a[href^="/wohnobjekte/"]')).toHaveCount(0);
});

test("Admin sieht unter Einstellungen › Automatik den Stand der Texterkennung", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/einstellungen/automatik#texterkennung");
  await expect(page.getByRole("heading", { level: 2, name: "Texterkennung" })).toBeVisible();
  await expect(page.getByText("Dokumente ohne Text", { exact: true })).toBeVisible();
  // Lokal ohne tesseract: Hinweis statt Fehler, der Knopf bleibt gesperrt.
  await expect(page.getByRole("button", { name: /Texterkennung für|Nichts nachzuholen/ })).toBeVisible();
});

test.describe("Kette: Selbst genutztes Haus", () => {
  test.describe.configure({ mode: "serial" });

  test("Admin legt ein selbstständiges Haus an und kennzeichnet es als selbst genutzt", async ({ page }) => {
    await alsAdmin(page);

    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: "Haus anlegen" }).first().click();
    await dialogAbschicken(
      page,
      "Selbstständiges Haus anlegen",
      { Name: hausName, "Straße und Hausnummer": "Försterweg 2", PLZ: "21465", Ort: "Reinbek", "Grundstücksfläche (m²)": "720" },
      "Anlegen",
    );
    // Weiter zur Seite des Hauses (Einheit der Art Haus).
    await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
    await expect(page.getByText(/^Haus · Försterweg 2/)).toBeVisible();
    await expect(page.getByText("720 m²")).toBeVisible();

    await einheitReiter(page, "Vermietung");
    // Dialog mit Eingaben schließt nicht nebenbei (Escape), nur über „Abbrechen“.
    await page.getByRole("button", { name: "Selbstnutzung eintragen" }).first().click();
    const entwurf = page.getByRole("dialog", { name: "Selbstnutzung eintragen" });
    await feld(entwurf, "Selbst genutzt ab").fill("2025-01-01");
    await page.keyboard.press("Escape");
    await expect(entwurf.getByText(/noch nicht gespeichert/)).toBeVisible();
    await expect(entwurf).toBeVisible();
    await entwurf.getByRole("button", { name: "Abbrechen" }).click();
    await expect(entwurf).toBeHidden();
    await page.getByRole("button", { name: "Selbstnutzung eintragen" }).first().click();
    const dialog = await dialogAbschicken(page, "Selbstnutzung eintragen", { "Selbst genutzt ab": "2025-01-01" }, "Eintragen");
    await expect(dialog).toBeHidden();
    // Kurze Rückmeldung nach dem Speichern
    await expect(page.getByRole("status").filter({ hasText: "Eingetragen" })).toBeVisible();
    await expect(page.getByText("Selbst genutzt · seit 01.01.2025")).toBeVisible();

    await page.goto("/wohnungen?belegung=selbst&art=HAUS");
    await expect(page.getByRole("row").filter({ hasText: hausName })).toContainText("selbst genutzt seit 01.01.2025");

    // Ein Mietverhältnis im selbst genutzten Zeitraum wird abgelehnt.
    await page.getByRole("row").filter({ hasText: hausName }).getByRole("link", { name: "Haus", exact: true }).click();
    await einheitReiter(page, "Vermietung");
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
    const mvDialog = formular(page, "Mietverhältnis anlegen");
    await feld(mvDialog, "Beginn").fill("2025-06-01");
    await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("1500");
    await feld(mvDialog, "Name").fill("Niemand");
    await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mvDialog.getByText(/überschneidet sich mit der Selbstnutzung ab 01\.01\.2025/)).toBeVisible();
  });

  test("§ 35a-Buchung am selbst genutzten Haus erscheint im Steuer-Report", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnungen?belegung=selbst&art=HAUS");
    await page.getByRole("row").filter({ hasText: hausName }).getByRole("link", { name: "Haus", exact: true }).click();
    await einheitReiter(page, "Geld");
    await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
    await dialog.getByRole("radio", { name: "Ausgabe" }).check();
    await feld(dialog, "Kategorie").selectOption({ label: "Instandhaltung" });
    await feld(dialog, "Betrag").fill("12000");
    await feld(dialog, "Datum").fill("2025-09-15");
    await feld(dialog, "Beschreibung").fill(`PV-Anlage Montage ${lauf}`);
    await dialog.getByRole("checkbox", { name: /Steuerrelevant/ }).uncheck();
    await feld(dialog, "§ 35a EStG (selbst genutzt)").selectOption({ label: "Handwerkerleistung" });
    await feld(dialog, "davon Lohnanteil").fill("3000");
    await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("§ 35a", { exact: true }).first()).toBeVisible();

    await page.goto("/finanzen?reiter=report&rjahr=2025");
    const teil = page.getByRole("region", { name: /Selbst genutzt: haushaltsnahe Dienstleistungen/ });
    const karte = teil.locator("div").filter({ hasText: `${hausName} · Haus` }).filter({ hasText: `PV-Anlage Montage ${lauf}` }).first();
    await expect(karte).toContainText("Handwerkerleistung · Lohnanteil 3.000,00 €");
    await expect(karte).toContainText("12.000,00 €");
  });

  test("Belege nach Jahr: Mappe des Hauses öffnen, Jahr wählen, Summe sehen, Sicht umschalten, ZIP herunterladen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnungen?belegung=selbst&art=HAUS");
    await page.getByRole("row").filter({ hasText: hausName }).getByRole("link", { name: "Haus", exact: true }).click();
    await page.locator('a[href^="/belege?wohnung="]').filter({ hasText: "Jahresmappe" }).click();
    await expect(page).toHaveURL(/\/belege\?wohnung=/);
    await page.getByLabel("Jahr").selectOption("2025");
    await page.getByRole("button", { name: "Anzeigen" }).click();
    await expect(page.getByRole("heading", { name: `2025 · ${hausName} · Haus` })).toBeVisible();
    const summen = page.getByTestId("mappen-summen");
    await expect(summen).toContainText("12.000,00 €");
    await expect(summen).toContainText("Lohnanteil 3.000,00 €");
    await expect(page.getByText(`PV-Anlage Montage ${lauf}`)).toBeVisible();

    // Sicht umschalten: Vorgabe ist „Steuerlich“; „Angefallen“ behält Jahr und Bereich
    const umschalter = page.getByTestId("sicht-umschalter");
    await expect(umschalter.getByRole("link", { name: /^Steuerlich/ })).toHaveAttribute("aria-current", "page");
    await umschalter.getByRole("link", { name: /^Angefallen/ }).click();
    await expect(page).toHaveURL(/sicht=angefallen/);
    await expect(umschalter.getByRole("link", { name: /^Angefallen/ })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: `2025 · ${hausName} · Haus` })).toBeVisible();
    await expect(page.getByText(`PV-Anlage Montage ${lauf}`)).toBeVisible();
    await umschalter.getByRole("link", { name: /^Steuerlich/ }).click();
    await expect(page).toHaveURL(/sicht=steuerlich/);

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Als ZIP herunterladen" }).click();
    const datei = await download;
    expect(datei.suggestedFilename()).toMatch(/^Jahresmappe_2025_steuerlich_.+\.zip$/);
    const { readFile } = await import("node:fs/promises");
    expect((await readFile(await datei.path())).subarray(0, 2).toString()).toBe("PK");
  });

  test("Lange Beschreibung einer Buchung ist gekürzt und lässt sich auf- und zuklappen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await alsAdmin(page);
    const lang = `Lange Beschreibung ${lauf}: ${"Gerüst, Dachrinne und Fallrohr erneuert, Material und Arbeitszeit laut Angebot. ".repeat(5)}`.trim();
    await page.goto("/wohnungen?belegung=selbst&art=HAUS");
    await page.getByRole("row").filter({ hasText: hausName }).getByRole("link", { name: "Haus", exact: true }).click();
    await einheitReiter(page, "Geld");
    await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
    await dialog.getByRole("radio", { name: "Ausgabe" }).check();
    await feld(dialog, "Kategorie").selectOption({ label: "Instandhaltung" });
    await feld(dialog, "Betrag").fill("450");
    await feld(dialog, "Datum").fill("2025-10-01");
    await feld(dialog, "Beschreibung").fill(lang);
    await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(dialog).toBeHidden();

    const zeile = page.getByRole("row").filter({ hasText: `Lange Beschreibung ${lauf}` });
    // Die Beschreibung steht zweimal im Dokument (eigene Spalte in breiten Tabellen, sonst unter dem Titel); eine ist sichtbar.
    const text = zeile.getByText(`Lange Beschreibung ${lauf}`).filter({ visible: true });
    const knopf = zeile.getByRole("button", { name: "mehr anzeigen" });
    const abgeschnitten = () => text.evaluate((el) => el.scrollHeight - el.clientHeight > 1);
    await expect(knopf).toBeVisible();
    await expect(knopf).toHaveAttribute("aria-expanded", "false");
    expect(await abgeschnitten()).toBe(true);
    await knopf.click();
    const zu = zeile.getByRole("button", { name: "weniger" });
    await expect(zu).toHaveAttribute("aria-expanded", "true");
    expect(await abgeschnitten()).toBe(false);
    await zu.click();
    await expect(zeile.getByRole("button", { name: "mehr anzeigen" })).toBeVisible();
    expect(await abgeschnitten()).toBe(true);
    // Kurze Beschreibungen bekommen keinen Knopf.
    await expect(page.getByRole("row").filter({ hasText: `PV-Anlage Montage ${lauf}` }).getByRole("button", { name: "mehr anzeigen" })).toHaveCount(0);
  });
});

test("Kaufkandidat anlegen, Szenario rechnen, nötige Miete sehen, Status ändern und in den Bestand übernehmen", async ({ page }) => {
  await alsAdmin(page);
  const kandidat = `Kandidat ${lauf}`;
  await page.goto("/kaufkandidaten");
  await page.getByRole("link", { name: "Kandidat anlegen" }).first().click();
  const dialog = formular(page, "Kaufkandidat anlegen");
  for (const [beschriftung, wert] of Object.entries({ Name: kandidat, "Straße und Hausnummer": "Gartenweg 1", PLZ: "04109", Ort: "Leipzig", "Wohnfläche (m²)": "70", "Kaufpreis (Angebot)": "250000", "Kaltmiete im Monat": "900" })) {
    await feld(dialog, beschriftung).fill(wert);
  }
  await feld(dialog, "Bundesland").selectOption("SN");
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/wohnobjekte\/[^/]+\/rechner/);
  const objektPfad = new URL(page.url()).pathname.replace(/\/rechner$/, "");

  // Ergebnis rechnet beim Tippen mit; nötige Miete ist sichtbar.
  const umkehr = page.getByRole("region", { name: "Umkehrfragen" });
  await expect(umkehr.getByText("Nötige Kaltmiete (nach Steuern ± 0)")).toBeVisible();
  await expect(umkehr).toContainText("€ im Monat");
  const vermietung = page.getByRole("region", { name: "Vermietung" });
  const vorher = await vermietung.textContent();
  await page.getByLabel("Kaltmiete im Monat (€)").fill("1.400");
  await expect(vermietung).not.toHaveText(vorher ?? "");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();

  // Paket „browserfix“: Beginn der Finanzierung als Monat und Jahr; Angefangenes bleibt stehen, vollständig wirkt es, „dieser Monat“ leert beides.
  const beginn = page.getByRole("group", { name: "Beginn", exact: true });
  const [monat, jahr] = [beginn.getByLabel("Beginn: Monat"), beginn.getByLabel("Beginn: Jahr")];
  const finanzierung = page.getByRole("region", { name: "Finanzierung", exact: true });
  await jahr.pressSequentially("203");
  await expect(beginn.getByRole("status")).toContainText("Monat wählen");
  await monat.selectOption({ label: "Oktober" });
  await expect(jahr).toHaveValue("203");
  await expect(finanzierung).not.toContainText("10/2041");
  await jahr.press("1");
  await expect(finanzierung).toContainText("10/2041");
  await monat.selectOption({ label: "dieser Monat" });
  await expect(jahr).toHaveValue("");
  await expect(finanzierung).not.toContainText("10/2041");

  // Status mit einem Klick; Kandidat zählt nicht im Bestand.
  await page.getByRole("button", { name: "Angebot abgegeben" }).click();
  await expect(page.getByRole("button", { name: "Angebot abgegeben" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/wohnobjekte");
  await expect(page.getByText(kandidat)).toHaveCount(0);
  await page.goto("/kaufkandidaten");
  await expect(page.getByRole("link", { name: kandidat }).first()).toBeVisible();

  // Paket „nachzug“: An der Einheit steht „Kauf“ bei Kandidaten direkt hinter der Übersicht, am Handy ohne Wischen
  await page.goto(objektPfad);
  const einheitPfad = (await page.getByRole("main").locator('a[href^="/wohnungen/"]:not([href^="/wohnungen/neu"])').first().getAttribute("href"))!.replace(/[?#].*$/, "");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(einheitPfad);
  const einheitLeiste = reiterLeiste(page).getByRole("link");
  await expect(einheitLeiste.nth(0)).toHaveText(/^Übersicht/);
  await expect(einheitLeiste.nth(1)).toHaveText(/^Kauf$/);
  // 0.95 wegen des einen Pixels, den die Leiste unten abschneidet; waagerecht ganz
  await expect(einheitLeiste.nth(1)).toBeInViewport({ ratio: 0.95 });
  const kaufKasten = (await einheitLeiste.nth(1).boundingBox())!;
  expect(kaufKasten.x).toBeGreaterThanOrEqual(0);
  expect(kaufKasten.x + kaufKasten.width).toBeLessThanOrEqual(390);
  await einheitLeiste.nth(1).click();
  await expect(page).toHaveURL(`${einheitPfad}?reiter=kauf`);
  await expect(einheitLeiste.nth(1)).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 1280, height: 720 });

  // Gekauft – in den Bestand übernehmen.
  await page.goto(objektPfad);
  await page.getByRole("button", { name: "Gekauft – in den Bestand übernehmen" }).click();
  const uebernahme = page.getByRole("dialog", { name: "In den Bestand übernehmen" });
  await feld(uebernahme, "Kaufdatum").fill("2027-02-01");
  await uebernahme.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === objektPfad);
  await expect(page.getByRole("button", { name: "Gekauft – in den Bestand übernehmen" })).toHaveCount(0);
  await page.goto("/wohnobjekte");
  await expect(page.getByRole("heading", { name: kandidat })).toBeVisible();
  // Im Bestand gilt wieder die gemeinsame Reihenfolge: „Kauf“ (es gibt eine Kaufrechnung) steht hinten
  await page.goto(einheitPfad);
  await expect(einheitLeiste.nth(1)).toHaveText(/^Vermietung/);
  await expect(einheitLeiste.last()).toHaveText(/^Kauf$/);
});

test("Zustand setzen, Schätzung in den Rechner übernehmen, 15-Prozent-Zeile; Besichtigung am Handy; PDF für die Bank", async ({ page }) => {
  await alsAdmin(page);
  const kandidat = `Sanierung ${lauf}`;
  await page.goto("/kaufkandidaten");
  await page.getByRole("link", { name: "Kandidat anlegen" }).first().click();
  const dialog = formular(page, "Kaufkandidat anlegen");
  for (const [beschriftung, wert] of Object.entries({ Name: kandidat, "Straße und Hausnummer": "Am Hang 3", PLZ: "04109", Ort: "Leipzig", "Wohnfläche (m²)": "70", "Kaufpreis (Angebot)": "250000", "Kaltmiete im Monat": "900" })) {
    await feld(dialog, beschriftung).fill(wert);
  }
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/wohnobjekte\/[^/]+\/rechner/);
  const objektPfad = new URL(page.url()).pathname.replace(/\/rechner$/, "");

  // Böden fällig: 70 m² × 40–120 € → 2.800–8.400 €, Ansatz 5.600 €
  await page.goto(`${objektPfad}/zustand`);
  const boeden = page.locator('li[data-bauteil="boeden"]');
  await boeden.getByRole("button", { name: "Bearbeiten" }).click();
  await boeden.getByRole("radio", { name: "fällig", exact: true }).click();
  await boeden.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("region", { name: "Sofort fällig" })).toContainText("5.600,00 €");

  // In den Rechner übernehmen → Investition und 15-Prozent-Zeile
  await page.goto(`${objektPfad}/rechner`);
  await page.getByRole("button", { name: "Aus Sanierungsschätzung übernehmen" }).click();
  await expect(page.getByRole("region", { name: "Kosten", exact: true })).toContainText("5.600,00 €");
  const grenze = page.getByRole("region", { name: "15-Prozent-Grenze (anschaffungsnahe Kosten)" });
  await expect(grenze).toContainText("unter der Grenze");
  await expect(grenze).toContainText("Spielraum bis zur Grenze");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();

  // PDF für die Bank
  await page.getByRole("button", { name: "PDF für die Bank" }).click();
  const pdf = page.getByRole("dialog", { name: "Finanzierungsübersicht für die Bank" });
  await pdf.getByRole("button", { name: "PDF erzeugen" }).click();
  await expect(page).toHaveURL(/\/dokumente\/[^/?]+\?erzeugt=1$/);
  await expect(page.getByText(/Finanzierungsübersicht Angebot/).first()).toBeVisible();
  // Paket „schnell“: das PDF gleich öffnen
  await expect(page.getByRole("link", { name: "PDF öffnen" })).toHaveAttribute("href", /\/api\/dokumente\/[^/]+\/datei$/);

  // Besichtigung am Handy: Heizung fällig mit Foto, abschließen
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${objektPfad}/besichtigung`);
  await page.getByRole("button", { name: "Neue Besichtigung" }).first().click();
  await page.getByRole("dialog", { name: "Neue Besichtigung" }).getByRole("button", { name: "Anlegen und aufnehmen" }).click();
  await expect(page).toHaveURL(/\/besichtigungen\/[^/]+$/);
  await page.getByRole("button", { name: "Speichern und weiter" }).click();
  const heizung = page.getByRole("radiogroup", { name: "Zustand Heizung (Wärmeerzeuger)" });
  await heizung.getByRole("radio", { name: "fällig", exact: true }).click();
  await expect(heizung.getByRole("radio", { name: "fällig", exact: true })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('input[type="file"]')).toBeEnabled();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "heizung.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "heizung.png" })).toBeVisible();
  await page.getByRole("button", { name: "Abschluss", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /Heizung/ })).toBeChecked();
  await page.getByRole("button", { name: "Besichtigung abschließen" }).click();
  await expect(page).toHaveURL(/\/zustand$/);
  await expect(page.locator('li[data-bauteil="heizung"]')).toContainText("fällig");
  await expect(page.getByText("Besichtigt").first()).toBeVisible();
});
