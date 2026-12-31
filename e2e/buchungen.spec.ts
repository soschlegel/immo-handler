// Browser-Durchlauf, Gruppe „buchungen“: Belege, Kontoabgleich, Kaution und Mahnungen, lange Buchungslisten, bewegliche
// Wirtschaftsgüter, Anfahrten und PDF für den Steuerberater.

import type { Locator } from "@playwright/test";
import { KM_SATZ_BIS_JAHR } from "../src/lib/fahrten/kilometersatz";
import { lesePdf } from "../src/server/pdf/test-hilfe";
import { expect, test } from "./fixtures";
import { lauf, objektName, wohnungPfad } from "./grundlage";
import { abMietbeginn, alsAdmin, dialogAbschicken, einheitReiter, feld, formular, laufIban, legeInDenEingang, mvReiter, PNG, verwerfen, waehleOrt } from "./hilfen";

// Paket „beleg“: Beleg beim Buchen hochladen, „Beleg hinzufügen“ an einer Buchung ohne Beleg (Filter „ohne Beleg“),
// eine Datei aus dem Eingang „als Beleg buchen“. Geprüft an der Wohnung dieses Laufs (Filter auf den Ort).
test("Beleg beim Buchen hochladen und öffnen; Beleg nachträglich hinzufügen (Filter ohne Beleg); Datei im Eingang als Beleg buchen", async ({ page }) => {
  await alsAdmin(page);
  const wohnungId = wohnungPfad.split("/").pop()!;
  const datei = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(`${name}\nBeleg aus dem Durchlauf ${lauf}\n`, "utf8") });
  const buchungAusgabe = async (dialog: Locator, beschreibung: string, betrag: string) => {
    await dialog.getByRole("radio", { name: "Ausgabe" }).check();
    await feld(dialog, "Kategorie").selectOption({ label: "Instandhaltung" });
    await feld(dialog, "Betrag").fill(betrag);
    await feld(dialog, "Datum").fill("2025-03-14");
    await feld(dialog, "Beschreibung").fill(beschreibung);
  };

  // 1. Buchung mit hochgeladener Datei: Beleg ist verknüpft und öffnet sich.
  await page.goto(`${wohnungPfad}?reiter=geld`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  let dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
  await buchungAusgabe(dialog, `Maler ${lauf}`, "480");
  await feld(dialog, "Oder neuen Beleg hochladen").setInputFiles(datei(`maler-${lauf}.txt`));
  await expect(feld(dialog, "Beleg")).toBeDisabled();
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: `Maler ${lauf}`, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Maler ${lauf}` })).toBeVisible();
  await expect(page.getByText("Rechnung vom 14.03.2025")).toBeVisible();

  // 2. Buchung ohne Beleg: der Filter „ohne Beleg“ zeigt nur sie; „Beleg hinzufügen“ öffnet den Dialog am Dateifeld.
  await page.goto(`${wohnungPfad}?reiter=geld`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
  await buchungAusgabe(dialog, `Dachrinne ${lauf}`, "95");
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.goto(`/finanzen?reiter=buchungen&ort=${encodeURIComponent(`wohnung:${wohnungId}`)}&beleg=ohne`);
  await expect(page.getByText(`Dachrinne ${lauf}`).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(`Maler ${lauf}`)).toHaveCount(0);
  await page.getByRole("row").filter({ hasText: `Dachrinne ${lauf}` }).getByRole("button", { name: "Beleg hinzufügen" }).click();
  dialog = page.getByRole("dialog", { name: "Beleg hinzufügen" });
  await expect(feld(dialog, "Oder neuen Beleg hochladen")).toBeFocused();
  await feld(dialog, "Oder neuen Beleg hochladen").setInputFiles(datei(`dachrinne-${lauf}.txt`));
  await dialog.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Dachrinne ${lauf}`)).toHaveCount(0);
  await page.goto(`/finanzen?reiter=buchungen&ort=${encodeURIComponent(`wohnung:${wohnungId}`)}`);
  await expect(page.getByRole("row").filter({ hasText: `Dachrinne ${lauf}` }).getByRole("link", { name: `Dachrinne ${lauf}`, exact: true })).toHaveAttribute("href", /^\/dokumente\//);

  // 3. Eingang: Datei ablegen, „Als Beleg buchen“ – Buchung mit Beleg, Eintrag erledigt.
  await page.goto("/eingang");
  await page.getByRole("button", { name: "Dateien in den Eingang legen" }).click();
  const ablegen = page.getByRole("dialog", { name: "Dateien in den Eingang legen" });
  await ablegen.locator('input[type="file"]').setInputFiles(datei(`quittung-${lauf}.txt`));
  await legeInDenEingang(ablegen);
  const eintrag = page.getByRole("listitem").filter({ hasText: `quittung-${lauf}.txt` });
  dialog = page.getByRole("dialog", { name: "Als Beleg buchen" });
  await eintrag.getByRole("button", { name: "Als Beleg buchen" }).click();
  await waehleOrt(dialog, "Ort", { wert: `wohnung:${wohnungId}` });
  await buchungAusgabe(dialog, `Baumarkt ${lauf}`, "23,90");
  await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`quittung-${lauf}.txt`)).toHaveCount(0);
  await page.goto(`/finanzen?reiter=buchungen&ort=${encodeURIComponent(`wohnung:${wohnungId}`)}`);
  await page.getByRole("link", { name: `Baumarkt ${lauf}`, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Baumarkt ${lauf}` })).toBeVisible();
});

test("Kontoabgleich: CSV hochladen, Vorschlag bestätigen und merken, übergehen mit Regel, zweiter Import ohne Doppelbuchung, automatische Buchung zurücknehmen, Kautions-Eingang erfassen, schon von Hand gebuchte Miete verknüpfen", async ({ page }) => {
  await alsAdmin(page);
  const jetzt = new Date();
  const z2 = (n: number) => String(n).padStart(2, "0");
  const iso = (d: Date) => `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`;
  const de = (d: Date) => `${z2(d.getDate())}.${z2(d.getMonth() + 1)}.${d.getFullYear()}`;
  const vormonat = new Date(jetzt.getFullYear(), jetzt.getMonth() - 1, 1);
  const monat = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1);
  const mieter = `Kim Konto${lauf}`;
  const iban = laufIban();

  // Eigene Einheit mit Mietverhältnis ab dem Vormonat (Warmmiete 600 €)
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("ja");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: `Kontohaus ${lauf}`, "Straße und Hausnummer": "Kontoweg 1", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: `KE ${lauf}` }, "Anlegen")).toBeHidden();
  await page.getByRole("link", { name: `KE ${lauf}`, exact: true }).click();
  await einheitReiter(page, "Vermietung");
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  const mvDialog = formular(page, "Mietverhältnis anlegen");
  await feld(mvDialog, "Beginn").fill(iso(vormonat));
  await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("500");
  await feld(mvDialog, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("100");
  await feld(mvDialog, "Name").fill(mieter);
  await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(mvDialog).toBeHidden();

  const kopf = "Buchungsdatum;Wertstellungsdatum;Empfaenger;Verwendungszweck;Buchungstext;Betrag;IBAN;BIC;Kategorie;Konto;Umbuchung;Notiz;Schlagworte;SteuerKategorie;ParentKategorie;AbweichenderEmpfaenger;Splitbuchung;Auswertungsdatum";
  const zeile = (d: Date, name: string, zweck: string, betrag: string, gegen = "") => `${de(d)};${de(d)};${name};${zweck};;${betrag};${gegen};;Wohnen;DE02500105170137075030;;;;;Wohnen;;false;${de(d)}`;
  const datei = (name: string, ...zeilen: string[]) => ({ name, mimeType: "text/csv", buffer: Buffer.from([kopf, ...zeilen].join("\r\n") + "\r\n", "utf8") });
  const eins = datei(`konto-${lauf}-1.csv`, zeile(vormonat, mieter, "Miete + Nebenkosten", "600,00", iban), zeile(vormonat, "Testbank", `Kontofuehrung ${lauf}`, "-4,90"));
  const einlesen = async (d: ReturnType<typeof datei>, erwartet: string) => {
    await page.goto("/kontoabgleich");
    await page.getByLabel("Kontoauszug (CSV-Datei der Bank)").setInputFiles(d);
    await page.getByRole("button", { name: "Einlesen" }).click();
    await expect(page).toHaveURL(/\/kontoabgleich(\/import\/|\?import=)/); // mit offenen Umsätzen gleich zur Prüfliste
    await expect(page.locator("[data-zusammenfassung]")).toHaveText(erwartet);
  };

  // 1. Import: unbekannte IBAN → Vorschlag über den Namen; Kontoführung ohne Bezug
  await einlesen(eins, "2 Zeilen: 0 gebucht, 0 schon bekannt, 2 zur Prüfung, 0 übergangen");
  await expect(page).toHaveURL(/\/kontoabgleich\?import=/);
  const karte = page.locator("[data-umsatz]").filter({ hasText: mieter });
  // Am Handy steht die Prüfliste vor dem Hochladen, und der offene Reiter ist ganz im Bild
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByTestId("reiterleiste").getByRole("link", { name: "Kontoabgleich" })).toBeInViewport({ ratio: 1 });
  const hoehe = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!.y;
  expect(await hoehe(karte)).toBeLessThan(await hoehe(page.getByLabel("Kontoauszug (CSV-Datei der Bank)")));
  // Paket „startseite“: „n Umsätze zu prüfen“ unter „Was steht an“ führt zur Prüfliste
  await page.goto("/");
  await expect(page.locator("[data-als-naechstes]").getByText(/Ums(atz|ätze) zu prüfen/).first()).toBeVisible();
  await page.goto("/was-steht-an");
  const sammel = page.locator("[data-ausserdem] [data-naechstes=kontoumsaetze]");
  await expect(sammel).toContainText(/\d+ Ums(atz|ätze) zu prüfen/);
  await sammel.getByRole("link", { name: /^Umsätze prüfen/ }).click();
  await expect(page).toHaveURL(/\/kontoabgleich$/);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(karte.getByText("Name der Gegenseite passt zu einem Mieter.")).toBeVisible();
  await karte.getByRole("button", { name: "Buchen", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Mietzahlung buchen" });
  await expect(dialog.getByRole("checkbox", { name: /Zuordnung merken/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(karte).toHaveCount(0);
  const gebuehr = page.locator("[data-umsatz]").filter({ hasText: `Kontofuehrung ${lauf}` });
  await gebuehr.getByRole("button", { name: "Nicht buchen" }).click();
  dialog = page.getByRole("dialog", { name: "Nicht buchen" });
  await feld(dialog, "Als Regel merken").selectOption("STICHWORT");
  await feld(dialog, "Stichwort").fill(`Kontofuehrung ${lauf}`);
  await dialog.getByRole("button", { name: "Nicht buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(gebuehr).toHaveCount(0);

  // 2. Dieselbe Datei noch einmal: nichts doppelt
  await einlesen(eins, "2 Zeilen: 0 gebucht, 2 schon bekannt, 0 zur Prüfung, 0 übergangen");

  // 3. Nächster Monat: gemerkte IBAN und Warmmiete → sicher gebucht; Kontoführung per Regel übergangen
  await einlesen(
    datei(
      `konto-${lauf}-2.csv`,
      zeile(monat, mieter, "Miete + Nebenkosten", "600,00", iban),
      zeile(monat, "Testbank", `Kontofuehrung ${lauf}`, "-4,90"),
      zeile(monat, mieter, `Kaution ${lauf}`, "250,00", iban),
    ),
    "3 Zeilen: 1 gebucht, 0 schon bekannt, 1 zur Prüfung, 1 übergangen",
  );
  await page.getByRole("link", { name: "Gebuchte und verknüpfte Umsätze dieses Imports" }).click();
  await expect(page).toHaveURL(/\/kontoabgleich\/import\//);
  const auto = page.locator("[data-automatisch]");
  await expect(auto).toHaveCount(1);
  await expect(auto).toContainText(mieter);
  const importPfad = new URL(page.url()).pathname;

  // 4. Automatische Buchung zurücknehmen → wieder in der Prüfliste dieses Imports
  // Paket „konto3“: Rückfrage nennt die zu löschende Buchung
  await auto.getByRole("button", { name: "Zurücknehmen" }).click();
  dialog = page.getByRole("dialog", { name: "Umsatz zurücknehmen?" });
  await expect(dialog).toContainText("Wird gelöscht (von diesem Umsatz angelegt)");
  await dialog.getByRole("button", { name: "Zurücknehmen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(auto).toHaveCount(0);
  await page.goto(`/kontoabgleich?import=${importPfad.split("/").pop()}`);
  await expect(page.locator("[data-umsatz]").filter({ hasText: "Buchung zurückgenommen – bitte neu entscheiden." })).toHaveCount(1);

  // 5. Kautions-Eingang (ohne vereinbarte Kaution nur Vorschlag): als Kautionsbewegung erfassen, keine Buchung
  const kaution = page.locator("[data-umsatz]").filter({ hasText: `Kaution ${lauf}` });
  await expect(kaution.getByText("Kaution", { exact: true })).toBeVisible();
  const mvLink = kaution.getByRole("link", { name: new RegExp(mieter) });
  // Der Link führt direkt in den Reiter „Geld“.
  const mvPfad = await mvLink.getAttribute("href");
  await kaution.getByRole("button", { name: "Buchen", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Kaution buchen" });
  await expect(dialog.getByText(/Einzahlung der Kaution am Mietverhältnis/)).toBeVisible();
  await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(kaution).toHaveCount(0);
  await page.goto(mvPfad!);
  await expect(page.locator('[data-bewegung="EINZAHLUNG"]').filter({ hasText: "Einzahlung laut Kontoauszug" })).toHaveCount(1);

  // 6. Paket „konto2“: Miete des Monats von Hand erfasst → dieselbe Zahlung aus dem Kontoauszug wird nicht gebucht,
  //    sondern als „möglicherweise schon gebucht“ vorgeschlagen und verknüpft
  await page.getByRole("button", { name: "Mietzahlung erfassen" }).click();
  const hand = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
  await expect(feld(hand, "Betrag")).toHaveValue("600,00");
  await hand.getByRole("button", { name: "Weiter", exact: true }).click();
  await hand.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(hand).toBeHidden();
  const tag3 = new Date(jetzt.getFullYear(), jetzt.getMonth(), 3);
  await einlesen(datei(`konto-${lauf}-3.csv`, zeile(tag3, mieter, `Miete Dauerauftrag ${lauf}`, "600,00", iban)), "1 Zeile: 0 gebucht, 0 schon bekannt, 1 zur Prüfung, 0 übergangen");
  await expect(page.locator("[data-befunde]")).toContainText("möglicherweise schon gebucht");
  const doppelt = page.locator("[data-umsatz]").filter({ hasText: `Miete Dauerauftrag ${lauf}` });
  await expect(doppelt.locator("[data-befund]")).toBeVisible();
  await expect(doppelt.getByRole("button", { name: "Trotzdem buchen" })).toBeVisible();
  await doppelt.getByRole("button", { name: "Verknüpfen", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Mit vorhandenen Buchungen verknüpfen" });
  await expect(dialog.locator("[data-anteil]")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Verknüpfen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(doppelt).toHaveCount(0);
});

test("Kaution in Raten (Hinweis „nicht vollständig“), Zahlungserinnerung und Mahnung mit Verlauf, nach Zahlung erledigt; Auszug: Kaution abrechnen mit Einbehalt, PDF, Rückzahlung; Zählerstand mit Foto", async ({ page }) => {
  await alsAdmin(page);
  const jetzt = new Date();
  const tag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const beginn = new Date(jetzt.getFullYear(), jetzt.getMonth() - 4, 1);
  const kautionMieter = `Kai Kaution${lauf}`;
  const einheit = `Kaution ${lauf}`;

  // Eigene Einheit mit Mietverhältnis seit vier Monaten, Kaution 1.800 €, noch keine Miete gezahlt
  // Objekt über die Kopfzeile der Einheit aus dem ersten Schritt (die Objektliste zeigt nicht alle Läufe)
  await page.goto(wohnungPfad);
  await page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: objektName, exact: true })).toBeVisible();
  await page.getByRole("link", { name: /^Einheiten \d/ }).click();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit, "Wohnfläche (m²)": "48" }, "Anlegen");
  await page.getByRole("link", { name: einheit, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
  const einheitPfad = new URL(page.url()).pathname;
  await page.goto(`${einheitPfad}?reiter=vermietung`);
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  const mvDialog = formular(page, "Mietverhältnis anlegen");
  await feld(mvDialog, "Beginn").fill(tag(beginn));
  await abMietbeginn(mvDialog); // Paket „einstieg2“: Rückstand seit Beginn gewollt
  await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("600");
  await feld(mvDialog, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("100");
  await feld(mvDialog, "Kaution (€)").fill("1.800");
  await feld(mvDialog, "Name").fill(kautionMieter);
  await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(mvDialog).toBeHidden();
  await page.getByRole("link", { name: kautionMieter }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: kautionMieter })).toBeVisible();
  const mvPfad = new URL(page.url()).pathname;
  await mvReiter(page, "Geld");

  // Kaution: zwei von drei Raten erfasst → „nicht vollständig“ (dritte Rate längst fällig)
  for (const datum of [tag(beginn), tag(new Date(jetzt.getFullYear(), jetzt.getMonth() - 3, 5))]) {
    await page.getByRole("button", { name: "Bewegung erfassen" }).click();
    const b = page.getByRole("dialog", { name: "Kautionsbewegung erfassen" });
    await feld(b, "Datum").fill(datum);
    await feld(b, "Betrag").fill("600");
    await b.getByRole("button", { name: "Erfassen", exact: true }).click();
    await expect(b).toBeHidden();
  }
  await expect(page.locator('[data-kaution="eingegangen"]')).toHaveText(/1\.200,00\s€/);
  await expect(page.getByText(/Kaution nicht vollständig eingegangen: 600,00\s€ offen/)).toBeVisible();

  // Zahlungserinnerung, dann Mahnung (erst nach der Erinnerung angeboten)
  const mahnungen = page.getByRole("region", { name: "Zahlungserinnerungen und Mahnungen" });
  await expect(mahnungen.getByRole("button", { name: "Mahnung erstellen" })).toHaveCount(0);
  await mahnungen.getByRole("button", { name: "Zahlungserinnerung erstellen" }).click();
  let d = page.getByRole("dialog", { name: "Zahlungserinnerung erstellen" });
  await expect(d.getByRole("list", { name: "Offene Beträge" }).getByRole("listitem").first()).toBeVisible();
  await expect(feld(d, "Zahlungsfrist in Tagen")).toHaveValue("10");
  // Paket „schreiben“: Erinnerung vor 20 Tagen, damit ihre Frist abgelaufen ist und die Mahnung ohne Bestätigung passt
  await feld(d, "Datum des Schreibens").fill(tag(new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() - 20)));
  await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(d).toBeHidden();
  await expect(mahnungen.locator('[data-mahnschreiben="ERINNERUNG"]')).toHaveCount(1);
  await mahnungen.getByRole("button", { name: "Mahnung erstellen" }).click();
  d = page.getByRole("dialog", { name: "Mahnung erstellen" });
  await expect(feld(d, "Zahlungsfrist in Tagen")).toHaveValue("7");
  await feld(d, "Zusatztext (optional)").fill("Bitte melden Sie sich, wenn Sie eine Ratenzahlung brauchen.");
  await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(d).toBeHidden();
  const mahnung = mahnungen.locator('[data-mahnschreiben="MAHNUNG"]');
  await expect(mahnung).toHaveCount(1);
  await expect(mahnung.getByRole("link", { name: "PDF ansehen" })).toHaveAttribute("href", /^\/dokumente\//);
  await mahnung.getByRole("button", { name: "Als versendet vermerken" }).click();
  d = page.getByRole("dialog", { name: "Als versendet vermerken" });
  await feld(d, "Weg").selectOption("EMAIL");
  await d.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(d).toBeHidden();
  await expect(mahnung).toContainText("(E-Mail)");

  // Zahlung des ganzen Rückstands (fünf Monate warm) → beide Schreiben erledigt
  await page.getByRole("button", { name: "Mietzahlung erfassen" }).click();
  const zahlung = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
  await feld(zahlung, "Betrag").fill("3.500");
  await zahlung.getByRole("button", { name: "Weiter", exact: true }).click();
  await zahlung.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(zahlung).toBeHidden();
  await expect(mahnungen.getByText(/erledigt durch Zahlung am/)).toHaveCount(2);

  // Auszug: beenden, Kaution abrechnen mit Einbehalt für einen Schaden, ohne die Rückzahlung gleich zu erfassen
  await page.getByRole("button", { name: "Beenden", exact: true }).click();
  await dialogAbschicken(page, "Mietverhältnis beenden", { "Letzter Tag des Mietverhältnisses": tag(new Date(jetzt.getFullYear(), jetzt.getMonth(), 0)) }, "Beenden");
  await page.getByRole("link", { name: "Kaution abrechnen" }).click();
  const ab = formular(page, "Kaution abrechnen");
  const schaden = ab.locator('[data-einbehalt="SCHADEN"]');
  await schaden.getByRole("checkbox").first().check();
  await feld(schaden, "Betrag").fill("200");
  await feld(schaden, "Text im Schreiben").fill("Loch in der Flurwand");
  await feld(ab, "Bankverbindung des Mieters").fill("DE02120300000000202051");
  await ab.getByRole("checkbox", { name: "Rückzahlung gleich als Bewegung erfassen" }).uncheck();
  await ab.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(ab.locator("[data-auszahlung]")).toHaveText(/1\.000,00\s€/);
  await expect(ab.getByText(/Sonstige \(steuerrelevant; bitte prüfen\) 200,00\s€/)).toBeVisible();
  await ab.getByRole("button", { name: "Abrechnung erstellen", exact: true }).click();
  await expect(ab).toBeHidden();
  const kaution = page.getByRole("region", { name: /^Kaution/ });
  await expect(kaution.getByText("abgerechnet", { exact: true })).toBeVisible();
  await expect(kaution.getByRole("link", { name: "Schreiben" })).toHaveAttribute("href", /^\/dokumente\//);
  await expect(page.locator('[data-bewegung="EINBEHALT"]')).toContainText("gebucht");

  // Rückzahlung erfassen → zurückgezahlt
  await kaution.getByRole("button", { name: "Rückzahlung erfassen" }).click();
  d = page.getByRole("dialog", { name: "Rückzahlung der Kaution erfassen" });
  await expect(feld(d, "Betrag")).toHaveValue("1.000,00");
  await d.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(d).toBeHidden();
  await expect(kaution.getByText("zurückgezahlt", { exact: true })).toBeVisible();
  await expect(page.locator('[data-kaution="guthaben"]')).toHaveText(/0,00\s€/);
  expect(mvPfad).toMatch(/^\/mietverhaeltnisse\//);

  // Zählerstand mit Foto
  await page.goto(`${einheitPfad}?reiter=zaehler`);
  await page.getByRole("button", { name: "Zähler anlegen" }).click();
  await dialogAbschicken(page, "Zähler anlegen", { Zählernummer: `F-${lauf}` }, "Anlegen");
  await page.getByRole("button", { name: "Stand erfassen" }).click();
  d = page.getByRole("dialog", { name: "Stand erfassen" });
  await feld(d, "Stand").fill("4711");
  await feld(d, "Foto der Ablesung").setInputFiles({ name: "ablesung.png", mimeType: "image/png", buffer: PNG });
  await d.getByRole("button", { name: "Erfassen", exact: true }).click();
  await expect(d).toBeHidden();
  const foto = page.getByRole("img", { name: /^Foto der Ablesung vom / });
  await expect(foto).toBeVisible();
  await expect(foto).toHaveAttribute("src", /\/api\/dokumente\/[^/]+\/datei\?klein=1$/);
});

test("Schreiben stimmig: Mahnung während der Frist der Erinnerung nur mit Bestätigung; nach dem Auszug an die neue Anschrift", async ({ page }) => {
  await alsAdmin(page);
  const jetzt = new Date();
  const tag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const mieter = `Sina Schreiben${lauf}`;
  const einheit = `Schreiben ${lauf}`;

  // Eigene Einheit, Mietverhältnis seit drei Monaten, nichts gezahlt → Rückstand
  await page.goto(wohnungPfad);
  await page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().click();
  await page.getByRole("link", { name: /^Einheiten \d/ }).click();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit, "Wohnfläche (m²)": "40" }, "Anlegen");
  await page.getByRole("link", { name: einheit, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
  await page.goto(`${new URL(page.url()).pathname}?reiter=vermietung`);
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  const mvDialog = formular(page, "Mietverhältnis anlegen");
  await feld(mvDialog, "Beginn").fill(tag(new Date(jetzt.getFullYear(), jetzt.getMonth() - 3, 1)));
  await abMietbeginn(mvDialog); // Paket „einstieg2“: Rückstand seit Beginn gewollt
  await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("450");
  await feld(mvDialog, "Name").fill(mieter);
  await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(mvDialog).toBeHidden();
  await page.getByRole("link", { name: mieter }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: mieter })).toBeVisible();

  await mvReiter(page, "Geld");
  // Erinnerung heute; die Mahnung danach warnt, verlangt die Bestätigung und schlägt eine Frist nach der Erinnerung vor
  const mahnungen = page.getByRole("region", { name: "Zahlungserinnerungen und Mahnungen" });
  await mahnungen.getByRole("button", { name: "Zahlungserinnerung erstellen" }).click();
  let d = page.getByRole("dialog", { name: "Zahlungserinnerung erstellen" });
  await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(d).toBeHidden();
  await mahnungen.getByRole("button", { name: "Mahnung erstellen" }).click();
  d = page.getByRole("dialog", { name: "Mahnung erstellen" });
  await expect(d.getByText(/Die Frist der Zahlungserinnerung vom .* läuft noch bis/)).toBeVisible();
  await expect(feld(d, "Zahlungsfrist in Tagen")).toHaveValue("11");
  await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(d.getByText(/Wenn Sie trotzdem jetzt mahnen wollen/).first()).toBeVisible();
  await expect(mahnungen.locator('[data-mahnschreiben="MAHNUNG"]')).toHaveCount(0);
  await d.getByRole("checkbox", { name: /Ich mahne trotzdem schon jetzt/ }).check();
  await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(d).toBeHidden();
  await expect(mahnungen.locator('[data-mahnschreiben="MAHNUNG"]')).toHaveCount(1);

  // Auszug zum Ende des Vormonats: ohne neue Anschrift ein Hinweis vor dem Erzeugen
  await page.getByRole("button", { name: "Beenden", exact: true }).click();
  await dialogAbschicken(page, "Mietverhältnis beenden", { "Letzter Tag des Mietverhältnisses": tag(new Date(jetzt.getFullYear(), jetzt.getMonth(), 0)) }, "Beenden");
  await mahnungen.getByRole("button", { name: "Zahlungserinnerung erstellen" }).click();
  d = page.getByRole("dialog", { name: "Zahlungserinnerung erstellen" });
  await expect(d.getByText(/Neue Anschrift fehlt – das Schreiben geht an die alte Anschrift/)).toBeVisible();
  await d.getByRole("button", { name: "Abbrechen", exact: true }).click();

  // Neue Anschrift eintragen → angezeigt, kein Hinweis mehr, Schreiben entsteht
  await page.getByRole("link", { name: "Bearbeiten", exact: true }).click();
  await dialogAbschicken(page, "Mietverhältnis bearbeiten", { "Anschrift nach Auszug: Straße": "Birkenstraße 4", "PLZ (nach Auszug)": "09112", "Ort (nach Auszug)": "Chemnitz" }, "Speichern");
  await mahnungen.getByRole("button", { name: "Zahlungserinnerung erstellen" }).click();
  d = page.getByRole("dialog", { name: "Zahlungserinnerung erstellen" });
  await expect(d.getByText(/Neue Anschrift fehlt/)).toHaveCount(0);
  await d.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  await expect(d).toBeHidden();
  await expect(mahnungen.locator('[data-mahnschreiben="ERINNERUNG"]')).toHaveCount(2);
  await mvReiter(page, "Übersicht");
  await expect(page.getByText("Birkenstraße 4, 09112 Chemnitz")).toBeVisible();
});

// Paket „aufteilen“: eine Lastschrift der Gemeinde für zwei Einheiten
test("Kontoabgleich: gemeinsame Grundsteuer-Abbuchung auf zwei Einheiten aufteilen, merken, nächste Rate kommt mit Vorschlag", async ({ page }) => {
  await alsAdmin(page);
  const jahr = new Date().getFullYear();
  const kz = `5${String(parseInt(lauf, 36) % 1_000_000_000).padStart(9, "0")}`;
  // erfundene Gemeinde-IBAN je Lauf (BLZ 37050299, gültige Prüfziffer)
  const bban = `37050299${String(parseInt(lauf, 36) % 10_000_000_000).padStart(10, "0")}`;
  const gemeinde = `DE${String(BigInt(98) - (BigInt(`${bban}131400`) % BigInt(97))).padStart(2, "0")}${bban}`;
  const objekt = `Grundhaus ${lauf}`;
  const [ga, gb] = [`GA ${lauf}`, `GB ${lauf}`];

  // Objekt mit zwei Einheiten und erfasster Grundsteuer des Jahres (72,95 € und 72,97 €)
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: objekt, "Straße und Hausnummer": "Steuerweg 4", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
  const einheiten: Record<string, string> = {};
  for (const [name, betrag] of [
    [ga, "72,95"],
    [gb, "72,97"],
  ]) {
    await page.getByRole("link", { name: "Einheit anlegen" }).click();
    await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: name }, "Anlegen")).toBeHidden();
    const objektPfad = new URL(page.url()).pathname;
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    einheiten[name] = new URL(page.url()).pathname;
    await page.goto(`${einheiten[name]}?reiter=geld`);
    await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
    await expect(await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: String(jahr), Jahresbetrag: betrag }, "Anlegen")).toBeHidden();
    await page.goto(`${objektPfad}?reiter=einheiten`);
  }

  const kopf = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
  const rate = (tag: string, betrag: string) => `${tag}.${jahr};Gemeinde Musterdorf;${kz}/Grundsteuer Rate ${jahr};-${betrag};${gemeinde}`;
  const datei = (name: string, ...zeilen: string[]) => ({ name, mimeType: "text/csv", buffer: Buffer.from([kopf, ...zeilen].join("\r\n") + "\r\n", "utf8") });
  const einlesen = async (d: ReturnType<typeof datei>, erwartet: string) => {
    await page.goto("/kontoabgleich");
    await page.getByLabel("Kontoauszug (CSV-Datei der Bank)").setInputFiles(d);
    await page.getByRole("button", { name: "Einlesen" }).click();
    await expect(page).toHaveURL(/\/kontoabgleich(\/import\/|\?import=)/); // mit offenen Umsätzen gleich zur Prüfliste
    await expect(page.locator("[data-zusammenfassung]")).toHaveText(erwartet);
  };

  // 1. Erste Rate: Kassenzeichen unbekannt → von Hand aufteilen (Vorschlag nach Jahres-Grundsteuer) und merken
  await einlesen(datei(`grund-${lauf}-1.csv`, rate("15.02", "36,47")), "1 Zeile: 0 gebucht, 0 schon bekannt, 1 zur Prüfung, 0 übergangen");
  const erste = page.locator("[data-umsatz]").filter({ hasText: kz });
  // Paket „konto3“: je nach Bestand der Test-Datenbank ist die Lastschrift schon als gemeinsame erkannt (Vorschlag)
  // oder mehrdeutig (gleiche Beträge aus früheren Läufen) – beide Wege öffnen denselben Dialog; Beträge leeren
  await erste.getByRole("link", { name: /^(Auf mehrere Einheiten aufteilen|Aufteilung prüfen und buchen)$/ }).click();
  let dialog = formular(page, "Auf mehrere Einheiten aufteilen");
  await expect(feld(dialog, "Kategorie")).toHaveValue("GRUNDSTEUER");
  await feld(dialog, "Betrag 1").fill("");
  await feld(dialog, "Betrag 2").fill("");
  await waehleOrt(dialog, "Ort 1", { objekt, einheit: ga });
  await waehleOrt(dialog, "Ort 2", { objekt, einheit: gb });
  await expect(dialog.locator("[data-rest]")).toHaveText(/Rest: 36,47\s€/);
  await dialog.getByRole("button", { name: "nach Jahres-Grundsteuer" }).click();
  await expect(dialog.locator("[data-vorschlag]")).toContainText("Vorschlag nach erfasster Jahres-Grundsteuer");
  await expect(feld(dialog, "Betrag 1")).toHaveValue("18,23");
  await expect(feld(dialog, "Betrag 2")).toHaveValue("18,24");
  await expect(dialog.locator("[data-rest]")).toHaveText(/Summe passt/);
  // von Hand ändern und mit „Rest übernehmen“ ausgleichen
  await feld(dialog, "Betrag 2").fill("10");
  await expect(dialog.locator("[data-rest]")).toHaveText(/Rest: 8,24\s€/);
  await dialog.getByRole("button", { name: "Rest in Zeile 2 übernehmen" }).click();
  await expect(feld(dialog, "Betrag 2")).toHaveValue("18,24");
  await expect(dialog.getByRole("checkbox", { name: /Aufteilung merken/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Prüfen und buchen" }).click();
  await expect(dialog).toBeHidden();
  await expect(erste).toHaveCount(0);
  await page.goto("/kontoabgleich?reiter=zuordnungen");
  const gemerkt = page.locator("[data-aufteilung]").filter({ hasText: ga });
  await expect(gemerkt).toContainText(gb);
  await expect(gemerkt).toContainText("nach erfasster Jahres-Grundsteuer");

  // 2. Handbuchung bei GB im August (Grundsteuer 18,24 €)
  await page.goto(`${einheiten[gb]}?reiter=geld`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
  await dialog.getByRole("radio", { name: "Ausgabe" }).check();
  await feld(dialog, "Kategorie").selectOption({ label: "Grundsteuer" });
  await feld(dialog, "Betrag").fill("18,24");
  await feld(dialog, "Datum").fill(`${jahr}-08-01`);
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(dialog).toBeHidden();

  // 3. Mai sofort aufgeteilt gebucht (offene Rate); August mit Vorschlag und Befund in Zeile 2 → verknüpfen
  const zwei = datei(`grund-${lauf}-2.csv`, rate("15.05", "36,47"), rate("15.08", "36,47"));
  await einlesen(zwei, "2 Zeilen: 1 gebucht, 0 schon bekannt, 1 zur Prüfung, 0 übergangen");
  await expect(page.locator("[data-befunde]")).toContainText("möglicherweise schon gebucht");
  await page.getByRole("link", { name: "Gebuchte und verknüpfte Umsätze dieses Imports" }).click();
  const auto = page.locator("[data-automatisch]");
  await expect(auto).toHaveCount(1);
  await expect(auto.locator("[data-aufteilung-zeilen]")).toContainText(ga);
  await page.getByRole("link", { name: "Zur Prüfliste" }).click();
  const aug = page.locator("[data-umsatz]").filter({ hasText: kz });
  await expect(aug.locator("[data-aufteilung-zeilen]")).toContainText(gb);
  await expect(aug.locator("[data-befund]").first()).toBeVisible();
  await aug.getByRole("link", { name: "Aufteilung prüfen und buchen" }).click();
  dialog = formular(page, "Auf mehrere Einheiten aufteilen");
  await expect(dialog.locator("[data-vorschlag]")).toContainText("gemerkten Aufteilung");
  await expect(dialog.locator("[data-rest]")).toHaveText(/Summe passt/);
  await dialog.getByRole("button", { name: "Prüfen und buchen" }).click();
  const befund = dialog.locator('[data-zeile="2"] [data-befund-zeile]');
  await expect(befund).toBeVisible();
  await expect(dialog.locator('[data-zeile="1"] [data-befund-zeile]')).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Buchen", exact: true })).toBeDisabled();
  await befund.getByRole("radio", { name: /Mit vorhandener Buchung verknüpfen/ }).check();
  await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(aug).toHaveCount(0);

  // 4. Dieselbe Datei noch einmal: nichts doppelt
  await einlesen(zwei, "2 Zeilen: 0 gebucht, 2 schon bekannt, 0 zur Prüfung, 0 übergangen");
});

// Paket „konto3“: gemeinsame Lastschrift ohne gemerkte Aufteilung kommt mit Vorschlag; aufteilen (eine Zeile verknüpft
// eine Handbuchung), zurücknehmen → wieder offen, die neue Buchung weg, die verknüpfte bleibt. Beträge je Lauf
// eindeutig (die Test-Datenbank sammelt Einheiten mit Grundsteuer aus früheren Läufen).
test("Kontoabgleich: gemeinsame Lastschrift kommt mit Vorschlag, aufteilen, zurücknehmen → wieder offen, Buchungen weg, verknüpfte bleibt", async ({ page }) => {
  await alsAdmin(page);
  const jahr = new Date().getFullYear();
  const n = parseInt(lauf, 36) % 40_000;
  const [centA, centB] = [60_000 + 8 * n, 60_004 + 8 * n];
  const euro = (c: number) => `${Math.floor(c / 100).toLocaleString("de-DE")},${String(c % 100).padStart(2, "0")}`;
  const [viertelA, viertelB] = [centA / 4, centB / 4];
  const rateCent = viertelA + viertelB;
  const bban = `37050299${String((parseInt(lauf, 36) + 7) % 10_000_000_000).padStart(10, "0")}`;
  const gemeinde = `DE${String(BigInt(98) - (BigInt(`${bban}131400`) % BigInt(97))).padStart(2, "0")}${bban}`;
  const objekt = `Gemeinsam ${lauf}`;
  const [wa, wb] = [`KA ${lauf}`, `KB ${lauf}`];

  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: objekt, "Straße und Hausnummer": "Kassenweg 3", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
  const einheiten: Record<string, string> = {};
  for (const [name, cent] of [
    [wa, centA],
    [wb, centB],
  ] as const) {
    await page.getByRole("link", { name: "Einheit anlegen" }).click();
    await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: name }, "Anlegen")).toBeHidden();
    const objektPfad = new URL(page.url()).pathname;
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    einheiten[name] = new URL(page.url()).pathname;
    await page.goto(`${einheiten[name]}?reiter=geld`);
    await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
    await expect(await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: String(jahr), Jahresbetrag: euro(cent) }, "Anlegen")).toBeHidden();
    await page.goto(`${objektPfad}?reiter=einheiten`);
  }
  // Handbuchung der Rate von KB im Februar (wird beim Aufteilen verknüpft)
  await page.goto(`${einheiten[wb]}?reiter=geld`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  let dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
  await dialog.getByRole("radio", { name: "Ausgabe" }).check();
  await feld(dialog, "Kategorie").selectOption({ label: "Grundsteuer" });
  await feld(dialog, "Betrag").fill(euro(viertelB));
  await feld(dialog, "Datum").fill(`${jahr}-02-03`);
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(dialog).toBeHidden();

  // Einlesen: kommt mit fertigem Vorschlag in die Prüfliste (nicht sofort gebucht)
  const kopf = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
  await page.goto("/kontoabgleich");
  await page.getByLabel("Kontoauszug (CSV-Datei der Bank)").setInputFiles({
    name: `gemeinsam-${lauf}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(`${kopf}\r\n15.02.${jahr};Stadtkasse Musterstadt;Grundsteuer ${jahr} ${lauf};-${euro(rateCent)};${gemeinde}\r\n`, "utf8"),
  });
  await page.getByRole("button", { name: "Einlesen" }).click();
  await expect(page).toHaveURL(/\/kontoabgleich\?import=/);
  const importSeite = `/kontoabgleich/import/${new URL(page.url()).searchParams.get("import")}`;
  await expect(page.locator("[data-zusammenfassung]")).toHaveText("1 Zeile: 0 gebucht, 0 schon bekannt, 1 zur Prüfung, 0 übergangen");
  const karte = page.locator("[data-umsatz]").filter({ hasText: `${objekt} · ${wa}` });
  await expect(karte).toHaveCount(1);
  await expect(karte).toContainText(`entspricht den Raten von ${objekt} · ${wa} und ${objekt} · ${wb}`);
  await expect(karte.locator("[data-aufteilung-zeilen]")).toContainText(new RegExp(`${euro(viertelA)}\\s€`));
  await karte.getByRole("link", { name: "Aufteilung prüfen und buchen" }).click();
  dialog = formular(page, "Auf mehrere Einheiten aufteilen");
  await expect(dialog.locator("[data-vorschlag]")).toContainText("Vorschlag: Betrag");
  await expect(feld(dialog, "Betrag 1")).toHaveValue(euro(viertelA));
  await expect(feld(dialog, "Betrag 2")).toHaveValue(euro(viertelB));
  await expect(dialog.getByRole("checkbox", { name: /Aufteilung merken/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Prüfen und buchen" }).click();
  const befund = dialog.locator('[data-zeile="2"] [data-befund-zeile]');
  await expect(befund).toBeVisible();
  await befund.getByRole("radio", { name: /Mit vorhandener Buchung verknüpfen/ }).check();
  await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(karte).toHaveCount(0);

  // Zurücknehmen in der Liste der erledigten Umsätze: Rückfrage nennt Gelöschtes und Gelöstes
  await page.goto(importSeite);
  const erledigt = page.locator("[data-erledigt]").filter({ hasText: wa });
  await expect(erledigt).toHaveCount(1);
  await erledigt.getByRole("button", { name: "Zurücknehmen" }).click();
  dialog = page.getByRole("dialog", { name: "Umsatz zurücknehmen?" });
  await expect(dialog).toContainText("Wird gelöscht (von diesem Umsatz angelegt)");
  await expect(dialog).toContainText("Bleibt und wird nur gelöst (war vorher vorhanden)");
  await expect(dialog).toContainText(wa);
  await expect(dialog).toContainText(wb);
  await dialog.getByRole("checkbox", { name: /gemerkte Zuordnung löschen/ }).check();
  await dialog.getByRole("button", { name: "Zurücknehmen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("[data-erledigt]").filter({ hasText: wa })).toHaveCount(0);

  // wieder offen; die neue Buchung bei KA weg, die Handbuchung bei KB bleibt; keine gemerkte Aufteilung
  await page.goto("/kontoabgleich");
  const wieder = page.locator("[data-umsatz]").filter({ hasText: `${objekt} · ${wa}` });
  await expect(wieder).toHaveCount(1);
  await expect(wieder).toContainText("Buchung zurückgenommen");
  await page.goto(`${einheiten[wa]}?reiter=geld`);
  await expect(page.getByRole("main")).not.toContainText(new RegExp(`${euro(viertelA)}\\s€`));
  await page.goto(`${einheiten[wb]}?reiter=geld`);
  await expect(page.getByRole("main")).toContainText(new RegExp(`${euro(viertelB)}\\s€`));
  await page.goto("/kontoabgleich?reiter=zuordnungen");
  await expect(page.locator("[data-aufteilung]").filter({ hasText: wa })).toHaveCount(0);
});

// Paket „breitbild2“: Am Wohnobjekt stehen nur die acht neuesten Buchungen da; der Rest klappt an Ort und Stelle auf.
test("Objekt mit mehr als acht Buchungen: Rest klappt auf und zu, Summe gilt für alle", async ({ page }) => {
  await alsAdmin(page);
  const name = `Klapphaus ${lauf}`;
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Haus anlegen" }).first().click();
  await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: name, "Straße und Hausnummer": "Klappweg 1", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
  await page.getByRole("link", { name, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  // Paket „objektseite“: Buchungen stehen im Reiter „Geld“
  await page.getByRole("navigation", { name: "Bereiche des Wohnobjekts" }).getByRole("link", { name: "Geld", exact: true }).click();
  await expect(page).toHaveURL(/\?reiter=geld$/);
  for (let i = 1; i <= 10; i++) {
    await page.getByRole("button", { name: "Buchung am Objekt" }).click();
    const dialog = page.getByRole("dialog", { name: "Buchung anlegen" });
    await dialog.getByRole("radio", { name: "Ausgabe" }).check();
    await feld(dialog, "Kategorie").selectOption({ label: "Versicherung" });
    await feld(dialog, "Betrag").fill("10");
    await feld(dialog, "Datum").fill(`2025-03-${String(i).padStart(2, "0")}`);
    await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await expect(page.getByRole("heading", { name: "Buchungen (10)" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^−100,00/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Alle 10 unter Buchungen" })).toBeVisible();
  const zeilen = page.getByRole("row").filter({ hasText: "Versicherung" });
  await expect(zeilen).toHaveCount(8);
  await expect(zeilen.first()).toContainText("10.03.2025");
  const mehr = page.getByRole("button", { name: "Weitere 2 anzeigen" });
  await expect(mehr).toHaveAttribute("aria-expanded", "false");
  await mehr.press("Enter");
  await expect(zeilen).toHaveCount(10);
  const weniger = page.getByRole("button", { name: "Weniger anzeigen" });
  await expect(weniger).toHaveAttribute("aria-expanded", "true");
  await expect(weniger).toBeFocused();
  await weniger.press("Enter");
  await expect(zeilen).toHaveCount(8);
});

test.describe("Kette: Wirtschaftsgut und Anfahrten", () => {
  test.describe.configure({ mode: "serial" });
  // Paket „steuer2“: eigenes Objekt mit zwei Einheiten; feste Daten 2026, damit der mitgelieferte Kilometersatz gilt.
  const steuer2 = { objekt: `Steuerhaus ${lauf}`, a: `ST-A ${lauf}`, b: `ST-B ${lauf}`, pfadA: "", pfadObjekt: "" };

  test("Bewegliches Wirtschaftsgut anlegen: Vorschlag für die Nutzungsdauer, Hinweis Sofortabzug, im Steuer-Report in eigener Rubrik", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnobjekte/neu");
    await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("ja");
    await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: steuer2.objekt, "Straße und Hausnummer": "Steuerweg 1", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: steuer2.objekt, exact: true })).toBeVisible();
    steuer2.pfadObjekt = new URL(page.url()).pathname;
    for (const name of [steuer2.a, steuer2.b]) {
      await page.goto(`${steuer2.pfadObjekt}?reiter=einheiten`);
      await page.getByRole("link", { name: "Einheit anlegen" }).click();
      await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: name }, "Anlegen")).toBeHidden();
    }
    await page.getByRole("link", { name: steuer2.a, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: steuer2.a, exact: true })).toBeVisible();
    steuer2.pfadA = new URL(page.url()).pathname;

    await page.goto(`${steuer2.pfadA}?reiter=geld`);
    await page.getByRole("button", { name: "Wirtschaftsgut anlegen" }).click();
    const gut = page.getByRole("dialog", { name: "Wirtschaftsgut anlegen" });
    await expect(gut).toHaveAttribute("data-detailfeld", "neben");
    await feld(gut, "Bezeichnung").fill("Einbauküche");
    await feld(gut, "Angeschafft am").fill("2023-10-15");
    await feld(gut, "Anschaffungskosten (€)").fill("952");
    await expect(gut.getByTestId("gwg-hinweis")).toContainText("Sofortabzug möglich");
    await feld(gut, "Anschaffungskosten (€)").fill("2.000");
    await expect(gut.getByTestId("gwg-hinweis")).toHaveCount(0);
    await gut.getByRole("button", { name: "Einbauküche mit Geräten: 10" }).click();
    await expect(feld(gut, "Nutzungsdauer in Jahren")).toHaveValue("10");
    await gut.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(gut).toBeHidden();
    await expect(page.getByRole("region", { name: "Bewegliche Wirtschaftsgüter" })).toContainText(/2\.000,00\s€ über 10 Jahre/);
    // Am Handy eine Karte ohne waagerechtes Scrollen (Paket „optik“)
    await page.setViewportSize({ width: 390, height: 844 });
    const gueter = page.getByRole("region", { name: "Bewegliche Wirtschaftsgüter" }).locator("table");
    await expect(gueter.getByRole("button", { name: "Aktionen zu Wirtschaftsgut Einbauküche" })).toBeVisible();
    expect(await gueter.evaluate((t) => t.parentElement!.scrollWidth <= t.parentElement!.clientWidth)).toBe(true);
    await page.setViewportSize({ width: 1280, height: 720 });

    {
      await page.goto(`/finanzen?reiter=report&rjahr=2026`);
      const karte = page.getByTestId("gliederung-bereich").filter({ hasText: `${steuer2.objekt} · ${steuer2.a}` });
      const rubrik = karte.getByTestId("rubrik-AFA_BEWEGLICH");
      // Paket „auswertungen“: Zusammenfassung zuerst, Einheiten zugeklappt, Sprungverzeichnis
      await expect(rubrik).toBeHidden();
      const oben = async (id: string) => (await page.locator(`#${id}`).boundingBox())!.y;
      expect(await oben("report-zusammenfassung")).toBeLessThan(await oben("report-gliederung"));
      expect(await page.evaluate(() => {
        const [a, b] = ["report-zusammenfassung", "report-pruefen"].map((id) => document.getElementById(id));
        return !b || Boolean(a!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      })).toBe(true);
      await page.getByTestId("report-sprung").getByRole("link", { name: "Gliederung je Einheit" }).click();
      await expect(page).toHaveURL(/#report-gliederung$/);
      await karte.locator("summary").first().click();
      await expect(rubrik.locator("summary")).toContainText("Absetzung für Abnutzung (bewegliche Wirtschaftsgüter)");
      await expect(rubrik.locator("summary")).toContainText(/200,00\s€/);
      await rubrik.locator("summary").click();
      await expect(rubrik.getByTestId("gliederung-posten")).toContainText(/So gerechnet: 2\.000,00\s€ \/ 10 Jahre = 200,00\s€/);
      await expect(karte.getByTestId("rubrik-AFA")).toHaveCount(0);
    }
  });

  test("Anfahrt erfassen an der Einheit: Entfernung am Objekt speichern, Buchung unter Buchungen, Aufteilung auf zwei Einheiten", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(steuer2.pfadA);
    const dialog = page.getByRole("dialog", { name: "Anfahrt erfassen" });
    await page.getByRole("button", { name: "Anfahrt erfassen" }).click();
    await feld(dialog, "Tag der Fahrt").fill("2026-03-10");
    await feld(dialog, "Grund").selectOption({ label: "Handwerker" });
    await feld(dialog, "Näheres").fill(`Heizung ${lauf}`);
    await feld(dialog, "Entfernung (einfach, km)").fill("23");
    await expect(dialog.getByTestId("anfahrt-rechnung")).toContainText(/2 × 23 km × 0,30\s€ = 13,80\s€/);
    await expect(dialog.getByRole("checkbox", { name: /Entfernung am Objekt speichern/ })).toBeChecked();
    // „weiterer Eintrag“: Grund und Strecke bleiben, der Tag ist leer (sonst stünde dieselbe Fahrt schnell doppelt da).
    await dialog.getByRole("button", { name: "Buchen und weiterer Eintrag", exact: true }).click();
    await expect(feld(dialog, "Tag der Fahrt")).toHaveValue("");
    await expect(feld(dialog, "Näheres")).toHaveValue("");
    await expect(feld(dialog, "Grund").locator("option:checked")).toHaveText("Handwerker");
    await expect(feld(dialog, "Entfernung (einfach, km)")).toHaveValue("23");
    await dialog.getByRole("button", { name: "Abbrechen", exact: true }).click();
    await expect(dialog).toBeHidden();

    // Zweite Fahrt: Entfernung kommt vom Objekt, Betrag auf beide Einheiten geteilt
    await page.reload();
    await page.getByRole("button", { name: "Anfahrt erfassen" }).click();
    await expect(feld(dialog, "Entfernung (einfach, km)")).toHaveValue("23");
    await expect(feld(dialog, "Tag der Fahrt")).not.toHaveValue("");
    await feld(dialog, "Tag der Fahrt").fill("2026-04-02");
    await feld(dialog, "Grund").selectOption({ label: "Zählerablesung" });
    await dialog.getByRole("checkbox", { name: steuer2.b }).check();
    await expect(dialog.getByTestId("anfahrt-rechnung")).toContainText(new RegExp(`${steuer2.a}: 6,90\\s€ · ${steuer2.b}: 6,90\\s€`));
    await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
    await expect(dialog).toBeHidden();

    // Normale Buchungen: an der vollständigen Liste mit Ort-Filter prüfen
    const idA = steuer2.pfadA.split("/").pop();
    await page.goto(`/finanzen?reiter=buchungen&jahr=2026&kategorie=FAHRTKOSTEN&ort=wohnung:${idA}`);
    const zeilen = page.getByRole("main").getByRole("row");
    await expect(zeilen.filter({ hasText: `Anfahrt: Handwerker – Heizung ${lauf}` })).toContainText(/13,80\s€/);
    await expect(zeilen.filter({ hasText: "aufgeteilt auf 2 Einheiten" })).toContainText(/6,90\s€/);
    await page.goto(`${steuer2.pfadObjekt}?reiter=einheiten`);
    await page.getByRole("link", { name: steuer2.b, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: steuer2.b, exact: true })).toBeVisible();
    await page.goto(`${new URL(page.url()).pathname}?reiter=geld`);
    await expect(page.getByRole("main").getByRole("row").filter({ hasText: "Anfahrt: Zählerablesung" })).toContainText(/6,90\s€/);
  });

  test("PDF für den Steuerberater: herunterladen für ein Objekt, am Objekt ablegen und öffnen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/finanzen?reiter=report&rjahr=2026");
    const dialog = page.getByRole("dialog", { name: "PDF für den Steuerberater 2026" });
    const oeffne = () =>
      expect(async () => {
        await page.getByRole("button", { name: "PDF für den Steuerberater" }).click();
        await expect(dialog).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 20_000 });
    await oeffne();
    await waehleOrt(dialog, "Umfang", { eintrag: steuer2.objekt });
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    const datei = await download;
    expect(datei.suggestedFilename()).toMatch(/^Steuerberater_2026_Steuerhaus_.*\.pdf$/);
    expect(await datei.failure()).toBeNull();
    await expect(dialog).toBeHidden();

    // Ablegen: ohne Objekt ein Fehler am Feld, mit Objekt als Dokument
    await oeffne();
    await feld(dialog, "Ausgabe").selectOption("ablegen");
    await dialog.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(dialog.getByText("Ablegen geht nur für ein einzelnes Objekt.").first()).toBeVisible();
    await expect(feld(dialog, "Umfang")).toHaveAttribute("aria-invalid", "true");
    await waehleOrt(dialog, "Umfang", { eintrag: steuer2.objekt });
    await dialog.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.goto(`${steuer2.pfadObjekt}?reiter=dokumente`);
    await page.getByRole("link", { name: `Für den Steuerberater 2026 – ${steuer2.objekt}` }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: `Für den Steuerberater 2026 – ${steuer2.objekt}` })).toBeVisible();
  });

  test("Anfahrt im Folgejahr übernimmt den letzten Kilometersatz mit Hinweis; Überleitung im Steuer-Report", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(steuer2.pfadA);
    await page.getByRole("button", { name: "Anfahrt erfassen" }).click();
    const dialog = page.getByRole("dialog", { name: "Anfahrt erfassen" });
    await feld(dialog, "Tag der Fahrt").fill(`${KM_SATZ_BIS_JAHR + 1}-01-04`);
    await feld(dialog, "Grund").selectOption({ label: "Besichtigung" });
    await expect(dialog.getByTestId("anfahrt-rechnung")).toContainText(`Satz aus ${KM_SATZ_BIS_JAHR} übernommen – bitte prüfen`);
    await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: `Satz aus ${KM_SATZ_BIS_JAHR} übernommen – bitte prüfen` })).toBeVisible();
    await expect(dialog).toBeHidden();
    await page.goto("/einstellungen/steuer");
    await expect(page.getByRole("row").filter({ hasText: String(KM_SATZ_BIS_JAHR + 1) })).toContainText(`aus ${KM_SATZ_BIS_JAHR} übernommen`);

    await page.goto("/finanzen?reiter=report&rjahr=2026");
    const ueberleitung = page.getByTestId("ueberleitung");
    await ueberleitung.locator("summary").click();
    await expect(ueberleitung.locator('[data-schritt="mappe"]')).toBeVisible();
    await expect(ueberleitung.locator('[data-schritt="report"]')).toBeVisible();
    await expect(ueberleitung.locator('[data-schritt="unerklaert"]')).toHaveCount(0);
  });

  test("Auswertungen: Filter Jahr und Objekt, vier Themen mit den Zahlen der Buchungen und des Reports, PDF in der Dateiansicht am Handy", async ({ page }) => {
    await alsAdmin(page);
    await page.locator('aside a[href="/auswertungen"]').click();
    await expect(page.getByRole("heading", { level: 1, name: "Überschuss und Rendite" })).toBeVisible();
    const filter = page.getByTestId("auswertungen-filter");
    const klappe = page.getByRole("button", { name: /^Filter/ });
    if (await klappe.isVisible()) await klappe.click();
    await filter.locator('[name="von"]').selectOption("2026");
    await filter.locator('[name="bis"]').selectOption("2026");
    await filter.getByRole("button", { name: "Anwenden" }).click();
    await expect(page).toHaveURL((u) => u.searchParams.get("von") === "2026" && u.searchParams.get("bis") === "2026");
    if (await klappe.isVisible()) await klappe.click();
    await waehleOrt(filter, "Objekt oder Einheit", { objekt: steuer2.objekt });
    const idObjekt = steuer2.pfadObjekt.split("/").pop();
    await expect(page).toHaveURL((u) => u.searchParams.get("ort") === `wohnobjekt:${idObjekt}` && u.searchParams.get("von") === "2026");

    // Drei Fahrten 2026: 13,80 € + 2 × 6,90 €; ein einzelnes Jahr zeigt die Monate
    const kennzahlen = page.getByTestId("auswertung-kennzahlen");
    await expect(page.getByTestId("auswertung-umfang")).toContainText(steuer2.objekt);
    await expect(kennzahlen).toContainText(/27,60\s€/);
    await expect(kennzahlen).toContainText("Fehlt: ");
    await expect(page.getByTestId("auswertung-verlauf").getByRole("row").filter({ hasText: "Mär" })).toContainText(/13,80\s€/);
    await expect(page.getByTestId("diagramm-verlauf").locator("svg:visible")).toHaveCount(1);

    const reiter = page.getByTestId("reiterleiste");
    await reiter.getByRole("link", { name: "Ausgaben", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ausgaben nach Kategorie" })).toBeVisible();
    await expect(kennzahlen).toContainText("Fahrtkosten");
    await expect(kennzahlen).toContainText(/27,60\s€/);
    await reiter.getByRole("link", { name: "Steuer", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Steuer im Überblick" })).toBeVisible();
    // dazu 200,00 € Abschreibung der Einbauküche
    await expect(kennzahlen).toContainText(/−227,60\s€/);
    await expect(page.getByTestId("auswertung-ergebnis").getByRole("link", { name: /^2026/ })).toHaveAttribute("href", /reiter=report&rjahr=2026/);
    await reiter.getByRole("link", { name: "Darlehen & Vermögen", exact: true }).click();
    await expect(page.getByText("Für diese Auswahl sind weder Darlehen noch vollständige Kaufpreise eingetragen.")).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Steuer im Überblick" })).toBeVisible();

    // PDF: am Rechner die Datei selbst, die Dateiansicht zeigt sie mit Namen und „Zurück“
    const knopf = page.getByRole("link", { name: "PDF erzeugen" });
    const pdf = await page.request.get((await knopf.getAttribute("href"))!);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    const text = (await lesePdf(await pdf.body())).text.replace(/\s+/g, " ");
    expect(text).toContain("Steuer im Überblick");
    expect(text).toContain("Auswertung der erfassten Buchungen, keine Steuerberatung.");
    expect(text).toMatch(/−227,60 €/);
    await page.goto(`/datei/auswertung/steuer/2026-2026/wohnobjekt-${idObjekt}/alle`);
    await expect(page.getByText(/^Auswertung_Steuer-im-Überblick_2026/).first()).toBeVisible();

    // Kachel der Übersicht (Paket „feinschliff“): dieselbe Zahl, der Klick führt zur Auswertung des laufenden Jahres
    await page.goto("/");
    const kachel = page.getByRole("region", { name: "Kennzahlen" }).getByRole("link", { name: /^Überschuss dieses Jahr/ });
    const wert = (await kachel.locator("p").innerText()).trim();
    await kachel.click();
    await expect(page.getByRole("heading", { level: 1, name: "Überschuss und Rendite" })).toBeVisible();
    await expect(kennzahlen.locator("div").filter({ has: page.getByText("Überschuss", { exact: true }) }).locator("dd > span").first()).toHaveText(wert);

    // Handy: nichts scrollt waagerecht
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/auswertungen?von=2022&bis=2026&ort=wohnobjekt:${idObjekt}`);
    await expect(page.getByTestId("diagramm-verlauf").locator("svg:visible")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("Ortsfilter der Buchungen wirkt sofort; ungespeicherte Eingaben im Detailfeld fragen vorher", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/finanzen?reiter=buchungen&jahr=2026&kategorie=FAHRTKOSTEN");
    const filter = page.locator('form[action="/finanzen"]').filter({ has: page.locator('[name="kategorie"]') });
    const klappe = page.getByRole("button", { name: /^Filter/ });
    if (await klappe.isVisible()) await klappe.click();
    const idA = steuer2.pfadA.split("/").pop();
    await waehleOrt(filter, "Ort", { wert: `wohnung:${idA}` });
    await expect(page).toHaveURL((u) => u.searchParams.get("ort") === `wohnung:${idA}` && u.searchParams.get("jahr") === "2026" && u.searchParams.get("kategorie") === "FAHRTKOSTEN");
    await expect(page.getByRole("main").getByText("2 Buchungen im Jahr 2026 (gefiltert)")).toBeVisible();

    await page.getByRole("button", { name: "Buchung anlegen" }).click();
    const neu = page.getByRole("dialog", { name: "Buchung anlegen" });
    await feld(neu, "Betrag").fill("12");
    if (await klappe.isVisible()) await klappe.click();
    await waehleOrt(filter, "Ort", { eintrag: "Alle Objekte" });
    const rueckfrage = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
    await rueckfrage.getByRole("button", { name: "Weiter bearbeiten" }).click();
    await expect(feld(neu, "Betrag")).toHaveValue("12");
    await expect(filter.locator('input[name="ort"]')).toHaveValue(`wohnung:${idA}`);
    await waehleOrt(filter, "Ort", { eintrag: "Alle Objekte" });
    await verwerfen(page);
    await expect(neu).toBeHidden();
    await expect(page).toHaveURL((u) => !u.searchParams.get("ort") && u.searchParams.get("kategorie") === "FAHRTKOSTEN");
  });
});

// Paket „abgleich“: Auszug in einen Bestand, in dem schon alles gebucht ist – eindeutige Miete wird verknüpft, vier
// Grundsteuer-Raten teilen sich die Jahresbuchungen zweier Einheiten bis Rest 0, eine Darlehensrate findet nach der berichtigten
// Nummer ihr Darlehen und wird auf der Seite „Mit Buchungen verknüpfen“ zugeordnet. Beträge je Lauf eindeutig.
test("Kontoabgleich: schon Gebuchtes – Miete automatisch verknüpft, vier Raten mit Jahresbuchungen bis Rest 0, Darlehen nach berichtigter Nummer neu berechnen und Buchungen wählen", async ({ page }) => {
  test.slow();
  await alsAdmin(page);
  const jahr = new Date().getFullYear() - 1;
  const n = parseInt(lauf, 36) % 40_000;
  const euro = (c: number) => `${Math.floor(c / 100).toLocaleString("de-DE")},${String(c % 100).padStart(2, "0")}`;
  const re = (c: number) => new RegExp(`${euro(c).replace(".", "\\.")}\\s€`);
  const gsCent = 400_000 + 8 * n; // je Einheit im Jahr, durch vier teilbar
  const viertel = gsCent / 4;
  const objekt = `Abgleichhaus ${lauf}`;
  const [wa, wb] = [`AA ${lauf}`, `AB ${lauf}`];
  const mieter = `Ada Abgleich${lauf}`;
  const nummer = `60${String(parseInt(lauf, 36) % 100_000_000).padStart(8, "0")}`;

  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Wohnobjekt anlegen" }).first().click();
  await feld(formular(page, "Wohnobjekt anlegen"), "Eigentümergemeinschaft (WEG)").selectOption("nein");
  await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: objekt, "Straße und Hausnummer": "Abgleichweg 2", PLZ: "10115", Ort: "Berlin" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: objekt, exact: true })).toBeVisible();
  const objektPfad = new URL(page.url()).pathname;
  const einheiten: Record<string, string> = {};
  for (const name of [wa, wb]) {
    await page.goto(`${objektPfad}?reiter=einheiten`);
    await page.getByRole("link", { name: "Einheit anlegen" }).click();
    await expect(await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: name }, "Anlegen")).toBeHidden();
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    einheiten[name] = new URL(page.url()).pathname;
  }
  const buche = async (einheit: string, art: "Ausgabe" | "Einnahme", kategorie: string, cent: number, datum: string, beschreibung: string, mitMieter = false) => {
    await page.goto(`${einheiten[einheit]}?reiter=geld`);
    await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
    const d = page.getByRole("dialog", { name: "Buchung anlegen" });
    await d.getByRole("radio", { name: art }).check();
    await feld(d, "Kategorie").selectOption({ label: kategorie });
    await feld(d, "Betrag").fill(euro(cent));
    await feld(d, "Datum").fill(datum);
    await feld(d, "Beschreibung").fill(beschreibung);
    if (mitMieter) await feld(d, "Mietverhältnis").selectOption({ index: 1 });
    await d.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(d).toBeHidden();
  };
  // Grundsteuer je Einheit erfasst und als Jahresbuchung gebucht
  for (const name of [wa, wb]) {
    await page.goto(`${einheiten[name]}?reiter=geld`);
    await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
    await expect(await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: String(jahr), Jahresbetrag: euro(gsCent) }, "Anlegen")).toBeHidden();
    await buche(name, "Ausgabe", "Grundsteuer", gsCent, `${jahr}-11-15`, `Grundsteuer ${jahr}`);
  }
  // Mietverhältnis und Miete von Hand
  await page.goto(`${einheiten[wb]}?reiter=vermietung`);
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
  const mv = formular(page, "Mietverhältnis anlegen");
  await feld(mv, "Beginn").fill(`${jahr}-01-01`);
  await feld(mv, "Kaltmiete (€ im Monat)").fill("430");
  await feld(mv, "Nebenkosten-Vorauszahlung (€ im Monat)").fill("180");
  await feld(mv, "Name").fill(mieter);
  await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(mv).toBeHidden();
  await buche(wb, "Einnahme", "Miete", 43_000, `${jahr}-12-01`, "Miete Dezember", true);
  await buche(wb, "Einnahme", "Nebenkosten-Vorauszahlung", 18_000, `${jahr}-12-01`, "Vorauszahlung Dezember", true);
  // Darlehen mit einem Geschäftszeichen statt der Kontonummer; Zins und Tilgung als Jahresbuchungen
  await page.goto(`${einheiten[wa]}?reiter=geld`);
  await page.getByRole("button", { name: "Darlehen anlegen" }).click();
  await expect(await dialogAbschicken(page, "Darlehen anlegen", { Bank: `Bank ${lauf}`, Darlehensnummer: `GZ-${lauf}`, Darlehensbetrag: "100000" }, "Anlegen")).toBeHidden();
  await buche(wa, "Ausgabe", "Darlehenszinsen", 300_000, `${jahr}-12-31`, `Zinsen ${lauf}`);
  await buche(wa, "Ausgabe", "Tilgung", 164_000, `${jahr}-12-31`, `Tilgung ${lauf}`);

  const kopf = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
  const gs = ["17.02", "15.05", "15.08", "17.11"].map((t) => `${t}.${jahr};Stadtkasse Musterstadt;Grundsteuer ${jahr} ${lauf};-${euro(2 * viertel).replace(".", "")};`);
  await page.goto("/kontoabgleich");
  await page.getByLabel("Kontoauszug (CSV-Datei der Bank)").setInputFiles({
    name: `abgleich-${lauf}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from([kopf, `02.12.${jahr};${mieter};Miete und Nebenkosten;610,00;`, ...gs, `30.11.${jahr};Bank ${lauf};Darl-Leist. ${nummer} Tilg.: 136,65 Zins/Entg: 250,00;-386,65;`].join("\r\n") + "\r\n", "utf8"),
  });
  await page.getByRole("button", { name: "Einlesen" }).click();
  await expect(page).toHaveURL(/\/kontoabgleich\?import=/);
  const importId = new URL(page.url()).searchParams.get("import")!;
  const liste = `/kontoabgleich?import=${importId}`;

  // 1. Miete automatisch verknüpft und ausgewiesen, zurücknehmbar
  await expect(page.locator("[data-zusammenfassung]")).toHaveText("6 Zeilen: 0 gebucht, 1 automatisch verknüpft, 0 schon bekannt, 5 zur Prüfung, 0 übergangen");
  await expect(page.locator("[data-automatisch-verknuepft]")).toContainText("1 Miete war schon gebucht");
  await page.getByRole("link", { name: "Gebuchte und verknüpfte Umsätze dieses Imports" }).click();
  const auto = page.locator("[data-automatisch]");
  await expect(auto).toHaveCount(1);
  await expect(auto).toContainText("automatisch verknüpft");
  await expect(auto.locator("[data-anteile]")).toContainText(/430,00\s€ aus/);
  await expect(auto.getByRole("button", { name: "Zurücknehmen" })).toBeVisible();

  // 2. Vier Grundsteuer-Raten ↔ zwei Jahresbuchungen, der Rest sinkt bis 0
  await page.goto(liste);
  const raten = page.locator("[data-umsatz]").filter({ hasText: `Grundsteuer ${jahr} ${lauf}` });
  for (let i = 0; i < 4; i++) {
    await expect(raten).toHaveCount(4 - i);
    await expect(raten.first().locator("[data-befund-text]")).toContainText(`In den Jahresbuchungen Grundsteuer ${jahr} enthalten`);
    await expect(raten.first().locator("[data-befund-text]")).toContainText(re(2 * gsCent - i * 2 * viertel));
    await raten.first().getByRole("button", { name: "Verknüpfen", exact: true }).click();
    const d = page.getByRole("dialog", { name: "Mit vorhandenen Buchungen verknüpfen" });
    await expect(d.locator("[data-anteil]")).toHaveCount(2);
    if (i === 3) await expect(d).toContainText(/Rest danach 0,00\s€/);
    await d.getByRole("button", { name: "Verknüpfen", exact: true }).click();
    await expect(d).toBeHidden();
  }
  await expect(raten).toHaveCount(0);

  // 3. Darlehen: Nummer nicht gefunden, trotzdem gewarnt; „Buchen“ geht nur mit Rückfrage
  const rate = page.locator("[data-umsatz]").filter({ hasText: nummer });
  await expect(rate).toContainText("nicht gefunden");
  await expect(rate.locator("[data-befund]")).toBeVisible();
  await page.goto(`${einheiten[wa]}?reiter=geld`);
  await page.getByRole("button", { name: /Darlehen .*bearbeiten/ }).first().click();
  await expect(await dialogAbschicken(page, "Darlehen bearbeiten", { Darlehensnummer: nummer }, "Speichern")).toBeHidden();
  await page.goto(liste);
  await page.getByRole("button", { name: "Vorschläge neu berechnen" }).click();
  await expect(page.getByText(/1 Vorschlag neu berechnet/)).toBeVisible();
  await expect(rate).toContainText(`Darlehen über die Nummer ${nummer} erkannt.`);
  await expect(rate.locator("[data-befund-text]")).toContainText(`${jahr} enthalten – noch`);

  // 4. Buchungen selbst wählen: Anteile und Rest; am Handy ohne waagerechten Überlauf
  await page.setViewportSize({ width: 390, height: 844 });
  await rate.getByRole("link", { name: "Andere Buchungen wählen" }).click();
  const f = formular(page, "Mit Buchungen verknüpfen");
  await expect(f.locator("[data-verknuepft-mit]")).toHaveCount(2);
  await expect(f.locator("[data-rest]")).toHaveText(/Summe passt \(386,65\s€\)/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const zins = f.locator("[data-verknuepft-mit]").filter({ hasText: `Zinsen ${lauf}` });
  await zins.getByRole("button", { name: /entfernen$/ }).click();
  await expect(f.locator("[data-verknuepft-mit]")).toHaveCount(1);
  // eine Buchung allein nimmt den ganzen Umsatz auf
  await expect(feld(f, "Anteil dieses Umsatzes")).toHaveValue("386,65");
  await feld(f, "Beschreibung oder Betrag").fill(`Zinsen ${lauf}`);
  await feld(f, "Beschreibung oder Betrag").press("Enter");
  await f.locator("[data-treffer] [data-buchung]").filter({ hasText: `Zinsen ${lauf}` }).getByRole("button", { name: /hinzufügen$/ }).click();
  await expect(f.locator("[data-verknuepft-mit]").filter({ hasText: `Zinsen ${lauf}` }).getByLabel("Anteil dieses Umsatzes")).toHaveValue("250,00");
  await expect(f.locator("[data-verknuepft-mit]").filter({ hasText: `Tilgung ${lauf}` }).getByLabel("Anteil dieses Umsatzes")).toHaveValue("136,65");
  await f.getByRole("button", { name: "Verknüpfen", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`import=${importId}`));
  await expect(rate).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });

  // Rest an der Buchung sichtbar, die ausgeschöpften Jahresbuchungen ohne Vermerk
  await page.goto(`${einheiten[wa]}?reiter=geld`);
  await expect(page.locator('[data-konto-rest="275000"]').filter({ visible: true }).first()).toContainText(/noch 2\.750,00\s€ offen/);

  // 5. Kassenzeichen für zwei Einheiten hinterlegen, ohne einen Umsatz zu buchen
  await page.goto("/kontoabgleich?reiter=zuordnungen");
  await page.getByRole("button", { name: "Für mehrere Einheiten" }).click();
  const h = page.getByRole("dialog", { name: "Kassenzeichen für mehrere Einheiten" });
  await feld(h, "Kassenzeichen bzw. Nummer").fill(`77${nummer}`);
  await waehleOrt(h, "Ort 1", { objekt, einheit: wa });
  await waehleOrt(h, "Ort 2", { objekt, einheit: wb });
  await h.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(h).toBeHidden();
  await expect(page.locator("[data-aufteilung]").filter({ hasText: wa })).toContainText(wb);
});
