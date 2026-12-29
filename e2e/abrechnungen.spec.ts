// Browser-Durchlauf, Gruppe „abrechnungen“: Nebenkostenabrechnung mit Mieterwechsel, Sperren nach dem Versand, Hauskosten,
// Kaution und Mietende nach der Abrechnung, Steuer-Report nach Anlage V mit „Bitte prüfen“.

import { expect, test } from "./fixtures";
import { lauf, objektName, wohnungName, wohnungPfad } from "./grundlage";
import { abrechnungsjahr2025, alsAdmin, dialogAbschicken, feld, formular, mvReiter, waehleOrt } from "./hilfen";

test("Nebenkostenabrechnung mit Mieterwechsel erstellen: Kosten übernehmen, Verteilung prüfen, PDF, versendet ins Mietkonto, neue Vorauszahlung als Stufe", async ({ page }) => {
  await alsAdmin(page);
  const haus = `Haus Nebenkosten ${lauf}`;
  const neuName = `Nina Neu${lauf}`;
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Haus anlegen" }).first().click();
  await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: haus, "Straße und Hausnummer": "Lindenweg 3", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
  const hausPfad = new URL(page.url()).pathname;

  // Mieterwechsel zum 30.06.2025
  for (const [beginn, ende, name, nk] of [["2024-01-01", "2025-06-30", `Otto Alt${lauf}`, "100"], ["2025-07-01", "", neuName, "120"]]) {
    await page.goto(`${hausPfad}?reiter=mietverhaeltnisse`);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
    const mv = formular(page, "Mietverhältnis anlegen");
    await feld(mv, "Beginn").fill(beginn);
    if (ende) await feld(mv, "Ende").fill(ende);
    await feld(mv, "Kaltmiete (€ im Monat)").fill("900");
    await feld(mv, "Nebenkosten-Vorauszahlung (€ im Monat)").fill(nk);
    await feld(mv, "Name").fill(name);
    await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mv).toBeHidden();
  }

  // Ausgabe: Gebäudeversicherung 365 € im Jahr
  await page.goto(`${hausPfad}?reiter=finanzen`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  const buchung = page.getByRole("dialog", { name: "Buchung anlegen" });
  await buchung.getByRole("radio", { name: "Ausgabe" }).check();
  await feld(buchung, "Kategorie").selectOption("VERSICHERUNG");
  await feld(buchung, "Datum").fill("2025-02-01");
  await feld(buchung, "Betrag").fill("365");
  await feld(buchung, "Beschreibung").fill("Gebäudeversicherung");
  await buchung.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(buchung).toBeHidden();

  // Erstellen am Mietverhältnis der neuen Mieterin
  await page.goto(`${hausPfad}?reiter=mietverhaeltnisse`);
  await expect(page.getByRole("tab", { name: /^Vermietung [1-9]\d*$/ })).toBeVisible();
  await page.getByRole("link", { name: neuName }).first().click();
  await expect(page).toHaveURL(/\/mietverhaeltnisse\//);
  const mvPfad = new URL(page.url()).pathname;
  await mvReiter(page, "Abrechnungen");
  await page.getByRole("button", { name: "Nebenkostenabrechnung erstellen" }).first().click();
  const erstellen = page.getByRole("dialog", { name: "Nebenkostenabrechnung erstellen" });
  await abrechnungsjahr2025(feld(erstellen, "Abrechnungsjahr"));
  await erstellen.getByRole("button", { name: "Erstellen", exact: true }).click();
  await expect(page).toHaveURL(/\/abrechnungen\/[^/]+\/nebenkosten/);
  const wegPfad = new URL(page.url()).pathname;
  await expect(page.getByText(/Otto Alt/).first()).toBeVisible();

  // Kosten: Versicherung vorgeschlagen (Kostenart 13), übernehmen
  await page.locator(`a[href*="schritt=kosten"]`).first().click();
  await expect(page.getByText("Gebäudeversicherung").first()).toBeVisible();
  await page.getByRole("button", { name: "Ausgewählte übernehmen", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Übernommen" })).toBeVisible();

  // Verteilung: 365 € × 184/365 Tage = 184,00 €
  await page.goto(`${wegPfad}?schritt=verteilung`);
  await expect(page.getByText(/So gerechnet: 365,00\s€ × 184\/365 Tage/)).toBeVisible();

  // Paket „stichtage“: Kabelgebühr nach dem 30.06.2024 – Hinweis oben und am Posten, dann aus der Umlage nehmen
  await page.goto(`${wegPfad}?schritt=kosten`);
  await page.getByRole("button", { name: "Eigenen Posten hinzufügen" }).click();
  const kabelPosten = formular(page, "Posten mit Angaben");
  await feld(kabelPosten, "Bezeichnung").fill("Kabelanschluss");
  await feld(kabelPosten, "Kostenart (§ 2 BetrKV)").selectOption("15");
  await feld(kabelPosten, "Gesamtbetrag").fill("120");
  await kabelPosten.getByRole("button", { name: "Hinzufügen", exact: true }).click();
  await expect(kabelPosten).toBeHidden();
  await page.goto(`${wegPfad}?schritt=verteilung`);
  await expect(page.getByLabel("Hinweise").getByText("Kabelanschluss: Kabel-/Breitbandgebühren sind seit dem 1. Juli 2024 nicht mehr umlagefähig", { exact: false })).toBeVisible();
  await page.getByTestId("stichtag").getByRole("button", { name: "Nicht umlagefähig", exact: true }).click();
  await page.getByRole("dialog", { name: "Posten aus der Umlage nehmen?" }).getByRole("button", { name: "Nicht umlagefähig", exact: true }).click();
  await expect(page.getByTestId("stichtag")).toHaveCount(0);
  await expect(page.getByText(/Nicht umlagefähig \(nicht im Schreiben\): Kabelanschluss/)).toBeVisible();

  // Paket „co2angaben“: Heizkosten ohne CO2-Angaben – Hinweis, „Trifft nicht zu“ mit Grund, danach Posten wieder entfernen
  await page.goto(`${wegPfad}?schritt=kosten`);
  await page.getByRole("button", { name: "Eigenen Posten hinzufügen" }).click();
  const heizPosten = formular(page, "Posten mit Angaben");
  await feld(heizPosten, "Bezeichnung").fill("Wartung Etagenheizung");
  await feld(heizPosten, "Kostenart (§ 2 BetrKV)").selectOption("4");
  await feld(heizPosten, "Gesamtbetrag").fill("90");
  await heizPosten.getByRole("button", { name: "Hinzufügen", exact: true }).click();
  await expect(heizPosten).toBeHidden();
  await page.goto(`${wegPfad}?schritt=verteilung`);
  await expect(page.getByLabel("Hinweise").getByText("Heizkosten ohne CO2-Angaben", { exact: false })).toBeVisible();
  await page.getByTestId("co2-angaben").getByRole("button", { name: "Trifft nicht zu", exact: true }).click();
  const co2Dialog = page.getByRole("dialog", { name: "CO2-Angaben treffen nicht zu?" });
  await feld(co2Dialog, "Grund").selectOption("SELBSTVERSORGER");
  await co2Dialog.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByTestId("co2-angaben")).toContainText("trifft nicht zu. Mieter kauft Gas oder Öl selbst");
  await expect(page.getByLabel("Hinweise").getByText("Heizkosten ohne CO2-Angaben", { exact: false })).toHaveCount(0);
  await page.getByRole("listitem").filter({ hasText: "Wartung Etagenheizung" }).getByRole("button", { name: "Entfernen", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entfernen", exact: true }).click();
  await expect(page.getByText("Wartung Etagenheizung")).toHaveCount(0);

  // Ergebnis: neue Vorauszahlung übernehmen, PDF erzeugen, versenden
  await page.goto(`${wegPfad}?schritt=ergebnis`);
  await page.getByRole("button", { name: "Als neue Vorauszahlung übernehmen" }).click();
  await page.getByRole("dialog", { name: "Neue Vorauszahlung als Mietstufe" }).getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(page.getByText(/^ab \d\d\.\d\d\.\d{4}: /)).toBeVisible();
  await page.getByRole("button", { name: "Schreiben erzeugen (PDF)" }).click();
  const pdf = page.getByRole("dialog", { name: "Schreiben an den Mieter erzeugen" });
  await pdf.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(pdf).toBeHidden();
  await expect(page.locator('a[href^="/api/dokumente/"]').filter({ hasText: "Betriebskostenabrechnung 01.07. bis 31.12.2025" })).toBeVisible();
  await page.getByRole("button", { name: "Als versendet markieren" }).click();
  await page.getByRole("dialog", { name: "Abrechnung versendet?" }).getByRole("button", { name: "Versendet", exact: true }).click();
  await expect(page.getByText("Die Abrechnung ist versendet. Zum Ändern zuerst „Status ändern“ auf Entwurf", { exact: false }).first()).toBeVisible();

  // Mietkonto zeigt das Ergebnis, Mietverlauf die Stufe „Betriebskosten“
  await page.goto(`${mvPfad}?reiter=geld`);
  await expect(page.getByText(/Nebenkostenabrechnung 2025/).first()).toBeVisible();
  await expect(page.getByText("Betriebskosten", { exact: true }).first()).toBeVisible();
});

test.describe("Kette: Steuer-Report der Wohnung", () => {
  test.describe.configure({ mode: "serial" });

  test("Bitte prüfen gebündelt: vermietete Einheiten ohne Abschreibung in einer Zeile mit Links; Stellplatz bewusst ohne, Vermerk an der Einheit, Reihe setzt ihn zurück", async ({ page }) => {
    await alsAdmin(page);
    // Zweite vermietete Einheit ohne Abschreibung im eigenen Objekt (die Wohnung hat hier noch keine Reihe)
    const sp = `SP ${lauf}`;
    const spBereich = `${objektName} · ${sp}`;
    await page.goto(wohnungPfad);
    await page.getByRole("link", { name: objektName, exact: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: objektName, exact: true })).toBeVisible();
    await page.getByRole("link", { name: /^Einheiten \d/ }).click();
    await page.getByRole("link", { name: "Einheit anlegen" }).click();
    const einheit = formular(page, "Einheit anlegen");
    await feld(einheit, "Art").selectOption("STELLPLATZ");
    await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: sp }, "Anlegen");
    await expect(einheit).toBeHidden();
    await page.getByRole("link", { name: sp, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: sp, exact: true })).toBeVisible();
    const spPfad = new URL(page.url()).pathname;
    const spId = spPfad.split("/").pop() as string;
    await page.goto(`${spPfad}?reiter=mietverhaeltnisse`);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
    const mv = formular(page, "Mietverhältnis anlegen");
    await feld(mv, "Beginn").fill("2025-01-01");
    await feld(mv, "Kaltmiete (€ im Monat)").fill("60");
    await feld(mv, "Name").fill(`Sam Stellplatz${lauf}`);
    await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mv).toBeHidden();

    // Report 2025: eine gebündelte Zeile mit Fundstelle einmal; aufgeklappt beide Einheiten als Links zum Abschnitt
    await page.goto("/finanzen?reiter=report&rjahr=2025");
    const pruefen = page.getByTestId("bitte-pruefen");
    await expect(pruefen.getByRole("heading", { name: /^Bitte prüfen \(\d+ (Fall|Fälle)\)$/ })).toBeVisible();
    const gruppe = pruefen.locator('li[data-art="afaFehlt"][data-gruppe]');
    await expect(gruppe.locator(":scope > p").first()).toContainText(/\d+ vermietete Einheiten ohne Abschreibung: Vermietet, aber keine Abschreibung erfasst/);
    await expect(gruppe.locator(":scope > p").first()).toContainText("(§ 9 Abs. 1 Satz 3 Nr. 7, § 7 Abs. 4 EStG)");
    await gruppe.locator("summary").click();
    const spEintrag = gruppe.locator("li").filter({ hasText: spBereich });
    await expect(spEintrag.locator(`a[href="${spPfad}?reiter=finanzen#abschreibung-${spId}"]`)).toHaveText(spBereich);
    const weId = wohnungPfad.split("/").pop() as string;
    await expect(gruppe.locator(`a[href="${wohnungPfad}?reiter=finanzen#abschreibung-${weId}"]`)).toBeVisible();

    // „Bewusst ohne“ direkt im Report (kurze Rückfrage mit Grund)
    await spEintrag.getByRole("button", { name: "Bewusst ohne" }).click();
    const rueckfrage = await dialogAbschicken(page, `${spBereich}: bewusst ohne Abschreibung?`, { "Grund (optional)": "Stellplatz ohne Gebäudeanteil" }, "Bewusst ohne");
    await expect(rueckfrage).toBeHidden();
    await page.reload();
    await expect(pruefen.locator('li[data-art="afaFehlt"]').filter({ hasText: spBereich })).toHaveCount(0);
    await expect(pruefen.locator('li[data-art="afaFehlt"]').filter({ hasText: `${objektName} · ${wohnungName}` }).first()).toBeAttached();

    // Vermerk an der Einheit; zurücknehmen und über den Haken am Abschnitt wieder setzen
    await page.goto(`${spPfad}?reiter=finanzen`);
    const vermerk = page.getByTestId("ohne-abschreibung-vermerk");
    await expect(vermerk).toContainText("Bewusst ohne Abschreibung – Stellplatz ohne Gebäudeanteil");
    await vermerk.getByRole("button", { name: "Vermerk ändern" }).click();
    const aendern = page.getByRole("dialog", { name: "Bewusst ohne Abschreibung" });
    await aendern.getByRole("checkbox", { name: "Bewusst ohne Abschreibung" }).uncheck();
    await aendern.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(aendern).toBeHidden();
    await expect(vermerk).toHaveCount(0);
    await page.getByRole("button", { name: "Bewusst ohne Abschreibung" }).click();
    await aendern.getByRole("checkbox", { name: "Bewusst ohne Abschreibung" }).check();
    await feld(aendern, "Grund (optional)").fill("Garage, voll abgeschrieben");
    await aendern.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(aendern).toBeHidden();
    await expect(vermerk).toContainText("Garage, voll abgeschrieben");

    // Eine Reihe an der Einheit setzt den Vermerk zurück (mit Hinweis im Dialog)
    await page.getByRole("button", { name: "Abschreibung anlegen" }).first().click();
    const afa = page.getByRole("dialog", { name: "Abschreibung anlegen" });
    await expect(afa).toContainText(`Der Vermerk „Bewusst ohne Abschreibung“ an „${sp}“ wird dabei zurückgesetzt.`);
    await dialogAbschicken(page, "Abschreibung anlegen", { "Bemessungsgrundlage (€)": "5.000", Beginn: "2025-01-01" }, "Anlegen");
    await expect(afa).toBeHidden();
    await expect(vermerk).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Bewusst ohne Abschreibung" })).toHaveCount(0);
  });

  test("Steuer-Report nach Anlage V: Abschreibung anlegen, Instandhaltung auf drei Jahre verteilen, Zuführung zur Rücklage eintragen; Rubriken, Hausgeld ohne Rücklage, Drittel, Bitte prüfen", async ({ page }) => {
    await alsAdmin(page);
    const bereich = `${objektName} · ${wohnungName}`;
    await page.goto(`${wohnungPfad}?reiter=finanzen`);
    await page.getByRole("button", { name: "Abschreibung anlegen" }).first().click();
    const afa = await dialogAbschicken(
      page,
      "Abschreibung anlegen",
      { Bezeichnung: `Kauf ${lauf}`, "Bemessungsgrundlage (€)": "200.000", "Satz in %": "2", Beginn: "2025-03-01" },
      "Anlegen",
    );
    await expect(afa).toBeHidden();
    await expect(page.getByRole("row").filter({ hasText: `Kauf ${lauf}` })).toContainText(/4\.000,00\s€/);

    const buche = async (kategorie: string, betrag: string, datum: string, beschreibung: string, verteilen?: string) => {
      await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
      const dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
      await dialog.getByRole("radio", { name: "Ausgabe" }).check();
      await feld(dialog, "Kategorie").selectOption({ label: kategorie });
      await feld(dialog, "Betrag").fill(betrag);
      await feld(dialog, "Datum").fill(datum);
      await feld(dialog, "Beschreibung").fill(beschreibung);
      if (verteilen) await feld(dialog, "Steuerlich verteilen (§ 82b EStDV)").selectOption({ label: verteilen });
      await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
      await expect(dialog).toBeHidden();
    };
    await buche("Hausgeld", "3600", "2025-06-01", `Hausgeld ${lauf}`);
    await buche("Instandhaltung", "9000", "2025-08-01", `Fenster ${lauf}`, "auf 3 Jahre");
    await expect(page.getByRole("row").filter({ hasText: `Fenster ${lauf}` }).getByText("verteilt auf 3 Jahre").filter({ visible: true })).toBeVisible();

    // Ohne Hausgeld-Abrechnung: „Bitte prüfen“ nennt die Einheit (vollständige Liste, nach Namen gefiltert)
    await page.goto("/finanzen?reiter=report&rjahr=2025");
    const pruefen = page.getByTestId("bitte-pruefen");
    await expect(pruefen.locator('li[data-art="ruecklageUnbekannt"]').filter({ hasText: bereich })).toContainText("Rücklagenanteil unbekannt");

    // Zuführung laut Hausgeld-Abrechnung 2025 eintragen
    await page.goto("/abrechnungen");
    await page.getByRole("link", { name: "Abrechnung anlegen" }).first().click();
    const ab = formular(page, "Abrechnung anlegen");
    await waehleOrt(ab, "Einheit", { objekt: objektName, einheit: wohnungName });
    await feld(ab, "Art").selectOption("HAUSGELD");
    await feld(ab, "Jahr").fill("2025");
    await feld(ab, "Zuführung zur Erhaltungsrücklage (€)").fill("600");
    await ab.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(ab).toBeHidden();

    await page.goto("/finanzen?reiter=report&rjahr=2025");
    await expect(page.getByText("Gliederung in Anlehnung an die Anlage V").first()).toBeVisible();
    await expect(page.getByTestId("bitte-pruefen").locator('li[data-art="ruecklageUnbekannt"]').filter({ hasText: bereich })).toHaveCount(0);
    const karte = page.getByTestId("gliederung-bereich").filter({ has: page.getByRole("heading", { name: bereich, exact: true }) });
    // Paket „auswertungen“: Einheiten sind zugeklappt
    await karte.locator("summary").first().click();
    // AfA ab März: 200.000 € × 2 % × 10/12
    const afaRubrik = karte.getByTestId("rubrik-AFA");
    await expect(afaRubrik).toContainText(/3\.333,33\s€/);
    await afaRubrik.locator("summary").click();
    await expect(afaRubrik).toContainText("So gerechnet: 200.000,00");
    // Hausgeld ohne Rücklage: 3.600 € − 600 €
    const laufend = karte.getByTestId("rubrik-LAUFENDE_KOSTEN");
    await expect(laufend).toContainText(/3\.000,00\s€/);
    await laufend.locator("summary").click();
    await expect(laufend).toContainText("abzüglich Zuführung zur Erhaltungsrücklage");
    // Verteilte Instandhaltung: im Jahr der Zahlung ein Drittel
    const erhaltung = karte.getByTestId("rubrik-ERHALTUNG");
    await erhaltung.locator("summary").click();
    await expect(erhaltung.getByTestId("gliederung-posten").filter({ hasText: `Fenster ${lauf}` })).toContainText(/3\.000,00\s€/);
    await expect(erhaltung).toContainText("Teil 1 von 3");
  });
});

test.describe("Kette: Versendete Abrechnung", () => {
  test.describe.configure({ mode: "serial" });
  // Paket „sperre“: Eine Buchung, aus der ein Posten einer versendeten Nebenkostenabrechnung stammt, lässt sich nicht
  // löschen (Schloss mit Grund statt Papierkorb) und nicht im Betrag ändern (Meldung mit Grund und Weg).
  let sperrHausPfad = "";
  let sperrAbrechnungPfad = "";

  test("Buchung in versendeter Abrechnung: Löschen erklärt und abgelehnt", async ({ page }) => {
    await alsAdmin(page);
    const haus = `Haus Sperre ${lauf}`;
    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: "Haus anlegen" }).first().click();
    await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: haus, "Straße und Hausnummer": "Sperrweg 1", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
    const hausPfad = new URL(page.url()).pathname;
    sperrHausPfad = hausPfad;
    const mieterin = `Sina Sperre${lauf}`;
    await page.goto(`${hausPfad}?reiter=mietverhaeltnisse`);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
    const mv = formular(page, "Mietverhältnis anlegen");
    await feld(mv, "Beginn").fill("2024-01-01");
    await feld(mv, "Kaltmiete (€ im Monat)").fill("900");
    await feld(mv, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("100");
    await feld(mv, "Name").fill(mieterin);
    await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mv).toBeHidden();

    await page.goto(`${hausPfad}?reiter=finanzen`);
    await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
    const buchung = page.getByRole("dialog", { name: "Buchung anlegen" });
    await buchung.getByRole("radio", { name: "Ausgabe" }).check();
    await feld(buchung, "Kategorie").selectOption("VERSICHERUNG");
    await feld(buchung, "Datum").fill("2025-02-01");
    await feld(buchung, "Betrag").fill("365");
    await feld(buchung, "Beschreibung").fill("Gebäudeversicherung");
    await buchung.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(buchung).toBeHidden();
    // vor dem Versand: Löschen wird normal angeboten
    await expect(page.getByRole("button", { name: "Versicherung vom 01.02.2025 löschen", exact: true })).toBeVisible();

    await page.goto(`${hausPfad}?reiter=mietverhaeltnisse`);
    await page.getByRole("link", { name: mieterin }).first().click();
    await mvReiter(page, "Abrechnungen");
    await page.getByRole("button", { name: "Nebenkostenabrechnung erstellen" }).first().click();
    const erstellen = page.getByRole("dialog", { name: "Nebenkostenabrechnung erstellen" });
    await abrechnungsjahr2025(feld(erstellen, "Abrechnungsjahr"));
    await erstellen.getByRole("button", { name: "Erstellen", exact: true }).click();
    await expect(page).toHaveURL(/\/abrechnungen\/[^/]+\/nebenkosten/);
    const wegPfad = new URL(page.url()).pathname;
    sperrAbrechnungPfad = wegPfad.replace(/\/nebenkosten$/, "");
    await page.goto(`${wegPfad}?schritt=kosten`);
    await page.getByRole("button", { name: "Ausgewählte übernehmen", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Übernommen" })).toBeVisible();
    await page.goto(`${wegPfad}?schritt=ergebnis`);
    await page.getByRole("button", { name: "Als versendet markieren" }).click();
    await page.getByRole("dialog", { name: "Abrechnung versendet?" }).getByRole("button", { name: "Versendet", exact: true }).click();
    await expect(page.getByText("Die Abrechnung ist versendet. Zum Ändern zuerst „Status ändern“ auf Entwurf", { exact: false }).first()).toBeVisible();

    // Liste: Schloss statt Papierkorb, Dialog nennt Grund und Weg
    await page.goto(`${hausPfad}?reiter=finanzen`);
    await expect(page.getByRole("button", { name: "Versicherung vom 01.02.2025 löschen", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Versicherung vom 01.02.2025 löschen – gesperrt" }).click();
    const gesperrt = page.getByRole("dialog", { name: "Buchung lässt sich nicht löschen" });
    await expect(gesperrt.getByText(`Diese Buchung steht in der versendeten Nebenkostenabrechnung 2025 für ${mieterin}`, { exact: false })).toBeVisible();
    await expect(gesperrt.getByText("erst die Abrechnung auf „Entwurf“ zurücksetzen", { exact: false })).toBeVisible();
    await expect(gesperrt.locator('a[href^="/abrechnungen/"]')).toBeVisible();
    await gesperrt.getByRole("button", { name: "Verstanden", exact: true }).click();
    await expect(gesperrt).toBeHidden();

    // Bearbeiten: gebundene Felder von Anfang an ausgegraut, mit Grund (Paket „sperre2“)
    await page.getByRole("button", { name: "Versicherung vom 01.02.2025 bearbeiten" }).click();
    const bearbeiten = page.getByRole("dialog", { name: "Buchung bearbeiten" });
    await expect(bearbeiten.locator("[data-sperre-grund]")).toContainText("Diese Buchung steht in der versendeten Nebenkostenabrechnung 2025");
    for (const name of ["Kategorie", "Betrag", "Datum", "Mietverhältnis"]) await expect(feld(bearbeiten, name)).toBeDisabled();
    await expect(bearbeiten.getByRole("radio", { name: "Ausgabe" })).toBeDisabled();
    await expect(bearbeiten.getByRole("checkbox", { name: /^Steuerrelevant/ })).toBeDisabled();
    await feld(bearbeiten, "Beschreibung").fill("Gebäudeversicherung laut Police");
    await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(bearbeiten).toBeHidden();
    const zeile = page.getByRole("row").filter({ hasText: "Gebäudeversicherung laut Police" });
    await expect(zeile).toContainText(/365,00/);
  });

  // Paket „sperre2“: Die versendete Abrechnung selbst ist fest (Hinweis, Knöpfe mit Schloss, Notiz frei); zurück auf Entwurf
  // ist sie bearbeitbar, und die Rückfrage beim Löschen der Buchung nennt den Posten, der seine Herkunft verliert.
  test("Versendete Abrechnung ist fest; zurück auf Entwurf wieder bearbeitbar", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(sperrAbrechnungPfad);
    await expect(page.getByRole("status").filter({ hasText: "Die Abrechnung ist versendet. Zum Ändern zuerst „Status ändern“ auf Entwurf" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Bearbeiten", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Löschen – gesperrt" })).toBeVisible();
    await page.getByRole("button", { name: "Bearbeiten – gesperrt" }).click();
    const grund = page.getByRole("dialog", { name: "Abrechnung lässt sich nicht bearbeiten" });
    await expect(grund.locator("[data-sperre-grund]")).toContainText("das Ergebnis verschwindet dann aus dem Mietkonto");
    await grund.getByRole("button", { name: "Verstanden", exact: true }).click();
    await page.getByRole("button", { name: "Notiz ändern" }).click();
    await dialogAbschicken(page, "Notiz ändern", { Notiz: `Per Post ${lauf}` }, "Speichern");
    await expect(page.getByText(`Per Post ${lauf}`).first()).toBeVisible();

    await page.getByRole("button", { name: "Status ändern" }).click();
    const status = page.getByRole("dialog", { name: "Status ändern" });
    await expect(status.getByText("ihr Ergebnis steht nicht mehr im Mietkonto", { exact: false })).toBeVisible();
    await feld(status, "Status").selectOption("ENTWURF");
    await status.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(status).toBeHidden();
    await page.getByRole("link", { name: "Bearbeiten", exact: true }).click();
    const bearbeiten = formular(page, "Abrechnung bearbeiten");
    await expect(bearbeiten.getByRole("button", { name: "Posten hinzufügen" })).toBeVisible();
    await bearbeiten.getByRole("button", { name: "Abbrechen", exact: true }).click();

    await page.goto(`${sperrHausPfad}?reiter=finanzen`);
    await page.getByRole("button", { name: "Versicherung vom 01.02.2025 löschen", exact: true }).click();
    const loeschen = page.getByRole("dialog", { name: "Buchung löschen?" });
    await expect(loeschen.getByText(/Daraus stammt der Posten „[^“]+“ der Nebenkostenabrechnung 2025 \(Entwurf\)/)).toBeVisible();
    await loeschen.getByRole("button", { name: "Abbrechen", exact: true }).click();
  });

  // Paket „sperre3“: Erfasste Grundsteuer, die als Posten in einer versendeten Abrechnung steckt, ist fest (Schloss, ausgegraute
  // Felder); Aktenzeichen bleibt frei. Baut auf dem Haus der Blöcke „sperre“ auf (Abrechnung steht dort auf Entwurf).
  test("Grundsteuer in versendeter Abrechnung: Löschen erklärt, Jahr und Betrag ausgegraut, Aktenzeichen frei", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${sperrHausPfad}?reiter=finanzen`);
    await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
    await expect(await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: "2025", Jahresbetrag: "300" }, "Anlegen")).toBeHidden();
    await expect(page.getByRole("button", { name: "Grundsteuer 2025 Haus löschen", exact: true })).toBeVisible();
    await page.goto(sperrAbrechnungPfad);
    await page.getByRole("button", { name: "Als Posten übernehmen" }).click();
    const uebernehmen = page.getByRole("dialog", { name: "Grundsteuer als Posten übernehmen?" });
    await uebernehmen.getByRole("button", { name: "Übernehmen", exact: true }).click();
    await expect(uebernehmen).toBeHidden();
    await page.getByRole("button", { name: "Status ändern" }).click();
    const status = page.getByRole("dialog", { name: "Status ändern" });
    await feld(status, "Status").selectOption("VERSENDET");
    await status.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(status).toBeHidden();

    await page.goto(`${sperrHausPfad}?reiter=finanzen`);
    await expect(page.getByRole("button", { name: "Grundsteuer 2025 Haus löschen", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Grundsteuer 2025 Haus löschen – gesperrt" }).click();
    const gesperrt = page.getByRole("dialog", { name: "Grundsteuer lässt sich nicht löschen" });
    await expect(gesperrt.locator("[data-sperre-grund]")).toContainText("Die Grundsteuer 2025 steht fest: Auf ihr beruht die versendete Nebenkostenabrechnung 2025");
    await gesperrt.getByRole("button", { name: "Verstanden", exact: true }).click();
    await page.getByRole("button", { name: "Grundsteuer 2025 Haus bearbeiten" }).click();
    const bearbeiten = page.getByRole("dialog", { name: "Grundsteuer bearbeiten" });
    await expect(bearbeiten.locator("[data-sperre-grund]")).toContainText("Aktenzeichen und Notiz bleiben bearbeitbar");
    await expect(feld(bearbeiten, "Jahr")).toBeDisabled();
    await expect(feld(bearbeiten, "Jahresbetrag")).toBeDisabled();
    await feld(bearbeiten, "Aktenzeichen").fill(`AZ ${lauf}`);
    await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(bearbeiten).toBeHidden();
    await expect(page.getByText(`AZ ${lauf}`).filter({ visible: true }).first()).toBeVisible();
  });
});

test.describe("Kette: Hauskosten", () => {
  test.describe.configure({ mode: "serial" });

  // Paket „sperre3“: Hauskosten eines Hauses ohne WEG – Abrechnung EG versendet, danach ein neuer Posten: Der abgerechnete
  // Posten ist fest, der neue geht nur in die Abrechnung OG ein (halber Betrag), die andere Hälfte bleibt beim Vermieter.
  test("Hauskosten nach dem Versand: neuer Posten erlaubt, abgerechneter fest; der andere Mieter trägt nur seinen Anteil", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
    await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
    const objekt = `Mehrhaus ${lauf}`;
    await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: objekt, "Straße und Hausnummer": "Hausweg 4", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: objekt, exact: true })).toBeVisible();
    const objektPfad = new URL(page.url()).pathname;
    for (const [einheit, mieter] of [["EG", `Eva Erd${lauf}`], ["OG", `Otto Ober${lauf}`]]) {
      await page.goto(`${objektPfad}?reiter=einheiten`);
      await page.getByRole("link", { name: "Einheit anlegen" }).first().click();
      await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit, "Wohnfläche (m²)": "80" }, "Anlegen")).toBeHidden();
      await page.getByRole("link", { name: einheit, exact: true }).first().click();
      await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
      await page.goto(`${new URL(page.url()).pathname}?reiter=mietverhaeltnisse`);
      await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
      await expect(await dialogAbschicken(page, "Mietverhältnis anlegen", { Beginn: "2024-01-01", "Kaltmiete (€ im Monat)": "800", Name: mieter }, "Anlegen")).toBeHidden();
    }

    await page.goto(`${objektPfad}/hauskosten`);
    await page.getByRole("button", { name: "Hauskosten anlegen" }).first().click();
    await dialogAbschicken(page, "Hauskosten für ein Jahr anlegen", { Jahr: "2025" }, "Anlegen");
    await expect(page).toHaveURL(/jahr=2025/);
    const posten = async (bezeichnung: string, kostenart: string, betrag: string) => {
      await page.getByRole("button", { name: "Posten hinzufügen" }).click();
      const dialog = page.getByRole("dialog", { name: "Posten der Hauskosten" });
      await feld(dialog, "Kostenart (§ 2 BetrKV)").selectOption(kostenart);
      if (kostenart === "17") {
        await expect(dialog.getByText("bleibt beim Vermieter, statt die übrigen Mieter zu belasten", { exact: false })).toBeVisible();
        // Pakete „kaution2“ und „nacharbeit3“: die schon abgerechnete Einheit ist angekreuzt; ohne Haken fragt der Dialog nach
        const eg = dialog.getByRole("checkbox", { name: /^beteiligt: EG/ });
        await expect(eg).toBeChecked();
        await eg.uncheck();
        await expect(feld(dialog, "Begründung der Ausnahme")).toBeVisible();
        await eg.check();
        await expect(feld(dialog, "Begründung der Ausnahme")).toHaveCount(0);
      }
      await dialogAbschicken(page, "Posten der Hauskosten", { Bezeichnung: bezeichnung, "Betrag des ganzen Hauses": betrag }, "Hinzufügen");
      await expect(dialog).toBeHidden();
    };
    const erzeugen = async () => {
      await page.getByRole("button", { name: "Abrechnungen erzeugen bzw. aktualisieren" }).click();
      const dialog = page.getByRole("dialog", { name: "Abrechnungen erzeugen?" });
      await dialog.getByRole("button", { name: "Erzeugen", exact: true }).click();
      await expect(dialog).toBeHidden();
    };
    await posten("Versicherung", "13", "480");
    await erzeugen();
    const zeile = (einheit: string) => page.getByRole("row").filter({ has: page.getByRole("cell", { name: einheit, exact: true }) });
    const link = async (einheit: string) => (await zeile(einheit).getByRole("link").getAttribute("href"))!.split("?")[0];
    const [eg, og] = [await link("EG"), await link("OG")];
    await page.goto(`${eg}?schritt=ergebnis`);
    await page.getByRole("button", { name: "Als versendet markieren" }).click();
    await page.getByRole("dialog", { name: "Abrechnung versendet?" }).getByRole("button", { name: "Versendet", exact: true }).click();
    await expect(page.getByText("Die Abrechnung ist versendet.", { exact: false }).first()).toBeVisible();

    await page.goto(`${objektPfad}/hauskosten?jahr=2025`);
    await expect(page.getByText(`Die Abrechnung für Eva Erd${lauf} ist schon versendet.`, { exact: false }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Hauskosten löschen – gesperrt" })).toBeVisible();
    await posten("Winterdienst", "17", "100");
    await page.locator("summary").filter({ hasText: "Versicherung" }).click();
    await page.getByRole("button", { name: "Posten ändern – gesperrt" }).click();
    const fest = page.getByRole("dialog", { name: "Posten lässt sich nicht ändern" });
    await expect(fest.locator("[data-sperre-grund]")).toContainText("Der Posten „Versicherung“ steht fest");
    await fest.getByRole("button", { name: "Verstanden", exact: true }).click();
    await page.locator("summary").filter({ hasText: "Winterdienst" }).click();
    await expect(page.getByRole("button", { name: "Posten ändern", exact: true })).toBeVisible();
    await erzeugen();
    await expect(zeile("EG").getByText("weicht ab")).toBeVisible();
    await expect(zeile("OG").getByText("weicht ab")).toHaveCount(0);
    await page.goto(`${og}?schritt=ergebnis`);
    await expect(page.getByText(/290,00\s€/).first()).toBeVisible();
    await page.goto(`${eg}?schritt=ergebnis`);
    await expect(page.getByText(/240,00\s€/).first()).toBeVisible();
  });

  // Paket „nacharbeit3“: am Haus aus „Hauskosten nach dem Versand“ (EG versendet, OG im Entwurf)
  test("Hauskosten: abgerechnete Einheit nur mit Begründung ausnehmen, ebenso 0 € bei „direkt“; die Begründung steht beim Posten", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: `Mehrhaus ${lauf}` }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: `Mehrhaus ${lauf}` })).toBeVisible();
    await page.goto(`${new URL(page.url()).pathname}/hauskosten?jahr=2025`);

    await page.getByRole("button", { name: "Posten hinzufügen" }).click();
    const neu = page.getByRole("dialog", { name: "Posten der Hauskosten" });
    await feld(neu, "Bezeichnung").fill("Aufzug");
    await feld(neu, "Kostenart (§ 2 BetrKV)").selectOption("7");
    await feld(neu, "Betrag des ganzen Hauses").fill("60");
    await neu.getByRole("checkbox", { name: /^beteiligt: EG/ }).uncheck();
    await neu.getByRole("button", { name: "Hinzufügen", exact: true }).click();
    await expect(neu.getByRole("alert").filter({ hasText: "„EG“ lässt sich beim Posten „Aufzug“ nicht ausnehmen" })).toBeVisible();
    await feld(neu, "Begründung der Ausnahme").fill("kurz");
    await neu.getByRole("button", { name: "Hinzufügen", exact: true }).click();
    await expect(neu.getByText(/mindestens 10 Zeichen/)).toBeVisible();
    await feld(neu, "Begründung der Ausnahme").fill("Aufzug nur für das OG");
    await neu.getByRole("button", { name: "Hinzufügen", exact: true }).click();
    await expect(neu).toBeHidden();
    const aufzug = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Aufzug" }) });
    await expect(aufzug.locator("summary")).toContainText("Ausnahme mit Begründung");
    await aufzug.locator("summary").click();
    await expect(aufzug.locator("[data-ausnahme]")).toHaveText("Ohne Anteil: EG – Aufzug nur für das OG");

    // Schlüssel „direkt“: 0 € für EG ist dasselbe; mit einem Betrag entfällt die Frage und die Begründung
    await aufzug.getByRole("button", { name: "Posten ändern", exact: true }).click();
    const aendern = page.getByRole("dialog", { name: "Posten ändern" });
    await expect(feld(aendern, "Begründung der Ausnahme")).toHaveValue("Aufzug nur für das OG");
    await aendern.getByRole("checkbox", { name: /^beteiligt: EG/ }).check();
    await expect(feld(aendern, "Begründung der Ausnahme")).toHaveCount(0);
    await feld(aendern, "Schlüssel").selectOption("DIREKT");
    await feld(aendern, "Betrag EG").fill("0");
    await feld(aendern, "Betrag OG").fill("60");
    await expect(feld(aendern, "Begründung der Ausnahme")).toBeVisible();
    // Paket „kuendigung“: ein Kleinstbetrag unter 1,00 € zählt genauso
    await feld(aendern, "Betrag EG").fill("0,50");
    await expect(feld(aendern, "Begründung der Ausnahme")).toBeVisible();
    await feld(aendern, "Betrag EG").fill("20");
    await feld(aendern, "Betrag OG").fill("40");
    await expect(feld(aendern, "Begründung der Ausnahme")).toHaveCount(0);
    await aendern.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(aendern).toBeHidden();
    await expect(aufzug.locator("summary")).not.toContainText("Ausnahme mit Begründung");
  });
});

test.describe("Kette: Kaution und Mietende nach der Abrechnung", () => {
  test.describe.configure({ mode: "serial" });
  // Paket „kaution2“: eigenes Haus mit einem beendeten (Kaution nie erfasst) und einem laufenden Mietverhältnis.
  const kaution2 = { pfadHaus: "", abrechnung: "", alt: `Karl Alt${lauf}`, neu: `Nora Neu${lauf}` };

  test("Kaution eines beendeten Mietverhältnisses als erledigt markieren und zurücknehmen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnobjekte/neu?art=haus");
    await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: `Haus Kaution ${lauf}`, "Straße und Hausnummer": "Kautionsweg 2", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
    kaution2.pfadHaus = new URL(page.url()).pathname;
    for (const [name, beginn, ende] of [[kaution2.alt, "2023-01-01", "2023-12-31"], [kaution2.neu, "2024-01-01", ""]]) {
      await page.goto(`${kaution2.pfadHaus}?reiter=mietverhaeltnisse`);
      await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
      const mv = formular(page, "Mietverhältnis anlegen");
      await feld(mv, "Beginn").fill(beginn);
      if (ende) await feld(mv, "Ende").fill(ende);
      await feld(mv, "Kaltmiete (€ im Monat)").fill("900");
      await feld(mv, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("100");
      await feld(mv, "Kaution (€)").fill("1800");
      await feld(mv, "Name").fill(name);
      await mv.getByRole("radio", { name: /^ab Mietbeginn/ }).check();
      await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
      await expect(mv).toBeHidden();
    }
    await page.getByRole("link", { name: kaution2.alt }).first().click();
    await mvReiter(page, "Geld");
    const bereich = page.getByRole("region", { name: /^Kaution/ });
    await expect(bereich.getByText("die Kaution ist noch nicht abgerechnet", { exact: false })).toBeVisible();
    await bereich.getByRole("button", { name: "Als erledigt markieren" }).click();
    const dialog = page.getByRole("dialog", { name: "Kaution als erledigt markieren" });
    await dialog.getByRole("button", { name: "Markieren", exact: true }).click();
    await expect(feld(dialog, "Begründung")).toHaveAttribute("aria-invalid", "true");
    await feld(dialog, "Begründung").fill("bar zurückgegeben");
    await dialog.getByRole("button", { name: "Markieren", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(bereich.getByRole("heading", { name: /als erledigt markiert/ })).toBeVisible();
    await expect(bereich.getByRole("list", { name: "Kautionsbewegungen" })).toContainText("bar zurückgegeben");
    await expect(bereich.getByText("noch nicht abgerechnet", { exact: false })).toHaveCount(0);

    await bereich.getByRole("button", { name: "Markierung zurücknehmen" }).click();
    await page.getByRole("dialog", { name: "Markierung „erledigt“ zurücknehmen?" }).getByRole("button", { name: "Zurücknehmen", exact: true }).click();
    await expect(bereich.getByText("die Kaution ist noch nicht abgerechnet", { exact: false })).toBeVisible();
  });

  test("Mietende ändern fragt bei versendeter Abrechnung nach; nachgetragene Vorauszahlung gibt einen Hinweis", async ({ page }) => {
    await alsAdmin(page);
    const vorauszahlung = async (datum: string) => {
      await page.goto(`${kaution2.pfadHaus}?reiter=finanzen`);
      await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
      const b = page.getByRole("dialog", { name: "Buchung anlegen" });
      await b.getByRole("radio", { name: "Einnahme" }).check();
      await feld(b, "Kategorie").selectOption("NEBENKOSTEN_VORAUSZAHLUNG");
      await feld(b, "Datum").fill(datum);
      await feld(b, "Betrag").fill("100");
      const mieter = feld(b, "Mietverhältnis");
      await mieter.selectOption({ label: (await mieter.locator("option").filter({ hasText: kaution2.neu }).first().textContent())! });
      await b.getByRole("button", { name: "Anlegen", exact: true }).click();
      await expect(b).toBeHidden();
    };
    await vorauszahlung("2025-05-03");
    await vorauszahlung("2025-10-03");
    await page.goto(`${kaution2.pfadHaus}?reiter=mietverhaeltnisse`);
    await page.getByRole("link", { name: kaution2.neu }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(kaution2.neu) })).toBeVisible();
    const mvPfad = new URL(page.url()).pathname;
    await mvReiter(page, "Abrechnungen");
    await page.getByRole("button", { name: "Nebenkostenabrechnung erstellen" }).first().click();
    await dialogAbschicken(page, "Nebenkostenabrechnung erstellen", { Abrechnungsjahr: "2025" }, "Erstellen");
    await expect(page).toHaveURL(/\/abrechnungen\/[^/]+\/nebenkosten/);
    const weg = new URL(page.url()).pathname;
    kaution2.abrechnung = weg.replace(/\/nebenkosten$/, "");
    // Ohne Kosten: gelber Kasten mit Folge und Knopf, „Weiter“ durch die Schritte, Rückfrage vor PDF und Versand
    const hinweise = page.getByLabel("Hinweise");
    await expect(hinweise).toContainText(/0,00\s€ Kosten angesetzt\. Der Mieter bekäme alle Vorauszahlungen zurück: Guthaben 200,00\s€/);
    await hinweise.getByRole("link", { name: "Kosten eintragen" }).click();
    await expect(page.getByText("Schritt 2 von 5")).toBeVisible();
    for (const [name, nr] of [["Weiter: Verteilung prüfen", 3], ["Weiter: Vorauszahlungen prüfen", 4], ["Weiter: Ergebnis und Schreiben", 5]] as const) {
      await page.getByRole("link", { name }).click();
      await expect(page.getByText(`Schritt ${nr} von 5`)).toBeVisible();
    }
    await expect(page.getByRole("link", { name: /^Weiter:/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Schreiben erzeugen (PDF)" }).click();
    const schreiben = page.getByRole("dialog", { name: "Schreiben an den Mieter erzeugen" });
    await schreiben.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(schreiben.getByText("oder ausdrücklich bestätigen", { exact: false }).first()).toBeVisible();
    await schreiben.getByRole("button", { name: "Abbrechen", exact: true }).click();
    await page.getByRole("button", { name: "Als versendet markieren" }).click();
    const versand = page.getByRole("dialog", { name: "Abrechnung versendet?" });
    await expect(versand.getByText(/Guthaben 200,00\s€/).first()).toBeVisible();
    await versand.getByRole("button", { name: "Versendet", exact: true }).click();
    await expect(versand.getByText("oder ausdrücklich bestätigen", { exact: false }).first()).toBeVisible();
    await versand.getByRole("checkbox", { name: /ohne Kosten abrechnen/ }).check();
    await versand.getByRole("button", { name: "Versendet", exact: true }).click();
    await expect(page.getByText("Die Abrechnung ist versendet.", { exact: false }).first()).toBeVisible();

    await page.goto(mvPfad);
    await page.getByRole("button", { name: "Beenden", exact: true }).click();
    const beenden = page.getByRole("dialog", { name: "Mietverhältnis beenden" });
    const ende = feld(beenden, "Letzter Tag des Mietverhältnisses");
    await ende.fill("2026-03-31");
    await expect(beenden.locator("[data-mietzeit-rueckfrage]")).toHaveCount(0);
    await ende.fill("2025-08-31");
    await expect(beenden.locator("[data-mietzeit-rueckfrage]")).toContainText("Die Abrechnung 2025 ist schon versendet; sie rechnet bis 31.12.2025.");
    await beenden.getByRole("button", { name: "Beenden", exact: true }).click();
    await expect(beenden.getByRole("alert").filter({ hasText: "Bitte ausdrücklich bestätigen" })).toBeVisible();
    await beenden.getByRole("checkbox", { name: "Mietzeit trotzdem ändern" }).check();
    await beenden.getByRole("button", { name: "Beenden", exact: true }).click();
    await expect(beenden).toBeHidden();

    // Die Zahlung vom Oktober bleibt gebunden, obwohl das Mietverhältnis jetzt im August endet
    await page.goto(`${kaution2.pfadHaus}?reiter=finanzen`);
    await expect(page.getByRole("button", { name: "Nebenkosten-Vorauszahlung vom 03.10.2025 löschen – gesperrt" })).toBeVisible();
    await page.goto(kaution2.abrechnung);
    await expect(page.getByText("abgerechnet wurde gegen", { exact: false })).toHaveCount(0);

    await vorauszahlung("2025-11-03");
    await expect(page.getByRole("status").filter({ hasText: /abgerechnet gegen 200,00\s€, gezahlt sind jetzt 300,00\s€/ })).toBeVisible();
    await page.goto(kaution2.abrechnung);
    await expect(page.getByText(/Gezahlt sind 300,00\s€, abgerechnet wurde gegen 200,00\s€/)).toBeVisible();
  });

  // Paket „nacharbeit3“: am Haus aus „Kaution eines beendeten Mietverhältnisses“ (Abrechnung 2025 gegen 200 € versendet)
  test("Kontoauszug: automatisch gebuchte Miete passt nicht zur versendeten Abrechnung – Hinweis mit Link in der Zusammenfassung", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${kaution2.pfadHaus}?reiter=mietverhaeltnisse`);
    await page.getByRole("link", { name: kaution2.neu }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(kaution2.neu) })).toBeVisible();
    const mvId = new URL(page.url()).pathname.split("/").pop();
    const bban = `10010010${String(parseInt(lauf, 36) % 10_000_000_000).padStart(10, "0")}`;
    const iban = `DE${String(BigInt(98) - (BigInt(`${bban}131400`) % BigInt(97))).padStart(2, "0")}${bban}`;

    await page.goto("/kontoabgleich?reiter=zuordnungen");
    await page.getByRole("button", { name: "Hinterlegen" }).click();
    const hinterlegen = page.getByRole("dialog", { name: "Zuordnung hinterlegen" });
    await feld(hinterlegen, "Art").selectOption("MIETVERHAELTNIS");
    await waehleOrt(hinterlegen, "Gehört zu", { wert: `mv:${mvId}` });
    await feld(hinterlegen, "IBAN").fill(iban);
    await hinterlegen.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(hinterlegen).toBeHidden();

    await page.goto("/kontoabgleich");
    await page.getByLabel("Kontoauszug (CSV-Datei der Bank)").setInputFiles({
      name: `nachtrag-${lauf}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(`Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN\n05.08.2025;${kaution2.neu};Miete August;1.000,00;${iban}\n`, "utf8"),
    });
    await page.getByRole("button", { name: "Einlesen" }).click();
    await expect(page).toHaveURL(/\/kontoabgleich\/import\//);
    await expect(page.locator("[data-zusammenfassung]")).toHaveText("1 Zeile: 1 gebucht, 0 schon bekannt, 0 zur Prüfung, 0 übergangen");
    const hinweise = page.locator("[data-vorauszahlungs-hinweise]");
    await expect(hinweise).toContainText(`Die Nebenkostenabrechnung 2025 für ${kaution2.neu} ist schon versendet`);
    await expect(hinweise).toContainText(/abgerechnet gegen 200,00\s€, gezahlt sind jetzt 400,00\s€/);
    await hinweise.locator(`a[href="${kaution2.abrechnung}"]`).click();
    await expect(page.getByText(/Gezahlt sind 400,00\s€, abgerechnet wurde gegen 200,00\s€/)).toBeVisible();
  });
});
