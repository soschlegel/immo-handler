// Browser-Durchlauf, Gruppe „oberflaeche“: Detailfeld, Formularseite, Ortsauswahl und Karten am Handy, Ansicht; Fotos als PDF und
// Zuschneiden, Dokumentauswahl, Exposé, Kandidat aus einem Exposé; E-Mail-Versand (nachgestellter SMTP-Server auf 127.0.0.1 mit
// TLS) und Wissen.

import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { sichtbareAktionen, type AktionsArt } from "../src/lib/kopf-aktionen";
import { testPdf } from "../src/server/dienste/test-pdf";
import { leseMime } from "../src/server/mail/test-mime";
import { starteTestSmtp } from "../src/server/mail/test-smtp";
import { expect, oeffneDokumentauswahl, test, waehleDokument, warteAufHydrierung } from "./fixtures";
import { dokumentTitel, lauf, mieterEmail, mieterName, mietverhaeltnisPfad, nachbarName, objektName, wohnungName, wohnungPfad } from "./grundlage";
import { A4_VERHAELTNIS, abMietbeginn, alsAdmin, bildVerhaeltnisse, blattFoto, dialogAbschicken, einheitReiter, reiterLink, feld, formular, FOTO_HOCH, FOTO_KLEIN, FOTO_QUER, inDatenbank, ladeUnfertig, legeInDenEingang, mvReiter, pdfSeiten, PNG, verwerfen, waehleOrt, ladeHoch } from "./hilfen";
import { leseZertifikat } from "./smtp-zertifikat";
import { beginneVersand, type Post } from "./versand-hilfe";

test("Admin lädt ein Foto hoch, trägt Angaben und Energieausweis ein und erzeugt das Exposé als PDF", async ({ page }) => {
  await alsAdmin(page);
  await page.goto(`${wohnungPfad}?reiter=expose`);
  // Die Seite streamt (loading.tsx); die Dateiauswahl braucht den hydrierten Handler.
  await page.waitForLoadState("networkidle");

  await page.getByLabel("Fotos hinzufügen").setInputFiles({ name: "wohnzimmer.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "wohnzimmer" })).toBeVisible();
  await expect(page.getByText("Titelbild", { exact: true })).toBeVisible();
  // Kachel lädt die verkleinerte Vorschau, das Original erst beim Öffnen.
  await expect(page.getByRole("img", { name: "wohnzimmer" })).toHaveAttribute("src", /\/datei\?klein=1$/);

  // Link auf einen Reiter derselben Seite: Dokumente → „Exposé“.
  await einheitReiter(page, "Dokumente & Post");
  await page.getByRole("main").getByText("Fotos der Einheit stehen im Reiter").getByRole("link", { name: "Exposé", exact: true }).click();
  await expect(reiterLink(page, "Exposé")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("img", { name: "wohnzimmer" })).toBeVisible();

  // Miete, Kaution und „frei ab“ sind hier nur zu sehen: Sie stehen am Angebot der Neuvermietung.
  await page.getByRole("link", { name: "Angaben", exact: true }).click();
  await expect(formular(page, "Angebot und Kontakt").getByTestId("expose-angebot")).toContainText("(Vorschlag)");
  const angebot = await dialogAbschicken(page, "Angebot und Kontakt", { "Link zum 3D-Rundgang": "https://rundgang.example.com/durchlauf" }, "Speichern");
  await expect(angebot).toBeHidden();
  await expect(page.getByRole("link", { name: /rundgang\.example\.com/ })).toBeVisible();

  await page.getByRole("button", { name: "Angaben eintragen" }).click();
  const ausweis = page.getByRole("dialog", { name: "Energieausweis eintragen" });
  await feld(ausweis, "Art des Ausweises").selectOption("VERBRAUCH");
  await feld(ausweis, "Endenergiebedarf bzw. -verbrauch").fill("112,5");
  await feld(ausweis, "Wesentlicher Energieträger der Heizung").fill("Gas");
  await feld(ausweis, "Baujahr laut Ausweis").fill("1994");
  await feld(ausweis, "Energieeffizienzklasse").selectOption("D");
  await ausweis.getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(ausweis).toBeHidden();
  await expect(page.getByText("Pflichtangaben aus dem Energieausweis fehlen")).toBeHidden();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exposé erzeugen (PDF)" }).click();
  const datei = await download;
  expect(datei.suggestedFilename()).toMatch(/^Expos.+\.pdf$/);
  const pfad = await datei.path();
  const { readFile } = await import("node:fs/promises");
  expect((await readFile(pfad)).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(page.getByRole("link", { name: /^Exposé .+ \d{2}\.\d{2}\.\d{4}$/ }).first()).toBeVisible();
});

test("Kandidat aus Exposé anlegen, Vorschlag eines Assistenten prüfen und zwei Felder übernehmen, Vergleichsmiete mit Warnung im Rechner", async ({ page, request }) => {
  await alsAdmin(page);
  // Kandidat aus einer Exposé-Datei
  await page.goto("/kaufkandidaten");
  await page.getByRole("button", { name: "Aus Exposé anlegen" }).click();
  const dialog = page.getByRole("dialog", { name: "Kaufkandidat aus Exposé" });
  await dialog.locator('input[type="file"]').setInputFiles({ name: `expose-${lauf}.txt`, mimeType: "text/plain", buffer: Buffer.from(`Exposé ${lauf}\nKaufpreis 199.000 €\nWohnfläche 72,5 m²\n`, "utf8") });
  await dialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/wohnobjekte\/[^/]+\/vorschlaege$/);
  const objektId = new URL(page.url()).pathname.split("/")[2];
  await expect(page.getByRole("link", { name: "Exposé", exact: true }).first()).toBeVisible();

  // Schreib-Key anlegen und als „Assistent“ über REST einen Vorschlag eintragen
  await page.goto("/einstellungen/schnittstellen");
  await page.getByRole("button", { name: "API-Key anlegen" }).first().click();
  const keyDialog = page.getByRole("dialog", { name: "API-Key anlegen" });
  await feld(keyDialog, "Name").fill(`Assistent ${lauf}`);
  await feld(keyDialog, "Rechte").selectOption("WRITE");
  await keyDialog.getByRole("button", { name: "Key anlegen" }).click();
  const key = await keyDialog.getByLabel("API-Key").inputValue();
  const antwort = await request.post("/api/v1/exposevorschlaege", {
    headers: { authorization: `Bearer ${key}` },
    data: { wohnobjektId: objektId, daten: { ort: "Leipzig", wohnflaecheQm: 72.5, kaufpreisCent: 19_900_000, fundstellen: { wohnflaecheQm: "Wohnfläche 72,5 m²" } } },
  });
  expect(antwort.status()).toBe(201);

  // Prüfen: nur Ort und Wohnfläche übernehmen
  await page.goto(`/wohnobjekte/${objektId}/vorschlaege`);
  await page.getByRole("link", { name: "Prüfen und übernehmen" }).click();
  await expect(page.getByText("Von einem Assistenten oder Programm eingetragen")).toBeVisible();
  await expect(page.getByText("„Wohnfläche 72,5 m²“")).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) await box.uncheck();
  await page.getByRole("checkbox", { name: /^Ort/ }).check();
  await page.getByRole("checkbox", { name: /^Wohnfläche/ }).check();
  await page.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(page).toHaveURL(/\/rechner/);
  await expect(page.getByText("00000 Leipzig")).toBeVisible();

  // Vergleichsmiete mit Mietpreisbremse; zu hohe Miete → Warnung im Rechner
  await page.goto(`/wohnobjekte/${objektId}`);
  await page.getByRole("button", { name: "Vergleichsmiete eintragen" }).click();
  const vm = page.getByRole("dialog", { name: "Ortsübliche Vergleichsmiete" });
  await feld(vm, "Vergleichsmiete von (je m²)").fill("8");
  await feld(vm, "bis (je m²)").fill("10");
  await feld(vm, "Mittelwert (je m², optional)").fill("9");
  await vm.getByLabel("Mietpreisbremse gilt hier").check();
  await vm.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(vm).toBeHidden();
  await page.goto(`/wohnobjekte/${objektId}/rechner`);
  await page.getByLabel("Kaltmiete im Monat (€)").fill("2.000");
  const miete = page.getByRole("region", { name: "Miete im Vergleich" });
  await expect(miete.getByRole("alert")).toContainText("über der zulässigen Miete");
  await expect(miete).toContainText("717,75");
});

// Paket „detailfeld“: Einträge mittlerer Größe öffnen neben der Liste, das Formular steht in der Adresse, geänderte
// Felder gehen nicht still verloren; am Handy deckt es alles ab, große Formulare haben eine eigene Seite.
test("Detailfeld neben der Liste: Adresse, Neuladen, Zurück, Rückfrage bei Änderungen, anderer Eintrag; am Handy ganze Seite", async ({ page }) => {
  await alsAdmin(page);
  const [a, b] = [`Detail A ${lauf}`, `Detail B ${lauf}`];
  await page.goto("/aufgaben?prioritaet=DRINGEND");
  const zeile = (titel: string) => page.getByRole("row").filter({ hasText: titel });
  const stift = (titel: string) => page.getByRole("button", { name: `Aufgabe „${titel}“ bearbeiten` });
  const markiert = page.locator("[data-gewaehlt]");
  for (const titel of [a, b]) {
    await page.getByRole("button", { name: "Aufgabe anlegen" }).first().click();
    const neu = page.getByRole("dialog", { name: "Aufgabe anlegen" });
    // Der Filter bleibt in der Adresse.
    await expect(page).toHaveURL(/\?prioritaet=DRINGEND&formular=aufgabe-neu$/);
    await waehleOrt(neu, "Ort", { objekt: objektName, einheit: wohnungName });
    await feld(neu, "Titel").fill(titel);
    await feld(neu, "Priorität").selectOption("DRINGEND");
    await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(neu).toBeHidden();
    await expect(page).toHaveURL(/\?prioritaet=DRINGEND$/);
    // Der neue Eintrag ist in der Liste markiert.
    await expect(markiert).toContainText(titel);
  }

  await stift(a).click();
  const detail = page.getByRole("dialog", { name: "Aufgabe bearbeiten" });
  await expect(detail).toHaveAttribute("data-detailfeld", "neben");
  await expect(feld(detail, "Titel")).toHaveValue(a);
  await expect(page.getByRole("heading", { name: "Aufgabe bearbeiten" })).toBeFocused();
  await expect(zeile(a)).toBeVisible();
  await expect(markiert).toContainText(a);
  await expect(stift(a)).toHaveAttribute("aria-expanded", "true");
  const adresse = page.url();
  expect(adresse).toMatch(/\?prioritaet=DRINGEND&formular=aufgabe:[^&]+$/);

  // Neuladen bleibt, Zurück schließt und gibt den Fokus an die Zeile zurück; der Link führt wieder hin.
  await page.reload();
  await expect(feld(detail, "Titel")).toHaveValue(a);
  await page.goBack();
  await expect(detail).toBeHidden();
  await expect(page).toHaveURL(/\?prioritaet=DRINGEND$/);
  await page.goto(adresse);
  await expect(feld(detail, "Titel")).toHaveValue(a);
  // Ohne Änderungen schließt Escape ohne Rückfrage.
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await expect(stift(a)).toBeFocused();

  // Geänderte Felder: Rückfrage bei anderem Eintrag, Zurück und Link; „Weiter bearbeiten“ behält die Eingabe.
  await stift(a).click();
  await feld(detail, "Titel").fill(`${a} geändert`);
  const frage = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
  const weiter = async () => {
    await expect(frage).toBeVisible();
    await frage.getByRole("button", { name: "Weiter bearbeiten" }).click();
    await expect(frage).toBeHidden();
    await expect(feld(detail, "Titel")).toHaveValue(`${a} geändert`);
    expect(page.url()).toBe(adresse);
  };
  await stift(b).click();
  await weiter();
  await page.goBack();
  await weiter();
  await page.locator('#inhalt a[href="/vertraege"]').first().click();
  await weiter();
  await stift(b).click();
  await verwerfen(page);
  await expect(feld(detail, "Titel")).toHaveValue(b);
  await expect(markiert).toContainText(b);
  await expect(zeile(`${a} geändert`)).toHaveCount(0);

  // Speichern schließt und markiert den Eintrag.
  await feld(detail, "Titel").fill(`${b} neu`);
  await detail.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(detail).toBeHidden();
  await expect(markiert).toContainText(`${b} neu`);

  // Eintrag, den die Ansicht nicht (mehr) zeigt: Hinweis statt leerem Feld
  await page.goto("/aufgaben?prioritaet=NIEDRIG&formular=" + new URL(adresse).searchParams.get("formular"));
  await expect(page.getByText(/^Der Eintrag steht nicht in dieser Ansicht/)).toBeVisible();
  await expect(page).toHaveURL(/\?prioritaet=NIEDRIG$/);

  // Handy: dieselbe Adresse füllt den Bildschirm, Knöpfe ohne Scrollen erreichbar, „Zurück“ führt zur Liste.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(adresse);
  await expect(detail).toHaveAttribute("data-detailfeld", "voll");
  expect((await detail.boundingBox())!.width).toBe(390);
  expect((await detail.boundingBox())!.x).toBe(0);
  await expect(detail.getByRole("button", { name: "Speichern", exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await detail.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(detail).toBeHidden();
  // In der Karte am Handy stecken Bearbeiten und Löschen im Drei-Punkte-Menü.
  await expect(stift(a)).toBeHidden();
  await expect(page.getByRole("button", { name: `Aktionen zu Aufgabe „${a}“` })).toBeVisible();
});

test("Formularseite: eigene Adresse mit Abschnitten, Fehler am Feld, Rückfrage beim Verlassen, danach zurück zum Eintrag", async ({ page }) => {
  await alsAdmin(page);
  await page.goto(`${wohnungPfad}?reiter=vermietung`);
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/mietverhaeltnisse/neu\\?wohnung=${wohnungPfad.split("/").pop()}$`));
  await expect(page.getByRole("navigation", { name: "Abschnitte" }).getByRole("button", { name: "Mieter", exact: true })).toHaveCount(1);
  const neu = formular(page, "Mietverhältnis anlegen");
  await neu.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(feld(neu, "Beginn")).toHaveAttribute("aria-invalid", "true");
  await expect(feld(neu, "Beginn")).toBeFocused();
  await expect(neu.getByRole("button", { name: "Anlegen", exact: true })).toBeInViewport();
  await page.reload();
  await expect(neu).toBeVisible();
  // Ohne Eingaben führt „Abbrechen“ ohne Rückfrage zurück.
  await neu.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}\\?reiter=vermietung$`));

  await page.goto(mietverhaeltnisPfad);
  await page.getByRole("link", { name: "Bearbeiten", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${mietverhaeltnisPfad}/bearbeiten$`));
  const bearbeiten = formular(page, "Mietverhältnis bearbeiten");
  await feld(bearbeiten, "Notiz").fill(`Formularseite ${lauf}`);
  await page.goBack();
  const frage = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
  await expect(frage).toBeVisible();
  await frage.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(feld(bearbeiten, "Notiz")).toHaveValue(`Formularseite ${lauf}`);
  await page.locator("[data-formularseite]").getByRole("link", { name: "Zurück", exact: true }).click();
  await verwerfen(page);
  await expect(page).toHaveURL(new RegExp(`${mietverhaeltnisPfad}$`));
  await expect(page.getByText(`Formularseite ${lauf}`)).toHaveCount(0);

  await page.getByRole("link", { name: "Bearbeiten", exact: true }).click();
  await feld(bearbeiten, "Notiz").fill(`Formularseite ${lauf}`);
  await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${mietverhaeltnisPfad}$`));
  await expect(page.getByText(`Formularseite ${lauf}`).first()).toBeVisible();
});

test.describe("Kette: Fotos am Mietverhältnis", () => {
  test.describe.configure({ mode: "serial" });
  let fotosMvPfad = "";

  test("Drei Fotos am Mietverhältnis als ein PDF ablegen: Reihenfolge ändern, gemischte Auswahl abgelehnt, drei Seiten", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/wohnobjekte");
    await page.getByRole("link", { name: "Haus anlegen" }).first().click();
    await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: `Haus Fotos ${lauf}`, "Straße und Hausnummer": "Fotoweg 1", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
    await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
    await page.goto(`${new URL(page.url()).pathname}?reiter=vermietung`);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
    const mv = formular(page, "Mietverhältnis anlegen");
    await feld(mv, "Beginn").fill("2024-01-01");
    await feld(mv, "Kaltmiete (€ im Monat)").fill("900");
    await feld(mv, "Name").fill(`Fina Foto${lauf}`);
    await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mv).toBeHidden();
    await page.getByRole("link", { name: `Fina Foto${lauf}` }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: `Fina Foto${lauf}` })).toBeVisible();
    fotosMvPfad = new URL(page.url()).pathname;

    await mvReiter(page, "Dokumente & Post");
    const dokumente = page.getByRole("region", { name: "Vertrag und Korrespondenz" });
    await dokumente.getByRole("button", { name: "Hochladen" }).click();
    const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
    await expect(dialog).toHaveAttribute("data-detailfeld", "neben");
    const titel = `Brief aus Fotos ${lauf}`;
    await feld(dialog, "Titel").fill(titel);

    // Foto und PDF gemischt: Meldung, nichts wird abgeschickt.
    await feld(dialog, "Datei").setInputFiles([FOTO_QUER, { name: "brief.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") }]);
    await expect(dialog.getByRole("alert")).toContainText("entweder eine einzelne Datei");
    await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Auswahl entfernen" }).click();
    await expect(dialog.getByRole("alert")).toHaveCount(0);

    // Ein Foto, dann „Seite hinzufügen“ für zwei weitere.
    await feld(dialog, "Datei").setInputFiles(FOTO_QUER);
    await expect(dialog.getByText("Ein Foto bleibt ein Bild.", { exact: false })).toBeVisible();
    const auswahl = page.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "Seite hinzufügen" }).click();
    await (await auswahl).setFiles([FOTO_HOCH, FOTO_KLEIN]);
    await expect(dialog.getByText("3 Fotos werden zu einem PDF mit 3 Seiten.", { exact: false })).toBeVisible();
    const seiten = dialog.getByRole("list", { name: "Seiten" }).getByRole("listitem");
    await expect(seiten).toHaveText([/seite-quer/, /seite-hoch/, /seite-klein/]);

    // Reihenfolge mit der Tastatur: die hohe Seite nach vorn; der Fokus bleibt bei ihr.
    await dialog.getByRole("button", { name: "Seite 2 nach oben" }).press("Enter");
    await expect(seiten).toHaveText([/seite-hoch/, /seite-quer/, /seite-klein/]);
    await expect(dialog.getByRole("button", { name: "Seite 1 nach unten" })).toBeFocused();
    await expect(dialog.getByText("3 Fotos werden zu einem PDF mit 3 Seiten.", { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(dokumente.getByRole("link", { name: titel, exact: true })).toHaveCount(1);
    await dokumente.getByRole("link", { name: titel, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: titel })).toBeVisible();
    expect(await pdfSeiten(page)).toEqual(["hoch", "quer", "quer"]);
  });

  test("Unterschriebenes Exemplar aus zwei Fotos anhängen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto(`${fotosMvPfad}?reiter=vertrag`);
    await expect(page.getByText("Noch kein Mietvertrag erstellt")).toBeVisible();
    await page.getByRole("button", { name: "Unterschriebenen Vertrag kennzeichnen" }).click();
    const dialog = page.getByRole("dialog", { name: "Geltenden, unterschriebenen Vertrag kennzeichnen" });
    await feld(dialog, "Dokument").selectOption("datei");
    await feld(dialog, "Datei oder Foto").setInputFiles([FOTO_QUER, FOTO_HOCH]);
    await expect(dialog.getByText("2 Fotos werden zu einem PDF mit 2 Seiten.", { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Anhängen", exact: true }).click();
    await expect(dialog).toBeHidden();
    const geltend = page.getByTestId("geltender-vertrag");
    await expect(geltend.getByText(/unterschrieben am \d\d\.\d\d\.\d{4}/).first()).toBeVisible();
    // Paket „ansicht“: mit übernommenem Vertrag kein großer Leerzustand mehr, nur der kleine Knopf
    await expect(page.getByText("Noch kein Mietvertrag erstellt")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Mietvertrag erstellen" })).toHaveCount(1);
    await geltend.locator('a[href^="/dokumente/"]').first().click();
    await expect(page).toHaveURL(/\/dokumente\/[^/]+$/);
    expect(await pdfSeiten(page)).toEqual(["quer", "hoch"]);
  });

  test("Foto eines Blatts: Vorschlag zum Zuschneiden, Ecken mit der Tastatur, Original behalten, zwei Seiten als PDF; Kategorie Foto ohne Zuschnitt", async ({ page }) => {
    await alsAdmin(page);
    const dokumente = page.getByRole("region", { name: "Vertrag und Korrespondenz" });
    const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
    const oeffne = async (titel: string) => {
      await page.goto(`${fotosMvPfad}?reiter=dokumente`);
      await dokumente.getByRole("button", { name: "Hochladen" }).click();
      await feld(dialog, "Titel").fill(titel);
    };
    const speichere = async (titel: string) => {
      await ladeHoch(dialog, titel);
      await dokumente.getByRole("link", { name: titel, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: titel })).toBeVisible();
    };
    const blatt = await blattFoto("blatt.jpg");

    // Sicher erkannt: Vorschlag sichtbar, ohne weiteren Schritt gespeichert, Seitenverhältnis des Blatts
    await oeffne(`Zuschnitt ${lauf}`);
    await feld(dialog, "Datei").setInputFiles(blatt);
    await expect(dialog.getByText("Vorschlag: auf das Blatt zugeschnitten und entzerrt.")).toBeVisible();
    await expect(dialog.getByRole("img", { name: "Seite 1 nach dem Zuschneiden" })).toBeVisible();
    // Kategorie „Foto“: kein Blatt, kein Vorschlag; zurück gewählt ist er wieder da
    const kategorie = await feld(dialog, "Kategorie").inputValue();
    await feld(dialog, "Kategorie").selectOption("FOTO");
    await expect(dialog.locator("[data-blatt]")).toHaveCount(0);
    await feld(dialog, "Kategorie").selectOption(kategorie);
    await expect(dialog.getByRole("img", { name: "Seite 1 nach dem Zuschneiden" })).toBeVisible();
    await speichere(`Zuschnitt ${lauf}`);
    const [zugeschnitten] = await bildVerhaeltnisse(page);
    expect(Math.abs(zugeschnitten / A4_VERHAELTNIS - 1)).toBeLessThan(0.01);

    // Original behalten: die Datei bleibt, wie sie war
    await oeffne(`Original ${lauf}`);
    await feld(dialog, "Datei").setInputFiles(blatt);
    await dialog.getByRole("button", { name: "Original behalten: Seite 1" }).click();
    await expect(dialog.getByText("Das Original bleibt.", { exact: true })).toBeVisible();
    await speichere(`Original ${lauf}`);
    const datei = await page.request.get(`/api${new URL(page.url()).pathname}/datei`);
    expect((await datei.body()).equals(blatt.buffer)).toBe(true);

    // Am Handy: nichts erkannt → Hinweis; Ecken von Hand, zweite Seite mit Vorschlag, beides der Reihe nach
    await page.setViewportSize({ width: 390, height: 780 });
    await oeffne(`Zwei Blätter ${lauf}`);
    await feld(dialog, "Datei").setInputFiles([await blattFoto("tisch.jpg", false), blatt]);
    await expect(dialog.getByText("2 Fotos werden zu einem PDF mit 2 Seiten.", { exact: false })).toBeVisible();
    await expect(dialog.getByText("Blatt nicht sicher erkannt – Ecken selbst setzen.", { exact: false })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await dialog.getByRole("button", { name: "Zuschnitt der Reihe nach prüfen" }).click();
    const schere = page.getByRole("dialog", { name: "Zuschneiden: Seite 1 von 2" });
    await expect(schere).toBeVisible();
    expect(await schere.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 780 });
    const griff = schere.getByRole("button", { name: /^Ecke unten rechts: 100 % von links, 100 % von oben/ });
    await griff.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press("Shift+ArrowUp");
    await expect(schere.getByRole("button", { name: /^Ecke unten rechts: 100 % von links, [67]\d % von oben/ })).toBeVisible();
    // Mit dem Finger bzw. der Maus: die Ecke unten links ebenso weit nach oben
    const links = (await schere.getByRole("button", { name: /^Ecke unten links/ }).boundingBox())!;
    const rechts = (await schere.getByRole("button", { name: /^Ecke unten rechts/ }).boundingBox())!;
    const mitte = links.x + links.width / 2;
    await page.mouse.move(mitte, links.y + links.height / 2);
    await page.mouse.down();
    await page.mouse.move(mitte, rechts.y + rechts.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(schere.getByRole("button", { name: /^Ecke unten links: 0 % von links, [67]\d % von oben/ })).toBeVisible();
    await schere.getByRole("button", { name: "Übernehmen und weiter" }).click();
    // Zweite Seite: Vorschlag, um 90° gedreht übernehmen; Escape hätte nur diesen Dialog geschlossen
    const zweite = page.getByRole("dialog", { name: "Zuschneiden: Seite 2 von 2" });
    await zweite.getByRole("button", { name: "Drehen" }).click();
    await zweite.press("Escape");
    await expect(zweite).toBeHidden();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Ecken ändern: Seite 2" }).click();
    await zweite.getByRole("button", { name: "Drehen" }).click();
    await zweite.getByRole("button", { name: "Übernehmen", exact: true }).click();
    await expect(zweite).toBeHidden();
    await expect(dialog.getByText("Zugeschnitten.", { exact: true })).toHaveCount(2);
    await expect(dialog.getByText("2 Fotos werden zu einem PDF mit 2 Seiten.", { exact: false })).toBeVisible();
    await speichere(`Zwei Blätter ${lauf}`);
    const [eins, zwei] = await bildVerhaeltnisse(page);
    expect(eins).toBeGreaterThan(0.75);
    expect(eins).toBeLessThan(1.1);
    expect(Math.abs(zwei * A4_VERHAELTNIS - 1)).toBeLessThan(0.01);
  });

  test("Konto: „Zuschneiden vorschlagen“ aus – das Foto bleibt, der Vorschlag lässt sich übernehmen", async ({ page }) => {
    await alsAdmin(page);
    await page.goto("/konto");
    const schalter = page.getByRole("checkbox", { name: /^Zuschneiden vorschlagen/ });
    await expect(schalter).toBeChecked();
    try {
      await schalter.uncheck();
      await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
      await page.reload();
      await expect(schalter).not.toBeChecked();
      await page.goto(`${fotosMvPfad}?reiter=dokumente`);
      await page.getByRole("region", { name: "Vertrag und Korrespondenz" }).getByRole("button", { name: "Hochladen" }).click();
      const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
      await feld(dialog, "Datei").setInputFiles(await blattFoto("blatt.jpg"));
      await expect(dialog.getByText("Blatt erkannt. Das Original bleibt, bis Sie zuschneiden.")).toBeVisible();
      await expect(dialog.getByRole("img", { name: "Seite 1 nach dem Zuschneiden" })).toHaveCount(0);
      await dialog.getByRole("button", { name: "Vorschlag übernehmen: Seite 1" }).click();
      await expect(dialog.getByRole("img", { name: "Seite 1 nach dem Zuschneiden" })).toBeVisible();
      await dialog.getByRole("button", { name: "Abbrechen", exact: true }).click();
    } finally {
      await page.goto("/konto");
      if (!(await schalter.isChecked())) await schalter.check();
      await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
    }
  });
});

test("Eingang: Fotos als ein PDF ablegen; einzeln abgelegte Fotos nachträglich zusammenfügen", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/eingang");
  const eintraege = page.getByRole("main").getByRole("listitem");
  const dialog = page.getByRole("dialog", { name: "Dateien in den Eingang legen" });
  const lege = async (alsEines: boolean) => {
    await expect(async () => {
      await page.getByRole("button", { name: "Dateien in den Eingang legen" }).click();
      await expect(dialog).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await feld(dialog, "Dateien").setInputFiles([
      { ...FOTO_QUER, name: `quer-${lauf}.png` },
      { ...FOTO_HOCH, name: `hoch-${lauf}.png` },
    ]);
    if (alsEines) {
      await dialog.getByRole("checkbox", { name: /Als ein Dokument \(PDF\) ablegen/ }).check();
      await expect(dialog.getByText("2 Fotos werden zu einem PDF mit 2 Seiten.", { exact: false })).toBeVisible();
    }
    await legeInDenEingang(dialog);
  };

  const vorher = await eintraege.filter({ hasText: /Fotos vom .+\.pdf/ }).count();
  await lege(true);
  await expect(page.getByText("Eine Datei im Eingang abgelegt.")).toBeVisible();
  await expect(eintraege.filter({ hasText: /Fotos vom .+\.pdf/ })).toHaveCount(vorher + 1);

  await lege(false);
  await expect(page.getByText("2 Dateien im Eingang abgelegt.")).toBeVisible();
  await expect(eintraege.filter({ hasText: `quer-${lauf}.png` })).toHaveCount(1);
  const zusammen = page.getByRole("dialog", { name: "Fotos zu einem PDF zusammenfügen" });
  await expect(async () => {
    await page.getByRole("button", { name: "Fotos zu einem PDF zusammenfügen" }).click();
    await expect(zusammen).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  // Vorgewählt in der Reihenfolge, in der sie kamen
  await expect(zusammen.getByRole("list", { name: "Seiten" }).getByRole("listitem")).toHaveText([/quer-/, /hoch-/]);
  // Erst die Vorschaubilder abwarten: Nach dem Zusammenfügen gibt es die einzelnen Fotos nicht mehr (404)
  for (const bild of await zusammen.getByRole("list", { name: "Seiten" }).locator("img").all()) {
    await expect.poll(() => bild.evaluate((b: HTMLImageElement) => b.complete && b.naturalWidth > 0)).toBe(true);
  }
  await feld(zusammen, "Titel (optional)").fill(`Bescheid ${lauf}`);
  await zusammen.getByRole("button", { name: "Zusammenfügen", exact: true }).click();
  await expect(zusammen).toBeHidden();
  await expect(eintraege.filter({ hasText: `Bescheid ${lauf}.pdf` })).toHaveCount(1);
  await expect(eintraege.filter({ hasText: `quer-${lauf}.png` })).toHaveCount(0);
});

// Fotos im Detailfeld: Beleg an der Buchung. Allein gewählte Fotos (ohne andere Eingabe) zählen als Änderung.
test("Buchung mit Beleg aus drei Fotos im Detailfeld: Auswahl geht nicht still verloren, Abschicken, drei Seiten", async ({ page }) => {
  await alsAdmin(page);
  await page.goto(`${wohnungPfad}?reiter=geld`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  const buchung = page.getByRole("dialog", { name: "Buchung anlegen" });
  await expect(buchung).toHaveAttribute("data-detailfeld", "neben");
  await feld(buchung, "Oder neuen Beleg hochladen").setInputFiles([FOTO_QUER, FOTO_HOCH, FOTO_KLEIN]);
  const fertig = buchung.getByText("3 Fotos werden zu einem PDF mit 3 Seiten.", { exact: false });
  await expect(fertig).toBeVisible();
  await buchung.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.getByRole("dialog", { name: "Änderungen verwerfen?" }).getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(fertig).toBeVisible();

  await buchung.getByRole("button", { name: "Seite 3 nach oben" }).click();
  const seiten = buchung.getByRole("list", { name: "Seiten" }).getByRole("listitem");
  await expect(seiten).toHaveText([/seite-quer/, /seite-klein/, /seite-hoch/]);
  await expect(fertig).toBeVisible();
  // Fehler am Feld: Auswahl bleibt
  await buchung.getByRole("radio", { name: "Ausgabe" }).check();
  await feld(buchung, "Kategorie").selectOption({ label: "Versicherung" });
  await buchung.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(feld(buchung, "Betrag")).toHaveAttribute("aria-invalid", "true");
  await expect(seiten).toHaveCount(3);
  await feld(buchung, "Betrag").fill("77,70");
  await feld(buchung, "Beschreibung").fill(`Police aus Fotos ${lauf}`);
  await buchung.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(buchung).toBeHidden();

  await page.goto(`${wohnungPfad}?reiter=dokumente`);
  await page.getByRole("region", { name: "Dokumente" }).getByRole("link", { name: new RegExp(`Police aus Fotos ${lauf}`) }).first().click();
  await expect(page).toHaveURL(/\/dokumente\/[^/]+$/);
  expect(await pdfSeiten(page)).toEqual(["quer", "quer", "hoch"]);
});

// Paket „optik“: Ortsauswahl, Karten am Handy, „Abbrechen“ und „weiterer Eintrag“. Die Buchungen und die Grundsteuer liegen
// an einem eigenen Objekt, damit die Schritte nicht vom Bestand der Datenbank abhängen.
test("Ortsauswahl am Handy: Blatt von unten, Objekt und Einheit wählen, Suche; andere Filter bleiben, ohne Neuladen", async ({ page }) => {
  await alsAdmin(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/belege?steuer=steuerrelevant&sicht=angefallen");
  const bereich = page.getByRole("combobox", { name: "Bereich", exact: true });
  await expect(bereich).toHaveText("Alle Objekte");
  await page.evaluate(() => ((window as unknown as { nichtNeuGeladen?: boolean }).nichtNeuGeladen = true));

  const blatt = page.getByRole("dialog", { name: "Bereich wählen" });
  await expect(async () => {
    await bereich.click();
    await expect(blatt).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  const maße = (await blatt.boundingBox())!;
  expect(maße.x).toBe(0);
  expect(maße.width).toBe(390);
  expect(Math.round(maße.y + maße.height)).toBe(844);
  // Linksbündig, Einheiten sichtbar unter ihrem Objekt eingerückt
  const linksVom = async (wo: Locator) => await wo.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getClientRects()[0].left; });
  const objektZeile = blatt.getByRole("group", { name: objektName, exact: true });
  expect(await linksVom(objektZeile.getByRole("option", { name: wohnungName, exact: true }).locator("span").first())).toBeGreaterThan((await linksVom(objektZeile.locator('[data-wert^="wohnobjekt:"] span').first())) + 12);
  // Einheiten nur mit Kurznamen unter ihrem Objekt
  await expect(blatt.getByRole("group", { name: objektName, exact: true }).getByRole("option", { name: wohnungName, exact: true })).toHaveText(wohnungName);
  // Escape schließt, der Fokus ist wieder am Feld; nichts gewählt.
  await page.keyboard.press("Escape");
  await expect(blatt).toHaveCount(0);
  await expect(bereich).toBeFocused();

  await waehleOrt(page, "Bereich", { objekt: objektName });
  await expect(page).toHaveURL(/bereich=wohnobjekt%3A/);
  await expect(bereich).toHaveText(objektName);
  await bereich.click();
  await blatt.getByRole("combobox", { name: "Objekt oder Einheit suchen" }).fill(`${objektName} ${wohnungName}`);
  await blatt.getByRole("option", { name: wohnungName, exact: true }).click();
  await expect(page).toHaveURL(/bereich=wohnung%3A/);
  expect(new URL(page.url()).searchParams.get("steuer")).toBe("steuerrelevant");
  expect(new URL(page.url()).searchParams.get("sicht")).toBe("angefallen");
  await expect(bereich).toContainText(wohnungName);
  expect(await page.evaluate(() => (window as unknown as { nichtNeuGeladen?: boolean }).nichtNeuGeladen)).toBe(true);
});

test("Grundsteuer am Handy als Karten ohne waagerechtes Scrollen, Bearbeiten im Drei-Punkte-Menü", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/finanzen?reiter=grundsteuer");
  await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
  const neu = page.getByRole("dialog", { name: "Grundsteuer anlegen" });
  await waehleOrt(neu, "Einheit", { objekt: objektName, einheit: wohnungName });
  await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: "2019", Jahresbetrag: "1234,56", Aktenzeichen: `5.0123.004567.8-${lauf}` }, "Anlegen");
  await expect(neu).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const karte = page.getByRole("row").filter({ hasText: `5.0123.004567.8-${lauf}` });
  await expect(karte).toBeVisible();
  const tabelle = page.locator("main table").first();
  expect(await tabelle.evaluate((t) => t.parentElement!.scrollWidth <= t.parentElement!.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // Oben Jahr und Betrag, darunter die Einheit
  const oben = async (text: string | RegExp) => (await karte.getByText(text).first().boundingBox())!;
  const jahr = await oben("2019");
  const betrag = await oben(/1\.234,56/);
  expect(jahr.x).toBeGreaterThanOrEqual(16);
  expect(Math.abs(jahr.y - betrag.y)).toBeLessThan(8);
  expect((await karte.getByRole("link").boundingBox())!.y).toBeGreaterThan(jahr.y + 10);

  const name = `Grundsteuer 2019 ${wohnungName}`;
  const punkte = karte.getByRole("button", { name: `Aktionen zu ${name}` });
  expect((await punkte.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Nach dem Neuladen wirkt der Knopf erst, wenn er bereit ist.
  await expect(async () => {
    if (!(await page.getByRole("menu").isVisible())) await punkte.click();
    await expect(page.getByRole("menu")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole("menuitem")).toHaveText(["Bearbeiten", "Löschen"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(punkte).toBeFocused();
  await punkte.click();
  await page.getByRole("menuitem", { name: `${name} bearbeiten` }).click();
  const bearbeiten = page.getByRole("dialog", { name: "Grundsteuer bearbeiten" });
  await expect(feld(bearbeiten, "Jahr")).toHaveValue("2019");
  await bearbeiten.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(bearbeiten).toBeHidden();
  await expect(punkte).toBeFocused();
  await punkte.click();
  await page.getByRole("menuitem", { name: `${name} löschen` }).click();
  await page.getByRole("dialog", { name: "Grundsteuer löschen?" }).getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(karte).toHaveCount(0);
});

test("„Abbrechen“ verwirft ohne Rückfrage, das Kreuz fragt; „Anlegen und weiterer Eintrag“ behält Ort, Datum und Art", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/finanzen?reiter=buchungen&jahr=alle&kategorie=VERSICHERUNG");
  const oeffnen = page.getByRole("button", { name: "Buchung anlegen" });
  await oeffnen.click();
  const buchung = page.getByRole("dialog", { name: "Buchung anlegen" });
  const frage = page.getByRole("dialog", { name: "Änderungen verwerfen?" });
  // Schon die Wahl des Orts ist eine Eingabe.
  await waehleOrt(buchung, "Ort", { objekt: objektName, einheit: wohnungName });
  await buchung.getByRole("button", { name: "Schließen", exact: true }).click();
  await expect(frage).toBeVisible();
  await frage.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(feld(buchung, "Ort")).toContainText(wohnungName);
  await buchung.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(buchung).toBeHidden();
  await expect(frage).toBeHidden();

  await oeffnen.click();
  await expect(feld(buchung, "Ort")).toHaveText("Bitte wählen");
  await waehleOrt(buchung, "Ort", { objekt: objektName, einheit: wohnungName });
  await buchung.getByRole("radio", { name: "Ausgabe" }).check();
  await feld(buchung, "Kategorie").selectOption("VERSICHERUNG");
  await feld(buchung, "Betrag").fill("31,10");
  await feld(buchung, "Datum").fill("2032-03-04");
  await feld(buchung, "Beschreibung").fill(`Stapel eins ${lauf}`);
  await buchung.getByRole("button", { name: "Anlegen und weiterer Eintrag", exact: true }).click();
  // Das Feld bleibt offen: Ort, Datum und Art stehen noch, Betrag, Kategorie und Beschreibung nicht.
  await expect(feld(buchung, "Betrag")).toHaveValue("");
  await expect(page.getByText("Angelegt", { exact: true })).toBeVisible();
  await expect(buchung).toBeVisible();
  await expect(feld(buchung, "Ort")).toContainText(wohnungName);
  await expect(feld(buchung, "Datum")).toHaveValue("2032-03-04");
  await expect(buchung.getByRole("radio", { name: "Ausgabe" })).toBeChecked();
  await expect(feld(buchung, "Kategorie")).toHaveValue("");
  await expect(feld(buchung, "Beschreibung")).toHaveValue("");
  await expect(page.locator("[data-gewaehlt]")).toContainText(`Stapel eins ${lauf}`);

  await feld(buchung, "Kategorie").selectOption("VERSICHERUNG");
  await feld(buchung, "Betrag").fill("32,20");
  await feld(buchung, "Beschreibung").fill(`Stapel zwei ${lauf}`);
  await buchung.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(buchung).toBeHidden();
  await expect(page.locator("[data-gewaehlt]")).toContainText(`Stapel zwei ${lauf}`);
  // je genau eine Buchung
  for (const n of ["eins", "zwei"]) await expect(page.getByRole("row").filter({ hasText: `Stapel ${n} ${lauf}` })).toHaveCount(1);
  // Neu geöffnet beginnt das Formular wieder leer.
  await oeffnen.click();
  await expect(feld(buchung, "Ort")).toHaveText("Bitte wählen");
});

test("Dokumentauswahl am Handy: suchen, wählen, speichern; Dokumentenliste mit Abschnitten, eingeklappter Fassung und Titelvorschlag", async ({ page }) => {
  await alsAdmin(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
  const liste = page.getByRole("region", { name: "Vertrag und Korrespondenz" });
  const datei = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(`${name} ${lauf}`, "utf8") });
  const lege = async (dateiname: string, datum: string, titel: string | null) => {
    await liste.getByRole("button", { name: "Hochladen", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
    await feld(dialog, "Datei").setInputFiles(datei(dateiname));
    await feld(dialog, "Kategorie").selectOption("KORRESPONDENZ");
    await feld(dialog, "Datum").fill(datum);
    if (titel) await feld(dialog, "Titel").fill(titel);
    else {
      // Vorschlag aus Dateiname und Ort: erst nach dem Knopf steht er im Feld
      await expect(dialog.getByTestId("titel-vorschlag")).toContainText(`Nebenkostenabrechnung 2021 – ${wohnungName}`);
      await expect(feld(dialog, "Titel")).toHaveValue("");
      await dialog.getByRole("button", { name: "Vorschlag übernehmen", exact: true }).click();
      await expect(feld(dialog, "Titel")).toHaveValue(`Nebenkostenabrechnung 2021 – ${wohnungName}`);
    }
    await ladeHoch(dialog);
  };
  const technisch = `Nebenkostenabrechnung_2022_${lauf}`;
  await lege(`a-${lauf}.txt`, "2023-10-26", technisch);
  await lege(`b-${lauf}.txt`, "2023-10-28", technisch);
  await lege("Nebenkostenabrechnung_2021.txt", "2022-11-02", null);
  for (const n of [1, 2, 3, 4, 5, 6]) await lege(`brief-${n}-${lauf}.txt`, `2023-0${n}-15`, `Brief ${n} ${lauf}`);

  // Liste: Abschnitte, Suche (öffnet die Jahre), ältere Fassung eingeklappt und einzeln erreichbar
  await expect(liste.getByRole("rowheader", { name: /^Verträge/ })).toBeVisible();
  await expect(liste.getByRole("rowheader", { name: /^Schreiben/ })).toBeVisible();
  const suche = liste.getByRole("searchbox", { name: "Dokumente durchsuchen" });
  await suche.fill(technisch);
  await expect(liste.getByRole("link", { name: technisch, exact: true })).toHaveCount(1);
  await expect(liste.getByRole("rowheader", { name: /^Schreiben/ })).toHaveCount(0);
  await liste.getByRole("button", { name: "1 ältere Fassung", exact: true }).click();
  await expect(liste.getByRole("link", { name: technisch, exact: true })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // Abschnitt „Schreiben“ (Paket „objektseite“): fünf Einträge, der Rest klappt auf, der Knopf behält den Fokus
  await suche.fill("");
  const schreiben = liste.locator('[data-abschnitt="schreiben"]');
  await expect(schreiben.locator("[data-dokument]")).toHaveCount(5);
  const mehr = schreiben.getByRole("button", { name: /^Weitere \d+ .*anzeigen/ });
  await expect(mehr).toHaveAttribute("aria-expanded", "false");
  await mehr.press("Enter");
  await expect(schreiben.getByRole("link", { name: `Brief 1 ${lauf}`, exact: true })).toBeVisible();
  await expect(schreiben.getByRole("button", { name: /^Weniger anzeigen/ })).toBeFocused();

  // Titelvorschläge gesammelt: nichts ist vorausgewählt, erst „Übernehmen“ speichert
  await liste.getByRole("button", { name: /^Titel für \d+ Dokumente? vorschlagen$/ }).click();
  const titel = page.getByRole("dialog", { name: "Titel vorschlagen" });
  await expect(titel.getByRole("textbox", { name: `Neuer Titel für „${technisch}“` }).first()).toHaveValue(`Nebenkostenabrechnung 2022 – ${wohnungName}`);
  await expect(titel.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await titel.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(titel).toBeHidden();

  // Beleg einer Buchung über die Auswahl: Blatt von unten, suchen, wählen, speichern
  await page.goto(`${wohnungPfad}?reiter=geld`);
  await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
  const buchung = page.getByRole("dialog", { name: "Buchung anlegen" });
  await buchung.getByRole("radio", { name: "Ausgabe" }).check();
  await feld(buchung, "Kategorie").selectOption({ label: "Instandhaltung" });
  await feld(buchung, "Betrag").fill("12");
  await feld(buchung, "Datum").fill("2023-04-20");
  await feld(buchung, "Beschreibung").fill(`Auswahl ${lauf}`);
  const offen = await oeffneDokumentauswahl(feld(buchung, "Beleg"));
  await expect(offen).toHaveAttribute("data-dokumentliste", "blatt");
  await page.keyboard.press("Escape");
  await expect(offen).toHaveCount(0);
  await expect(buchung).toBeVisible();
  await waehleDokument(feld(buchung, "Beleg"), `Brief 4 ${lauf}`);
  await buchung.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(buchung).toBeHidden();
  const wohnungId = wohnungPfad.split("/").pop()!;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/finanzen?reiter=buchungen&ort=${encodeURIComponent(`wohnung:${wohnungId}`)}`);
  await page.getByRole("row").filter({ hasText: `Auswahl ${lauf}` }).locator('a[href^="/dokumente/"]').first().click();
  await expect(page.getByRole("heading", { level: 1, name: `Brief 4 ${lauf}` })).toBeVisible();
});

test("Ansicht: „Eigenheim“ blendet Vermietung aus, Seiten bleiben erreichbar, „Beides anzeigen“; Zeile der Einheit ist ganz ein Link", async ({ page }) => {
  await alsAdmin(page);
  const menue = page.getByRole("complementary").getByRole("navigation", { name: "Hauptnavigation" });
  const nutzer = page.getByRole("complementary").getByRole("button", { name: /^TA/ });
  const waehle = async (ansicht: "Eigenheim" | "Vermietung" | "Beides") => {
    await nutzer.click();
    const wahl = page.getByRole("complementary").getByRole("group", { name: "Ansicht" });
    await wahl.getByRole("button", { name: ansicht, exact: true }).click();
    await expect(wahl.getByRole("button", { name: ansicht, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(`Ansicht: ${ansicht}`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(wahl).toHaveCount(0);
  };
  try {
    await expect(menue.locator('a[href="/mieter"]')).toBeVisible();
    await waehle("Eigenheim");
    await expect(menue.locator('a[href="/mieter"]')).toHaveCount(0);
    await expect(menue.locator('a[href="/abrechnungen?art=HAUSGELD"]')).toBeVisible();
    await expect(page.getByText("Kaltmiete im Monat")).toHaveCount(0);

    // Direkt geöffnet erscheint die Seite ganz normal, mit Hinweis
    await page.goto(mietverhaeltnisPfad);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(mieterName);
    await expect(page.getByText("in Ihrer Ansicht „Eigenheim“ ausgeblendet")).toBeVisible();

    // Die Einheit zeigt „Nutzung“ ohne Mieter; ein Klick irgendwo in die Zeile führt zu ihr
    await page.goto("/wohnungen");
    const zeile = page.getByRole("row").filter({ has: page.locator(`a[href="${wohnungPfad.split("?")[0]}"]`) });
    await expect(zeile.getByRole("link")).toHaveCount(1);
    await expect(zeile).toContainText("vermietet");
    await expect(zeile).not.toContainText(mieterName);
    await zeile.click(); // Mitte der Zeile, nicht der Titel
    await expect(page).toHaveURL((u) => u.pathname === wohnungPfad.split("?")[0]);
    await expect(reiterLink(page, "Nutzung")).toBeVisible();
    await expect(reiterLink(page, "Exposé")).toHaveCount(0);

    // Zurück auf „Beides“ über den Hinweis
    await page.goto("/mieter");
    await page.getByRole("button", { name: "Beides anzeigen" }).click();
    await expect(menue.locator('a[href="/mieter"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Beides anzeigen" })).toHaveCount(0);

    // Mit der Tastatur: Der Titel der Zeile hat den Fokus, Eingabe öffnet
    const mieter = page.locator(`tr a[href="${mietverhaeltnisPfad.split("?")[0]}"]`);
    await mieter.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL((u) => u.pathname === mietverhaeltnisPfad.split("?")[0]);
  } finally {
    // Die Wahl gehört zum Test-Admin und bliebe für den nächsten Durchlauf stehen.
    await page.goto("/konto");
    const beides = page.getByRole("radio", { name: /^Beides/ });
    if (!(await beides.isChecked())) await beides.click();
    await expect(menue.locator('a[href="/mieter"]')).toBeVisible();
  }
});

test("E-Mail-Versand: Versandwege am Eigentümer, Standard am Objekt, Schreiben mit Vorschau senden, Vermerk am Schreiben; Auftrag an den Handwerker; Antwort auf eine E-Mail", async ({ page }) => {
  const smtp = await starteTestSmtp({ zertifikat: leseZertifikat(), sicherheit: "TLS", benutzer: "app", passwort: "smtp-passwort" });
  const post = () => smtp.zustand.mails.map((m) => ({ an: m.an, ...leseMime(m.roh) }));
  const vorschau = page.getByTestId("mail-vorschau");
  const mieterin = `Mia Mail${lauf}`;
  const adresse = `mia-${lauf}@example.com`;
  const einheit = `MV ${lauf}`;
  const [eigentuemer, objekt] = [randomUUID(), randomUUID()];
  const karte = page.getByTestId("versandwege");
  const legeWegAn = async (werte: Record<string, string>) => {
    await karte.getByRole("button", { name: "Anlegen", exact: true }).click();
    const f = formular(page, "Versandweg anlegen");
    for (const [name, wert] of Object.entries({ Server: "localhost", Port: String(smtp.port), Benutzername: "app", Passwort: "smtp-passwort", ...werte })) await feld(f, name).fill(wert);
    await f.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(f).toBeHidden();
    await expect(karte.locator(`[data-versandweg="${werte.Bezeichnung}"]`).getByText("nutzbar", { exact: true })).toBeVisible();
  };
  try {
    await alsAdmin(page);
    await inDatenbank([
      ['INSERT INTO "Eigentuemer" (id, name, anschrift, "geaendertAm") VALUES ($1, $2, $3, now())', [eigentuemer, `Otto Obermieter ${lauf}`, "Musterweg 1, 12345 Musterstadt"]],
      ['INSERT INTO "Wohnobjekt" (id, name, strasse, plz, ort, "geaendertAm") VALUES ($1, $2, $3, $4, $5, now())', [objekt, `Mailhaus ${lauf}`, "Musterweg 2", "12345", "Musterstadt"]],
      ['INSERT INTO "Eigentumsanteil" (id, "eigentuemerId", "wohnobjektId", "anteilProzent") VALUES ($1, $2, $3, 100)', [randomUUID(), eigentuemer, objekt]],
    ]);
    // Ohne Versandweg sagt die Liste, was fehlt
    await page.goto("/postfach/gesendet");
    await expect(page.getByText("Es gibt keinen Versandweg, den Sie nutzen können")).toBeVisible();

    // Zwei Versandwege am Eigentümer, Testnachricht
    await page.goto(`/eigentuemer/${eigentuemer}`);
    await legeWegAn({ Bezeichnung: "SMTP Verwaltung", Absenderadresse: "verwaltung@example.com", Absendername: "Verwaltung Müller" });
    expect(await page.content()).not.toContain("smtp-passwort");
    await karte.getByRole("button", { name: "Testnachricht an mich" }).click();
    await expect(page.getByText(/^Gesendet an /)).toBeVisible();
    expect(post()).toHaveLength(1);
    await legeWegAn({ Bezeichnung: "Büro", Absenderadresse: "buero@example.com" });

    // Standard am Objekt, Auswahl nach Eigentümer gruppiert
    await page.goto(`/wohnobjekte/${objekt}`);
    const standard = page.getByTestId("objekt-versandweg");
    await standard.getByRole("button", { name: "Standard festlegen" }).click();
    const wahl = page.getByRole("dialog", { name: "Standard-Versandweg" });
    await expect(wahl.locator(`optgroup[label="Otto Obermieter ${lauf}"] option`)).toHaveCount(2);
    await feld(wahl, "Versandweg").selectOption({ label: "SMTP Verwaltung – verwaltung@example.com" });
    await wahl.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(wahl).toBeHidden();
    await expect(standard).toContainText("SMTP Verwaltung");

    // Mietverhältnis mit Rückstand und Zahlungserinnerung
    const jetzt = new Date();
    await page.getByRole("link", { name: "Einheit anlegen" }).click();
    await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit, "Wohnfläche (m²)": "50" }, "Anlegen");
    await page.getByRole("link", { name: einheit, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
    const einheitPfad = new URL(page.url()).pathname;
    await page.goto(`${einheitPfad}?reiter=vermietung`);
    await page.getByRole("link", { name: "Mietverhältnis anlegen" }).click();
    const mv = formular(page, "Mietverhältnis anlegen");
    await feld(mv, "Beginn").fill(`${jetzt.getFullYear() - 1}-01-01`);
    await abMietbeginn(mv);
    await feld(mv, "Kaltmiete (€ im Monat)").fill("500");
    await feld(mv, "Name").fill(mieterin);
    await feld(mv, "E-Mail").fill(adresse);
    await mv.getByRole("button", { name: "Anlegen", exact: true }).click();
    await expect(mv).toBeHidden();
    await page.getByRole("link", { name: mieterin }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: mieterin })).toBeVisible();
    const mvPfad = new URL(page.url()).pathname;
    await mvReiter(page, "Geld");
    const mahnungen = page.getByRole("region", { name: "Zahlungserinnerungen und Mahnungen" });
    await mahnungen.getByRole("button", { name: "Zahlungserinnerung erstellen" }).click();
    const dialog = page.getByRole("dialog", { name: "Zahlungserinnerung erstellen" });
    await dialog.getByRole("button", { name: "PDF erzeugen", exact: true }).click();
    await expect(dialog).toBeHidden();

    // Entwurf → fremde Adresse wird hervorgehoben → Vorschau → senden
    const erinnerung = mahnungen.locator('[data-mahnschreiben="ERINNERUNG"]');
    await erinnerung.getByRole("button", { name: "Per E-Mail senden" }).click();
    await expect(page).toHaveURL(/\/postfach\/gesendet\/[^/?]+$/);
    const entwurf = page.getByRole("form", { name: "E-Mail-Entwurf" });
    await expect(feld(entwurf, "An")).toHaveValue(adresse);
    await expect(feld(entwurf, "Betreff")).toHaveValue(`Schreiben zu Ihrem Mietkonto – ${einheit}`);
    await expect(page.getByRole("button", { name: "Jetzt senden" })).toHaveCount(0);
    await expect(feld(entwurf, "Versandweg").locator("option:checked")).toHaveText(/^SMTP Verwaltung/);
    await feld(entwurf, "An").fill(`${adresse}, fremd@example.com`);
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await expect(vorschau).toContainText("Verwaltung Müller <verwaltung@example.com>");
    await expect(vorschau).toContainText("fremd@example.com steht nicht in den Stammdaten");
    await vorschau.getByRole("link", { name: "Bearbeiten" }).click();
    await feld(entwurf, "An").fill(adresse);
    await feld(entwurf, "Text").fill("Guten Tag,\n\nGrüße aus dem Durchlauf: ä ö ü ß");
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await expect(vorschau).toContainText("Grüße aus dem Durchlauf");
    await expect(vorschau.getByText("nicht in den Stammdaten")).toHaveCount(0);
    await expect(vorschau.getByRole("list", { name: "Anhänge" }).getByRole("listitem")).toHaveCount(1);
    expect(post()).toHaveLength(1); // bis hierher ging nichts hinaus
    await vorschau.getByRole("button", { name: "Jetzt senden" }).click();
    await expect(page.getByTestId("mail-gesendet")).toContainText("Gesendet am");
    await expect(page).toHaveURL(/\/postfach\/gesendet\/[^/?]+$/);
    const schreiben = post().at(-1)!;
    expect([schreiben.an, schreiben.text, schreiben.anhaenge.length]).toEqual([[adresse], "Guten Tag,\n\nGrüße aus dem Durchlauf: ä ö ü ß", 1]);
    expect(schreiben.anhaenge[0].inhalt.subarray(0, 5).toString()).toBe("%PDF-");

    // Vermerk am Schreiben und in der Dokumentenliste; „versendet“ bleibt beim Menschen, ist aber vorbelegt
    await page.goto(`${mvPfad}?reiter=geld`);
    await expect(erinnerung.locator("[data-versandvermerk]")).toContainText(new RegExp(`an ${adresse} \\(von .+ über „SMTP Verwaltung“, verwaltung@example\\.com\\)`));
    await expect(erinnerung).not.toContainText("versendet am");
    await erinnerung.getByRole("button", { name: "Als versendet vermerken" }).click();
    const vermerken = page.getByRole("dialog", { name: "Als versendet vermerken" });
    await expect(feld(vermerken, "Weg")).toHaveValue("EMAIL");
    await vermerken.getByRole("button", { name: "Abbrechen", exact: true }).click();
    await mvReiter(page, "Dokumente & Post");
    await expect(page.getByRole("region", { name: "Vertrag und Korrespondenz" }).locator("[data-versandvermerk]")).toContainText("per E-Mail gesendet am");

    // Auftrag an den Handwerker: Name des Mieters nur mit Haken
    const mvId = mvPfad.split("/").pop()!;
    const ids = { kontakt: randomUUID(), schaden: randomUUID(), email: randomUUID() };
    await inDatenbank([
      ['INSERT INTO "Kontakt" (id, rolle, name, email, "fuerAlleObjekte", "geaendertAm") VALUES ($1, $2, $3, $4, true, now())', [ids.kontakt, "HANDWERKER", `Rolf Rohr${lauf}`, `rohr-${lauf}@example.com`]],
      ['INSERT INTO "Schaden" (id, "wohnungId", "mietverhaeltnisId", titel, beschreibung, "gemeldetAm", "kontaktId", "geaendertAm") VALUES ($1, $2, $3, $4, $5, now(), $6, now())', [ids.schaden, einheitPfad.split("/").pop(), mvId, `Hahn tropft ${lauf}`, "Dichtung defekt", ids.kontakt]],
      [
        'INSERT INTO "Email" (id, "gmailId", "threadId", von, "vonAdresse", an, betreff, datum, text, "messageId", "mietverhaeltnisId", "geaendertAm") VALUES ($1, $1, $1, $2, $3, $4, $5, now(), $6, $7, $8, now())',
        [ids.email, `${mieterin} <${adresse}>`, adresse, "verwaltung@example.com", `Frage ${lauf}`, "Wann kommt der Handwerker?", `<frage-${lauf}@example.com>`, mvId],
      ],
    ]);
    await page.goto(`/schaeden/${ids.schaden}`);
    await page.getByRole("button", { name: "Auftrag per E-Mail" }).click();
    await formular(page, "Auftrag per E-Mail").getByRole("button", { name: "Entwurf öffnen" }).click();
    await expect(feld(entwurf, "An")).toHaveValue(`rohr-${lauf}@example.com`);
    expect(await feld(entwurf, "Text").inputValue()).not.toContain(mieterin);
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await vorschau.getByRole("button", { name: "Jetzt senden" }).click();
    await expect(page.getByTestId("mail-gesendet")).toBeVisible();
    expect(post().at(-1)).toMatchObject({ an: [`rohr-${lauf}@example.com`], text: expect.stringContaining("Dichtung defekt") });

    // Antwort mit Zitat auf Wunsch und Bezug zur E-Mail
    await page.goto(`/postfach/${ids.email}`);
    await page.getByRole("button", { name: "Antworten", exact: true }).click();
    await expect(feld(entwurf, "Betreff")).toHaveValue(`Re: Frage ${lauf}`);
    await feld(entwurf, "Versandweg").selectOption({ label: await feld(entwurf, "Versandweg").locator("option", { hasText: "Büro" }).innerText() });
    await feld(entwurf, "Text").fill("Am Montag.");
    await entwurf.getByRole("button", { name: "Ursprüngliche Nachricht zitieren" }).click();
    await expect(feld(entwurf, "Text")).toHaveValue(/Am Montag\.[\s\S]*> Wann kommt der Handwerker\?/);
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await vorschau.getByRole("button", { name: "Jetzt senden" }).click();
    await expect(page.getByTestId("mail-gesendet")).toBeVisible();
    const antwort = post().at(-1)!;
    expect(smtp.zustand.mails.at(-1)!.von).toBe("buero@example.com");
    expect([antwort.kopf("in-reply-to"), antwort.kopf("references"), antwort.kopf("subject")]).toEqual([`<frage-${lauf}@example.com>`, `<frage-${lauf}@example.com>`, `Re: Frage ${lauf}`]);
    await page.goto(`/postfach/${ids.email}`);
    await expect(page.getByRole("region", { name: /^Antworten aus der App/ })).toContainText(`Re: Frage ${lauf}`);

    // Liste „Gesendet“ über den Reiter, am Handy ohne waagerechtes Scrollen
    await page.goto("/postfach");
    await page.locator('a[href="/postfach/gesendet"]').first().click();
    await expect(page.getByRole("link", { name: `Re: Frage ${lauf}` })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.setViewportSize({ width: 1280, height: 720 });
    expect(post()).toHaveLength(4);
  } finally {
    // Der Server ist danach weg; ohne Versandwege beginnt der nächste Durchlauf wie dieser.
    await inDatenbank([['DELETE FROM "Versandweg" WHERE "eigentuemerId" = $1', [eigentuemer]]]);
    await smtp.schliessen();
  }
});

/** Dokument über den Dialog der Einheit hochladen, damit eine echte Datei in der Ablage liegt. */
async function ladePdfHoch(page: Page, post: Post, titel: string) {
  await page.goto(`/wohnungen/${post.ids.wohnung}?reiter=dokumente`);
  await page.getByRole("region", { name: "Dokumente" }).getByRole("button", { name: "Hochladen" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Dokument hochladen" });
  await feld(dialog, "Titel").fill(titel);
  await feld(dialog, "Datei").setInputFiles({ name: `${titel}.pdf`, mimeType: "application/pdf", buffer: testPdf(titel) });
  await ladeHoch(dialog, titel);
}

test("Dokumente per E-Mail: aus der Liste, Adressen übernehmen, zweites Dokument anhängen, Vermerk; aus der Dateiansicht am Handy; Nachweise ohne Knopf", async ({ page }) => {
  const post = await beginneVersand("D");
  const entwurf = page.getByRole("form", { name: "E-Mail-Entwurf" });
  const vorschau = page.getByTestId("mail-vorschau");
  const [eins, zwei] = [`Hausordnung ${lauf}`, `Energieausweis ${lauf}`];
  try {
    await alsAdmin(page);
    await ladePdfHoch(page, post, eins);
    await ladePdfHoch(page, post, zwei);
    await page.getByRole("button", { name: `${eins} per E-Mail senden` }).click();
    await expect(page).toHaveURL(/\/postfach\/gesendet\/[^/?]+$/);
    await expect(feld(entwurf, "An")).toHaveValue("");
    await expect(feld(entwurf, "Betreff")).toHaveValue(eins);
    const wahl = entwurf.getByRole("group", { name: "Hinterlegte Adressen" });
    await expect(wahl.getByRole("button")).toHaveCount(3);
    await wahl.getByRole("button", { name: /^HV .*Hausverwaltung/ }).click();
    await wahl.getByRole("button", { name: /^Mia / }).click();
    await wahl.getByRole("button", { name: /^Mia / }).click(); // nicht doppelt
    await expect(feld(entwurf, "An")).toHaveValue(`${post.adressen.hv}, ${post.adressen.mia}`);
    await entwurf.getByRole("button", { name: "Entwurf speichern" }).click();
    await expect(page.getByText("Entwurf gespeichert")).toBeVisible();

    await page.getByRole("button", { name: "Dokument anhängen" }).click();
    const dialog = page.getByRole("dialog", { name: "Dokument anhängen" });
    await waehleDokument(feld(dialog, "Dokument"), zwei);
    await dialog.getByRole("button", { name: "Anhängen", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("list", { name: "Anhänge" }).getByRole("listitem")).toHaveCount(2);
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await expect(vorschau).toContainText("(Hausverwaltung)");
    expect(post.mails()).toHaveLength(0);
    await vorschau.getByRole("button", { name: "Jetzt senden" }).click();
    await expect(page.getByTestId("mail-gesendet")).toContainText("Gesendet am");
    expect(post.mails().map((m) => [m.an, m.anhaenge.length])).toEqual([[[post.adressen.hv, post.adressen.mia], 2]]);

    // Vermerk an beiden Dokumenten in der Liste der Einheit
    await page.goto(`/wohnungen/${post.ids.wohnung}?reiter=dokumente`);
    await expect(page.locator("[data-versandvermerk]")).toHaveCount(2);

    // Dateiansicht am Handy: Knopf im Kopf, nichts läuft über den Rand
    const id = (await page.getByRole("link", { name: eins, exact: true }).getAttribute("href"))!.split("/").pop();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.goto(`/datei/dokument/${id}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.getByRole("button", { name: "Per E-Mail senden" }).click();
    await expect(page.getByText("Ein angehängtes Dokument ging schon einmal hinaus")).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 720 });

    // Ein geschütztes Dokument bietet das Senden nirgends an
    const nachweis = randomUUID();
    await inDatenbank([['INSERT INTO "Dokument" (id, titel, kategorie, dateiname, "mimeTyp", groesse, sha256, "mietverhaeltnisId", geschuetzt, "geaendertAm") SELECT $1, $2, \'SONSTIGES\', \'n.pdf\', "mimeTyp", groesse, sha256, $3, true, now() FROM "Dokument" WHERE id = $4', [nachweis, `Nachweis ${lauf}`, post.ids.mv, id]]]);
    for (const pfad of [`/dokumente/${nachweis}`, `/datei/dokument/${nachweis}`]) {
      await page.goto(pfad);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("button", { name: /E-Mail/ })).toHaveCount(0);
    }
  } finally {
    await post.beenden();
  }
});

test("Dokumente per E-Mail: Nebenkostenabrechnung an beide Mieter, Status bleibt und wird danach angeboten; Mietangebot an den Interessenten mit Vermerk", async ({ page }) => {
  const post = await beginneVersand("N");
  const entwurf = page.getByRole("form", { name: "E-Mail-Entwurf" });
  const vorschau = page.getByTestId("mail-vorschau");
  const vorlage = `Vorlage ${lauf}`;
  const ids = { abrechnung: randomUUID(), dokument: randomUUID(), neuvermietung: randomUUID(), interessent: randomUUID(), schreiben: randomUUID() };
  try {
    await alsAdmin(page);
    await ladePdfHoch(page, post, vorlage);
    await inDatenbank([
      ['INSERT INTO "Abrechnung" (id, art, jahr, "zeitraumVon", "zeitraumBis", "wohnungId", "mietverhaeltnisId", "umlagefaehigCent", "vorauszahlungenCent", "ergebnisCent", "geaendertAm") VALUES ($1, \'NEBENKOSTEN\', 2024, \'2024-01-01\', \'2024-12-31\', $2, $3, 120000, 100000, 20000, now())', [ids.abrechnung, post.ids.wohnung, post.ids.mv]],
    ]);
    // Ohne PDF erklärt der Knopf, wo es entsteht
    await page.goto(`/abrechnungen/${ids.abrechnung}`);
    await page.getByRole("button", { name: "Per E-Mail senden – gesperrt" }).click();
    await expect(page.getByRole("dialog", { name: "Noch kein Schreiben als PDF" }).getByRole("link", { name: "Schreiben erzeugen" })).toHaveAttribute("href", `/abrechnungen/${ids.abrechnung}/nebenkosten?schritt=ergebnis`);

    // Schreiben, wie es „Schreiben erzeugen (PDF)“ ablegt
    await inDatenbank([
      ['INSERT INTO "Dokument" (id, titel, kategorie, dateiname, "mimeTyp", groesse, sha256, "abrechnungId", "abrechnungsRolle", "geaendertAm") SELECT $1, $2, \'ABRECHNUNG\', \'Betriebskostenabrechnung_2024.pdf\', "mimeTyp", groesse, sha256, $3, \'ANSCHREIBEN\', now() FROM "Dokument" WHERE titel = $4', [ids.dokument, `Betriebskostenabrechnung 2024 ${lauf}`, ids.abrechnung, vorlage]],
      ['INSERT INTO "AuditLog" (id, kanal, aktion, "objektArt", "objektId", details) VALUES ($1, \'WEB\', \'exportieren\', \'Abrechnung\', $2, $3)', [randomUUID(), ids.abrechnung, JSON.stringify({ dokumentId: ids.dokument })]],
    ]);
    await page.goto(`/abrechnungen/${ids.abrechnung}`);
    await expect(page.getByRole("button", { name: "Als versendet markieren" })).toHaveCount(0);
    await page.getByRole("button", { name: "Per E-Mail senden", exact: true }).click();
    await expect(feld(entwurf, "Betreff")).toHaveValue(`Nebenkostenabrechnung – ${post.einheit}`);
    expect((await feld(entwurf, "An").inputValue()).split(", ").sort()).toEqual([post.adressen.max, post.adressen.mia]);
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await vorschau.getByRole("button", { name: "Jetzt senden" }).click();
    await expect(page.getByTestId("mail-gesendet")).toContainText("Die Abrechnung 2024 gilt damit noch nicht als versendet");
    expect(post.mails().at(-1)!.anhaenge).toHaveLength(1);
    await expect(page.getByRole("link", { name: "Zur Abrechnung", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Zurück zur Abrechnung 2024" }).click();
    await expect(page.getByText(/Das Schreiben ging am .* per E-Mail hinaus\. Die Abrechnung steht noch auf „Entwurf“/)).toBeVisible();
    await page.getByRole("button", { name: "Als versendet markieren" }).click();
    await page.getByRole("dialog", { name: "Abrechnung versendet?" }).getByRole("button", { name: "Versendet", exact: true }).click();
    await expect(page.getByText("Versendet am", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Als versendet markieren" })).toHaveCount(0);

    // Mietangebot an den Interessenten
    const adresse = `ines-${lauf}@example.com`.toLowerCase();
    await inDatenbank([
      ['INSERT INTO "Neuvermietung" (id, "wohnungId", "begonnenAm", "kaltmieteCent", "geaendertAm") VALUES ($1, $2, now(), 70000, now())', [ids.neuvermietung, post.ids.wohnung]],
      ['INSERT INTO "Interessent" (id, "wohnungId", "neuvermietungId", stand, "standSeit", "geaendertAm") VALUES ($1, $2, $3, \'WILL_ANMIETEN\', now(), now())', [ids.interessent, post.ids.wohnung, ids.neuvermietung]],
      ['INSERT INTO "InteressentPerson" (id, "interessentId", reihenfolge, vorname, name, anrede, email) VALUES ($1, $2, 0, \'Ines\', $3, \'FRAU\', $4)', [randomUUID(), ids.interessent, `Neu${lauf}`, adresse]],
      ['INSERT INTO "InteressentSchreiben" (id, "interessentId", art, dateiname, groesse, sha256) SELECT $1, $2, \'MIETANGEBOT\', \'Mietangebot.pdf\', groesse, sha256 FROM "Dokument" WHERE titel = $3', [ids.schreiben, ids.interessent, vorlage]],
    ]);
    await page.goto(`/interessenten/${ids.interessent}`);
    const schreiben = page.locator('[data-schreiben="MIETANGEBOT"]');
    await schreiben.getByRole("button", { name: "Per E-Mail senden" }).click();
    await expect(feld(entwurf, "An")).toHaveValue(adresse);
    await expect(feld(entwurf, "Text")).toHaveValue(new RegExp(`Sehr geehrte Frau Neu${lauf},`));
    await entwurf.getByRole("button", { name: "Weiter zur Vorschau" }).click();
    await vorschau.getByRole("button", { name: "Jetzt senden" }).click();
    await expect(page.getByTestId("mail-gesendet")).toContainText("Gesendet am");
    expect(post.mails().at(-1)).toMatchObject({ an: [adresse] });
    await page.getByRole("link", { name: "Zurück zum Interessenten" }).click();
    await expect(page).toHaveURL(new RegExp(`/interessenten/${ids.interessent}$`));
    await expect(schreiben.locator("[data-versandvermerk]")).toContainText(`an ${adresse}`);
  } finally {
    await post.beenden();
  }
});

test("Wissen: Artikel öffnen, eigene Notiz anlegen, über die Suche finden", async ({ page }) => {
  await alsAdmin(page);
  await page.getByRole("complementary").getByRole("navigation", { name: "Hauptnavigation" }).locator('a[href="/wissen"]').click();
  await page.locator('a[href="/wissen/kaution"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kaution: Höhe, Raten, Anlage, Rückgabe");
  await expect(page.getByRole("link", { name: /^§ 551 BGB/ })).toHaveAttribute("href", "https://www.gesetze-im-internet.de/bgb/__551.html");

  await page.getByRole("button", { name: "Notiz anlegen" }).click();
  const formularNotiz = formular(page, "Notiz anlegen");
  await feld(formularNotiz, "Titel").fill(`Kautionskonto ${lauf}`);
  await feld(formularNotiz, "Text").fill(`Bank ${lauf}\n- Formular unter https://example.org/kaution.`);
  await feld(formularNotiz, "Gilt bis / prüfen am").fill("2026-01-31");
  await formularNotiz.getByRole("button", { name: "Anlegen", exact: true }).click();
  const notiz = page.getByTestId("wissen-notizen").getByRole("listitem").filter({ hasText: `Kautionskonto ${lauf}` }).first();
  await expect(notiz).toContainText("Prüfen seit 31.01.2026");
  await expect(notiz.getByRole("link", { name: /example\.org/ })).toHaveAttribute("href", "https://example.org/kaution");
  await expect(page.getByText(/^Bitte prüfen: /)).toBeVisible();

  await page.goto(`/suche?q=${encodeURIComponent(`Kautionskonto ${lauf}`)}`);
  await page.getByRole("link", { name: `Kautionskonto ${lauf}` }).click();
  await expect(page).toHaveURL(/\/wissen\/kaution#notiz-/);
  await expect(notiz).toBeVisible();
});

// Paket „suche“: Vorschläge von jeder Seite (Taste „/“, Menü), Ziele zuerst, Funktionen mit direktem Sprung.
test("Suche: „/“ öffnet Vorschläge, die Wohnung steht zuerst mit Schnellzielen, „Schlüssel“ führt zur Funktion, Tastatur und Fokus", async ({ page }) => {
  await alsAdmin(page);
  const wohnungId = wohnungPfad.split("/").pop()!;
  const suche = page.locator("[data-schnellsuche]");
  const eingabe = suche.getByRole("combobox", { name: "Suchen" });
  const vorschlaege = suche.locator("[data-vorschlag]");

  await page.goto("/kontakte");
  // Beim Tippen in ein Feld bleibt „/“ ein Zeichen.
  const feldDerSeite = page.locator("main input[type=search], main input[type=text]").first();
  await feldDerSeite.focus();
  await page.keyboard.press("/");
  await expect(suche).toBeHidden();
  await expect(feldDerSeite).toHaveValue("/");
  await feldDerSeite.fill("");
  const menue = page.getByRole("complementary").locator('a[href="/suche"]');
  await menue.focus();
  await page.keyboard.press("/");
  await expect(eingabe).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(suche).toBeHidden();
  await expect(menue).toBeFocused();

  // Mit den Pfeiltasten: Wohnung, dann ihr Schnellziel „Mietkonto“
  await menue.click();
  await eingabe.fill(wohnungName);
  await expect(vorschlaege.first()).toHaveAttribute("data-vorschlag", `wohnungen-${wohnungId}`);
  await expect(vorschlaege.first().getByRole("option", { name: `Mietkonto, ${wohnungName}` })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(vorschlaege.first().getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(vorschlaege.first().getByRole("option", { name: `Mietkonto, ${wohnungName}` })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${mietverhaeltnisPfad}\\?reiter=geld#mietkonto$`));
  await expect(suche).toBeHidden();

  // Funktion mit genannter Wohnung: direkt ins Formular
  await menue.click();
  await expect(eingabe).toHaveValue("");
  await eingabe.fill("Schlüssel");
  await expect(vorschlaege.first()).toHaveAttribute("data-vorschlag", "funktion-schluessel");
  await expect(vorschlaege.first()).toContainText("an der Einheit, Übersicht");
  await eingabe.fill(`Schlüssel ${wohnungName}`);
  const sprung = vorschlaege.first().locator(`a[href="${wohnungPfad}/bearbeiten#schluessel"]`);
  await sprung.click();
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}/bearbeiten#schluessel$`));
  await expect(page.getByTestId("schluessel-felder")).toBeVisible();

  // Enter ohne Wahl: Suchseite, Wohnung vor Dokumenten und E-Mails
  await page.goto("/");
  await menue.click();
  await eingabe.fill(wohnungName);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/suche\?q=/);
  await expect(page.locator("main h2").first()).toHaveText("Einheiten");
  await expect(page.locator(`main a[href="${wohnungPfad}"]`)).toBeVisible();
  await page.goto("/suche?q=Kontoabgleich");
  await expect(page.locator("main h2").first()).toHaveText("Funktionen");
  await page.locator('main [data-linkzeile] a[href="/kontoabgleich"]').first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Kontoabgleich" })).toBeVisible();
});

test("Leiste am Handy: Start, Wohnungen, Hinzufügen, Suche, Menü; weicht vor klebenden Knöpfen und beim Tippen", async ({ page }) => {
  await alsAdmin(page);
  const leiste = page.getByRole("navigation", { name: "Schnellzugriff" });
  await expect(leiste).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(leiste).toBeVisible();
  const ziele = leiste.locator("a, button");
  await expect(ziele).toHaveText(["Start", "Wohnungen", "Hinzufügen", "Suche", "Menü"]);
  for (const kasten of await ziele.evaluateAll((l) => l.map((e) => e.getBoundingClientRect().toJSON() as { width: number; height: number; bottom: number }))) {
    expect(kasten.width).toBeGreaterThanOrEqual(44);
    expect(kasten.height).toBeGreaterThanOrEqual(44);
    expect(kasten.bottom).toBeLessThanOrEqual(844);
  }
  await expect(leiste.getByRole("link", { name: "Start" })).toHaveAttribute("aria-current", "page");

  await leiste.getByRole("link", { name: "Wohnungen" }).click();
  await expect(page).toHaveURL(/\/wohnungen$/);
  await expect(leiste.getByRole("link", { name: "Wohnungen" })).toHaveAttribute("aria-current", "page");
  // Das Ende der Seite liegt über der Leiste.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const unten = await page.locator("main > div").first().evaluate((e) => e.getBoundingClientRect().bottom);
  expect(unten).toBeLessThanOrEqual((await leiste.boundingBox())!.y + 1);

  // Menü über die Leiste: Esc bringt den Fokus zurück auf ihren Knopf.
  await leiste.getByRole("button", { name: "Menü" }).click();
  await expect(page.getByRole("dialog", { name: "Menü" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(leiste.getByRole("button", { name: "Menü" })).toBeFocused();

  // Hinzufügen: Beleg öffnet das Formular im Eingang; Zählerstand fragt erst nach der Wohnung.
  const blatt = page.getByRole("dialog", { name: "Hinzufügen" });
  await leiste.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(blatt.getByRole("listitem")).toHaveCount(6);
  await blatt.getByRole("link", { name: /^Beleg oder Dokument/ }).click();
  await expect(page).toHaveURL(/\/eingang\?formular=eingang-neu$/);
  const eingang = page.getByRole("dialog", { name: "Dateien in den Eingang legen" });
  await expect(eingang).toBeVisible();
  await eingang.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(eingang).toBeHidden();
  await leiste.getByRole("button", { name: "Hinzufügen" }).click();
  await blatt.getByRole("button", { name: /^Zählerstand/ }).click();
  const suche = page.locator("[data-schnellsuche]");
  await expect(suche.locator('[data-vorschlag="funktion-zaehlerstand"]')).toBeVisible();
  await suche.getByRole("combobox").fill(`Zählerstand ${wohnungName}`);
  await suche.locator(`a[href="${wohnungPfad}?reiter=zaehler#zaehler"]`).click();
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}\\?reiter=zaehler#zaehler$`));

  // Paket „feinschliff“: Mietzahlung öffnet nach der Wahl des Mieters gleich das Formular; Schließen lässt es zu, „Zurück“ führt zur Seite davor.
  await leiste.getByRole("button", { name: "Hinzufügen" }).click();
  await blatt.getByRole("button", { name: /^Mietzahlung/ }).click();
  await suche.getByRole("combobox").fill(`Mietzahlung erfassen ${mieterName}`);
  await suche.locator(`a[href="${mietverhaeltnisPfad}?reiter=geld&formular=mietzahlung-neu"]`).click();
  const zahlung = page.getByRole("dialog", { name: "Mietzahlung erfassen" });
  await expect(zahlung).toBeVisible();
  await expect(feld(zahlung, "Betrag")).not.toHaveValue("");
  await zahlung.getByRole("button", { name: "Weiter", exact: true }).click();
  await zahlung.getByRole("button", { name: "Angaben ändern" }).click();
  await zahlung.getByRole("button", { name: "Abbrechen" }).click();
  await expect(zahlung).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${mietverhaeltnisPfad}\\?reiter=geld$`));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}\\?reiter=zaehler`));
  await expect(zahlung).toBeHidden();

  // Nach „Zurück“ rendert die Seite noch; ein Seitenwechsel schließt die Suche. Deshalb öffnen und schließen, bis sie dazwischen steht.
  await expect(async () => {
    if (!(await suche.isVisible())) await leiste.getByRole("button", { name: "Suche" }).click();
    await expect(suche.getByRole("combobox")).toBeFocused({ timeout: 2000 });
    expect((await suche.boundingBox())?.width).toBe(390);
    await suche.getByRole("button", { name: "Suche schließen" }).click({ timeout: 2000 });
  }).toPass();
  await expect(suche).toBeHidden();

  // Beim Tippen in ein Feld der Seite ist sie weg, danach wieder da.
  await page.goto("/suche?q=Haus");
  await page.getByRole("searchbox", { name: "Suchbegriff" }).focus();
  await expect(leiste).toBeHidden();
  await page.getByRole("searchbox", { name: "Suchbegriff" }).blur();
  await expect(leiste).toBeVisible();

  // Formularseite: Die Leiste weicht, „Speichern“ klebt unten und ist zu treffen.
  await page.goto(`${wohnungPfad}/bearbeiten`);
  await expect(leiste).toBeHidden();
  const formularseite = page.locator("[data-formularseite]");
  const speichern = formularseite.getByRole("button", { name: "Speichern", exact: true });
  await feld(formularseite, "Lage").fill(`Hinterhaus ${lauf}`);
  await expect(speichern).toBeInViewport({ ratio: 1 });
  await speichern.click();
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}$`));
  await expect(page.locator("main").getByText(`Hinterhaus ${lauf}`).first()).toBeVisible();
  await expect(leiste).toBeVisible();
});

test("Seitenkopf am Handy: eine Aktion und „Weitere Aktionen“, Löschen nur mit Rückfrage; leere Felder mit Sprung; ein Filterknopf mit Marken", async ({ page }) => {
  await alsAdmin(page);
  const objekt = `Verdichtet ${lauf}`;
  await page.goto("/wohnobjekte/neu");
  await formular(page, "Wohnobjekt anlegen").locator('select[name="weg"]').selectOption("nein");
  await expect(await dialogAbschicken(page, "Wohnobjekt anlegen", { Name: objekt, "Straße und Hausnummer": "Kurzweg 1", PLZ: "10115", Ort: "Berlin" }, "Anlegen")).toBeHidden();
  await page.getByRole("heading", { level: 1, name: objekt }).waitFor();
  const objektPfad = new URL(page.url()).pathname;

  // Die Regel (src/lib/kopf-aktionen.ts) und ihre Umsetzung in globals.css sagen auf jeder Seite dasselbe.
  for (const [breite, schmal] of [[1280, false], [390, true]] as const) {
    await page.setViewportSize({ width: breite, height: 844 });
    for (const pfad of [objektPfad, wohnungPfad, mietverhaeltnisPfad, "/wohnobjekte", "/postfach", "/finanzen", "/was-steht-an"]) {
      await page.goto(pfad);
      const kopf = page.locator("[data-kopfaktionen]");
      await expect(kopf).toBeAttached();
      const knoepfe = await kopf.locator(":scope > :is(a, button):not(.kopf-mehr)").evaluateAll((alle) =>
        alle.map((k) => ({ sichtbar: k.checkVisibility(), art: k.classList.contains("knopf-primaer") ? "hervorgehoben" : ((k as HTMLElement).dataset.aktion ?? "sonst") })),
      );
      const soll = sichtbareAktionen(knoepfe.map((k) => k.art as AktionsArt), schmal);
      expect(knoepfe.flatMap((k, i) => (k.sichtbar ? [i] : [])), `${pfad} bei ${breite} px`).toEqual(soll);
      await expect(kopf.getByRole("button", { name: "Weitere Aktionen" })).toBeVisible({ visible: soll.length < knoepfe.length });
    }
  }

  // „Löschen“ am Rechner mit Text, hinter allen anderen (Paket „feinschliff“)
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto(objektPfad);
  const knoepfeBreit = page.locator("[data-kopfaktionen] > :is(a, button):visible");
  const loeschen = (await page.locator("[data-kopfaktionen]").getByRole("button", { name: "Löschen" }).boundingBox())!;
  expect(loeschen.width).toBeGreaterThan(70);
  for (const k of await knoepfeBreit.all()) expect((await k.boundingBox())!.x).toBeLessThanOrEqual(loeschen.x);
  await page.setViewportSize({ width: 390, height: 844 });

  // Ab hier 390 px. „Bearbeiten“ steht am Wohnobjekt frei, am Mietverhältnis im Menü; Esc und Dialog geben den Fokus zurück.
  await page.goto(objektPfad);
  const mehr = page.getByRole("button", { name: "Weitere Aktionen" });
  const kopf = page.locator("[data-kopfaktionen]");
  await expect(kopf.getByRole("link", { name: "Bearbeiten" })).toBeVisible();
  await expect(kopf.getByRole("button", { name: "Löschen" })).toBeHidden();
  await mehr.click();
  const menue = page.getByRole("menu", { name: "Weitere Aktionen" });
  await expect(menue.getByRole("menuitem")).toHaveText(["Jahresmappe", "Löschen"]);
  await expect(menue.getByRole("menuitem", { name: "Jahresmappe" })).toBeFocused();
  for (const hoehe of await menue.getByRole("menuitem").evaluateAll((l) => l.map((e) => e.getBoundingClientRect().height))) expect(hoehe).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("ArrowDown");
  await expect(menue.getByRole("menuitem", { name: "Löschen" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menue).toBeHidden();
  await expect(mehr).toBeFocused();

  // Leeres Feld: Sprung ins Formular an seine Stelle
  await page.getByRole("link", { name: "Baujahr eintragen" }).click();
  await expect(formular(page, "Wohnobjekt bearbeiten").getByLabel("Baujahr", { exact: true })).toBeFocused();

  await page.goto(mietverhaeltnisPfad);
  await expect(kopf.getByRole("button", { name: "Mietzahlung erfassen" })).toBeVisible();
  await mehr.click();
  await menue.getByRole("menuitem", { name: "Bearbeiten" }).click();
  await expect(page).toHaveURL(new RegExp(`${mietverhaeltnisPfad}/bearbeiten`));

  // Filter: ein Knopf für alle; die Marke nimmt genau ihren Filter heraus.
  await page.goto("/finanzen?reiter=buchungen&jahr=alle&art=AUSGABE");
  await expect(page.getByRole("switch", { name: /Kaufkandidaten/ })).toBeHidden();
  const filter = page.getByRole("button", { name: "Filter (2 aktiv)" });
  await filter.click();
  await expect(page.getByRole("switch", { name: /Kaufkandidaten/ })).toBeVisible();
  await expect(page.getByTestId("finanzen-eigentuemer")).toBeVisible();
  await expect(page.locator('[data-filterleiste] select[name="kategorie"]')).toBeVisible();
  await page.getByRole("link", { name: "Filter entfernen: Art: Ausgabe" }).click();
  await expect(page).toHaveURL(/\/finanzen\?reiter=buchungen&jahr=alle$/);
  await expect(page.getByRole("button", { name: "Filter (1 aktiv)" })).toBeVisible();

  // Löschen aus dem Menü: erst die Rückfrage
  await page.goto(objektPfad);
  await mehr.click();
  await menue.getByRole("menuitem", { name: "Löschen" }).click();
  const frage = page.getByRole("dialog", { name: "Wohnobjekt löschen?" });
  await frage.getByRole("button", { name: "Abbrechen" }).click();
  await expect(frage).toBeHidden();
  await expect(mehr).toBeFocused();
  await mehr.click();
  await menue.getByRole("menuitem", { name: "Löschen" }).click();
  await frage.getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(page).toHaveURL(/\/wohnobjekte$/);
  await expect(page.getByText(objekt)).toHaveCount(0);
});

// Paket „dokumente“: Zuordnen mit Vorschlag, Mietverhältnis unter der Wohnung, „An der Wohnung zugeordnet“
test("E-Mail zuordnen: Vorschlag aus dem Absender; Mietverhältnis steht unter der Wohnung; an der Wohnung Zugeordnetes am Mietverhältnis", async ({ page }) => {
  const vomMieter = randomUUID();
  const unbekannt = randomUUID();
  const einfuegen = 'INSERT INTO "Email" (id, "gmailId", "threadId", von, "vonAdresse", an, betreff, datum, text, "geaendertAm") VALUES ($1, $1, $1, $2, $2, $3, $4, now(), $5, now())';
  await inDatenbank([
    [einfuegen, [vomMieter, mieterEmail, "verwaltung@example.com", `Fenster klemmt ${lauf}`, "Bitte ansehen."]],
    [einfuegen, [unbekannt, `ableser-${lauf}@example.com`, "verwaltung@example.com", `Ablesetermin ${lauf}`, "Wir kommen am Montag."]],
  ]);
  await alsAdmin(page);

  // Der Vorschlag wird erst durch Antippen und Speichern zur Zuordnung.
  await page.goto(`/postfach/${vomMieter}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Zuordnen", exact: true }).click();
  const zuordnen = page.getByRole("dialog", { name: "E-Mail zuordnen" });
  const vorschlag = zuordnen.getByRole("group", { name: "Vorschläge" }).getByRole("button");
  await expect(vorschlag).toHaveCount(1);
  await expect(vorschlag).toContainText(`Vorschlag: ${mieterName}`);
  await expect(vorschlag).toContainText("Absender ist als Mieter hinterlegt");
  await expect(feld(zuordnen, "Gehört zu")).toHaveText("Keine Zuordnung");
  await vorschlag.click();
  await expect(feld(zuordnen, "Gehört zu")).toContainText(mieterName);
  await zuordnen.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(zuordnen).toBeHidden();
  await expect(page.locator(`main a[href^="${mietverhaeltnisPfad}"]`).first()).toContainText(mieterName);

  // Ohne bekannten Absender kein Vorschlag; am Handy steht der Mieter direkt unter seiner Wohnung, die Suche findet ihn nach Namen.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/postfach/${unbekannt}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Zuordnen", exact: true }).click();
  await expect(zuordnen).toBeVisible();
  await expect(vorschlag).toHaveCount(0);
  await feld(zuordnen, "Gehört zu").click();
  const liste = zuordnen.locator("[data-ortsliste]");
  const mvWert = `mietverhaeltnis:${mietverhaeltnisPfad.split("/").pop()}`;
  const wohnungWert = `wohnung:${wohnungPfad.split("/").pop()}`;
  const werte = await liste.getByRole("group", { name: objektName, exact: true }).getByRole("option").evaluateAll((x) => x.map((e) => e.getAttribute("data-wert")));
  expect(werte[werte.indexOf(mvWert) - 1]).toBe(wohnungWert);
  await liste.getByRole("combobox").fill(mieterName);
  await expect(liste.locator(`[data-wert="${mvWert}"]`)).toHaveAttribute("data-aktiv", "true");
  await liste.locator(`[data-wert="${wohnungWert}"]`).click();
  await zuordnen.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(zuordnen).toBeHidden();

  // Beim Mieter gesucht, an der Wohnung zugeordnet: dort eigens genannt; von da ans Mietverhältnis
  await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
  const anWohnung = page.locator("#an-der-wohnung");
  await expect(anWohnung.getByRole("heading", { name: /^An der Wohnung zugeordnet/ })).toBeVisible();
  await anWohnung.getByRole("link", { name: `Ablesetermin ${lauf}` }).click();
  await expect(page).toHaveURL(new RegExp(`/postfach/${unbekannt}`));
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Zuordnen", exact: true }).click();
  await waehleOrt(zuordnen, "Gehört zu", { objekt: objektName, mieter: mieterName });
  await zuordnen.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(zuordnen).toBeHidden();
  await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
  await expect(page.locator("#emails").getByRole("link", { name: `Ablesetermin ${lauf}` })).toBeVisible();
  await expect(anWohnung.getByRole("link", { name: `Ablesetermin ${lauf}` })).toHaveCount(0);
});

// Paket „vorgang“
test("Vorgang: E-Mail mit Vorschlag dem Schaden zuordnen, Aufgabe aus der E-Mail, Dokument am Schaden hochladen, lösen; anderer Ort löst den Vorgang", async ({ page }) => {
  const [mailSchaden, mailAufgabe] = [randomUUID(), randomUUID()];
  const mvId = mietverhaeltnisPfad.split("/").pop();
  const einfuegen = 'INSERT INTO "Email" (id, "gmailId", "threadId", von, "vonAdresse", an, betreff, datum, text, "mietverhaeltnisId", "geaendertAm") VALUES ($1, $1, $1, $2, $2, $3, $4, now(), $5, $6, now())';
  await inDatenbank([
    [einfuegen, [mailSchaden, `klempner-${lauf}@example.com`, "verwaltung@example.com", `AW: Siphon undicht ${lauf}`, "Wir kommen am Montag.", mvId]],
    [einfuegen, [mailAufgabe, `klempner-${lauf}@example.com`, "verwaltung@example.com", `Rückruf ${lauf}`, "Bitte melden.", mvId]],
  ]);
  await alsAdmin(page);
  const zuordnen = page.getByRole("dialog", { name: "E-Mail zuordnen" });
  const vorgangsfeld = zuordnen.locator("[data-vorgangfeld]");
  const oeffneZuordnen = async (id: string) => {
    await page.goto(`/postfach/${id}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Zuordnen", exact: true }).click();
    await expect(vorgangsfeld).toHaveAttribute("data-vorgangfeld", "bereit");
  };

  // Schaden an der Einheit anlegen
  await page.goto(`${wohnungPfad}?reiter=vorgaenge`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Schaden erfassen" }).first().click();
  const schadenDialog = page.getByRole("dialog", { name: "Schaden erfassen" });
  await feld(schadenDialog, "Was ist beschädigt?").fill(`Siphon undicht ${lauf}`);
  await schadenDialog.getByRole("button", { name: /^(Anlegen|Erfassen)$/ }).click();
  await expect(page).toHaveURL(/\/schaeden\/[^/?]+$/); // Anlegen führt zum Schaden
  const schadenHref = new URL(page.url()).pathname;

  // Vorschlag aus dem Betreff; gilt erst nach Antippen und Speichern
  await oeffneZuordnen(mailSchaden);
  await expect(feld(zuordnen, "Vorgang")).toHaveText("Kein Vorgang");
  const vorschlag = zuordnen.getByRole("group", { name: "Vorgeschlagene Vorgänge" }).getByRole("button").filter({ hasText: `Siphon undicht ${lauf}` });
  await expect(vorschlag).toContainText("Der Text nennt den Titel");
  await vorschlag.click();
  await expect(feld(zuordnen, "Vorgang")).toContainText(`Siphon undicht ${lauf}`);
  await zuordnen.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(zuordnen).toBeHidden();
  await page.locator(`main a[href="${schadenHref}"]`).first().click();

  // Am Schaden: die E-Mail, dazu ein hochgeladenes Dokument mit Ort und Vorgang
  const post = page.getByTestId("schaden-dokumente");
  await expect(post.getByRole("link", { name: `AW: Siphon undicht ${lauf}` })).toHaveAttribute("href", `/postfach/${mailSchaden}`);
  await page.waitForLoadState("networkidle");
  await post.getByRole("button", { name: "Hochladen" }).click();
  const hoch = page.getByRole("dialog", { name: "Dokument zum Schaden hochladen" });
  await hoch.locator('input[type="file"]').first().setInputFiles({ name: "angebot.pdf", mimeType: "application/pdf", buffer: Buffer.from(testPdf(`Angebot Siphon ${lauf}`)) });
  await feld(hoch, "Titel").fill(`Angebot Siphon ${lauf}`);
  await hoch.getByRole("button", { name: "Hochladen", exact: true }).click();
  await expect(hoch).toBeHidden();
  await expect(post.getByRole("heading", { name: "E-Mails und Dokumente (2)" })).toBeVisible();
  await post.getByRole("link", { name: `Angebot Siphon ${lauf}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Angebot Siphon ${lauf}` })).toBeVisible();
  await expect(page.locator(`main a[href="${schadenHref}"]`)).toContainText(`Schaden: Siphon undicht ${lauf}`);
  await expect(page.locator(`main a[href^="${wohnungPfad}"]`).first()).toBeVisible();

  // Anderer Ort: Der Dialog sagt vorher, dass der Vorgang gelöst wird.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Bearbeiten", exact: true }).first().click();
  const bearbeiten = page.getByRole("dialog", { name: "Dokument bearbeiten" });
  await expect(feld(bearbeiten, "Vorgang")).toContainText(`Siphon undicht ${lauf}`);
  await expect(bearbeiten.locator("[data-vorgang-geloest]")).toHaveCount(0);
  await waehleOrt(bearbeiten, "Gehört zu", { objekt: nachbarName, einheit: "Nachbar 1" });
  await expect(bearbeiten.locator("[data-vorgang-geloest]")).toContainText(`Bisher: Schaden: Siphon undicht ${lauf}`);
  await expect(bearbeiten.locator("[data-vorgang-geloest]")).toContainText("beim Speichern gelöst");
  await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(bearbeiten).toBeHidden();
  await expect(page.locator(`main a[href="${schadenHref}"]`)).toHaveCount(0);

  // Zuordnung am Schaden lösen: Die E-Mail bleibt am Mietverhältnis.
  await page.goto(schadenHref);
  await page.waitForLoadState("networkidle");
  await expect(post.getByRole("heading", { name: "E-Mails und Dokumente (1)" })).toBeVisible();
  await post.getByRole("button", { name: `Zuordnung von „AW: Siphon undicht ${lauf}“ lösen` }).click();
  await page.getByRole("dialog", { name: "Zuordnung lösen?" }).getByRole("button", { name: "Lösen", exact: true }).click();
  await expect(post.locator("[data-post]")).toHaveCount(0);

  // „Aufgabe aus dieser E-Mail“: Die E-Mail steht an der Aufgabe und nennt sie im Postfach; Filter „mit Vorgang“
  await page.goto(`/postfach/${mailAufgabe}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Aufgabe aus dieser E-Mail" }).click();
  const aufgabe = page.getByRole("dialog", { name: "Aufgabe aus dieser E-Mail" });
  await feld(aufgabe, "Titel").fill(`Klempner anrufen ${lauf}`);
  await aufgabe.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(aufgabe).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/postfach?vorgang=mit");
  const zeile = page.getByRole("row").filter({ hasText: `Rückruf ${lauf}` });
  await expect(page.getByRole("row").filter({ hasText: `AW: Siphon undicht ${lauf}` })).toHaveCount(0);
  await zeile.getByRole("link", { name: `Aufgabe: Klempner anrufen ${lauf}` }).click();
  await expect(page).toHaveURL(/\/aufgaben\/[^/?]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Klempner anrufen ${lauf}`);
  await expect(page.getByTestId("vorgang-post").getByRole("link", { name: `Rückruf ${lauf}` })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  // Auch die Suche führt auf die Seite der Aufgabe, nicht in die Liste
  const seite = new URL(page.url()).pathname;
  await page.goto(`/suche?q=${encodeURIComponent(`Klempner anrufen ${lauf}`)}`);
  await page.locator(`main a[href="${seite}"]`).click();
  await expect(page).toHaveURL(new RegExp(`${seite}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Klempner anrufen ${lauf}`);

  // Offene Vorgänge drängen auf der Übersicht andere aus „Als Nächstes“ (Schritt „Frühe Klicks“).
  await inDatenbank([
    ['DELETE FROM "Schaden" WHERE id = $1', [schadenHref.split("/").pop()]],
    ['DELETE FROM "Aufgabe" WHERE titel = $1', [`Klempner anrufen ${lauf}`]],
  ]);
});

// Paket „nachzug“: gemessen statt geschätzt, mit zweistelliger Zahl am Eingang
// Paket „druck“: Die Regeln stehen in globals.css („Druck“); hier an drei Seiten mit verschiedenem Aufbau.
test("Ausdruck: hell ohne Bedienung, auch bei dunklem Erscheinungsbild; Filter als Text; Hilfe nur Offenes oder Treffer; Steuer-Report jede Buchung einmal", async ({ page }) => {
  await alsAdmin(page);
  await page.evaluate(() => localStorage.setItem("thema", "dunkel"));
  /** Helligkeit 0 bis 1 einer berechneten Farbe, unabhängig von ihrer Schreibweise (rgb, lab, oklch) */
  const helligkeit = (element: Locator, art: "color" | "backgroundColor") =>
    element.evaluate((e, a) => {
      const bild = document.createElement("canvas").getContext("2d")!;
      bild.fillStyle = getComputedStyle(e)[a];
      bild.fillRect(0, 0, 1, 1);
      return Math.max(...bild.getImageData(0, 0, 1, 1).data.slice(0, 3)) / 255;
    }, art);
  // Bereich des Inhalts auf A4 hochkant bei 12 mm Rand
  await page.setViewportSize({ width: 703, height: 1000 });
  for (const pfad of ["/finanzen?reiter=buchungen&art=AUSGABE", `${wohnungPfad}?reiter=geld`, "/hilfe", "/finanzen?reiter=report"]) {
    await page.goto(pfad);
    const titel = page.getByRole("heading", { level: 1 });
    await expect(titel).toBeVisible();
    expect(await helligkeit(page.locator("body"), "backgroundColor"), `${pfad} am Bildschirm`).toBeLessThan(0.3);
    await page.emulateMedia({ media: "print" });
    await expect(titel).toBeVisible();
    for (const bedienung of ["nav", "aside", "[role=tablist]", "[data-handyleiste]", ".kopf-aktionen", ".knopf", "form[method=get]"]) {
      await expect(page.locator(bedienung).filter({ visible: true }), `${pfad}: ${bedienung}`).toHaveCount(0);
    }
    await expect(page.getByRole("button", { name: "Menü öffnen" })).toBeHidden();
    expect(await helligkeit(page.locator("body"), "backgroundColor"), `${pfad} Hintergrund`).toBe(1);
    expect(await helligkeit(titel, "color"), `${pfad} Schrift`).toBeLessThan(0.3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), pfad).toBeLessThanOrEqual(0);
    if (pfad.includes("art=")) {
      const text = await page.locator("[data-filterleiste] > [data-druck-text]").evaluate((e) => getComputedStyle(e, "::before").content);
      expect(text).toContain("Art: Ausgabe");
    }
    await page.emulateMedia({ media: null });
  }

  /** Wie der Browser vor und nach dem Drucken; dazwischen im Druck-Medium */
  const drucke = async (pruefe: () => Promise<void>) => {
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await page.emulateMedia({ media: "print" });
    await pruefe();
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await page.emulateMedia({ media: null });
  };

  // Steuer-Report: vor dem Druck geht alles auf, danach steht es wie vorher; jede Buchung einmal, nach Datum.
  await expect(page.getByTestId("gliederung-gesamt")).toBeVisible();
  const buchungen = Number((await page.locator("h2#report-buchungen").innerText()).match(/\((\d+)\)/)![1]);
  expect(buchungen).toBeGreaterThan(0);
  const zu = page.locator("main details:not([open])");
  const vorher = await zu.count();
  expect(vorher).toBeGreaterThan(3);
  await drucke(async () => {
    await expect(page.locator("main details:not([open], [data-nicht-drucken] *)")).toHaveCount(0);
    await expect(page.getByTestId("report-buchungen")).toBeHidden();
    await expect(page.getByTestId("gliederung-gesamt").getByTestId("gliederung-posten").filter({ visible: true })).toHaveCount(0);
    const rubriken = await page.locator("[data-testid=gliederung-bereich] ul:visible").evaluateAll((listen) =>
      listen.map((l) => [...l.querySelectorAll("li")].flatMap((z) => (/^(\d\d)\.(\d\d)\.(\d{4}) ·/.exec(z.textContent ?? "") ?? []).slice(1, 4).reverse().join("-") || [])),
    );
    expect(rubriken.flat()).toHaveLength(buchungen);
    for (const r of rubriken) expect(r).toEqual([...r].sort());
  });
  await expect(zu).toHaveCount(vorher);

  // Hilfe: nur, was offen ist; ist nichts offen, alles; bei einer Suche die Treffer. Danach steht alles wie vorher.
  await page.goto("/hilfe");
  await warteAufHydrierung(page);
  const abschnitte = page.locator("details[id]");
  const offen = page.locator("details[id][open]");
  const gedruckt = abschnitte.filter({ visible: true });
  const umfang = page.getByTestId("hilfe-druckumfang");
  const alle = await abschnitte.count();
  const schliesse = async () => {
    while ((await offen.count()) > 0) await offen.first().locator("> summary").click();
  };
  await schliesse();
  await expect(umfang).toHaveAttribute("data-druck-text", "Hilfe – alle Abschnitte");
  await drucke(async () => {
    await expect(gedruckt).toHaveCount(alle);
    await expect(offen).toHaveCount(alle);
  });
  await expect(offen).toHaveCount(0);
  await abschnitte.nth(3).locator("> summary").click();
  await abschnitte.nth(12).locator("> summary").click();
  await expect(umfang).toHaveAttribute("data-druck-text", new RegExp(`^Hilfe – 2 von ${alle} Abschnitten: `));
  await drucke(async () => {
    await expect(gedruckt).toHaveCount(2);
    await expect(offen).toHaveCount(2);
  });
  await expect(offen).toHaveCount(2);
  await page.getByLabel("Hilfe durchsuchen").fill("Kaution");
  await expect(umfang).toHaveAttribute("data-druck-text", /Suche „Kaution“/);
  const treffer = await abschnitte.count();
  expect(treffer).toBeLessThan(alle);
  await drucke(() => expect(gedruckt).toHaveCount(treffer));

  // Jahresmappe: die Filter „Steuer“ und „Art“ stehen als Text dabei.
  await page.goto("/belege?steuer=steuerrelevant&art=buchung");
  await expect(page.locator('[data-druck-text="Filter: Steuer: Steuerrelevant · Art: Buchungen"]')).toHaveCount(1);
});

test("Post & Dokumente: vier Reiter am Handy ohne Wischen, der Menüpunkt ist nirgends abgeschnitten", async ({ page }) => {
  await alsAdmin(page);
  const marke = `reiter-${lauf}`;
  await inDatenbank(
    Array.from({ length: 12 }, (_, i): [string, unknown[]] => [
      'INSERT INTO "EingangsDatei" (id, "nutzerId", dateiname, "mimeTyp", groesse, sha256) SELECT $1, id, $2, \'application/pdf\', 1, $3 FROM "User" WHERE email = $4',
      [`${marke}-${i}`, `Beleg ${i}.pdf`, String(i).padStart(64, "e"), (process.env.ADMIN_EMAILS ?? "").split(",")[0].trim()],
    ]),
  );
  try {
    const ganz = async (punkt: Locator) => {
      const name = punkt.getByText("Post & Dokumente", { exact: true });
      await expect(name).toBeVisible();
      const m = await name.evaluate((el) => ({ fehlt: el.scrollWidth - el.clientWidth, hoehe: el.clientHeight / parseFloat(getComputedStyle(el).lineHeight) }));
      expect(m.fehlt).toBeLessThanOrEqual(0);
      expect(m.hoehe).toBeLessThan(1.5);
      await expect(punkt).toContainText(/\d{2}$/);
    };
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/postfach");
    await ganz(page.locator('aside a[href="/postfach"]'));
    for (const breite of [390, 360]) {
      await page.setViewportSize({ width: breite, height: 844 });
      for (const pfad of ["/postfach", "/dokumente"]) {
        await page.goto(pfad);
        const leiste = page.getByTestId("reiterleiste");
        const reiter = leiste.getByRole("link");
        await expect(reiter).toHaveText([/^Postfach$/, /^Gesendet$/, /^Eingang\d{2}$/, /^Dokumente$/]);
        const rahmen = (await leiste.boundingBox())!;
        let ende = rahmen.x;
        for (let i = 0; i < 4; i++) {
          const b = (await reiter.nth(i).boundingBox())!;
          expect(b.x, `${breite} ${pfad} ${i}`).toBeGreaterThanOrEqual(ende - 0.5);
          ende = b.x + b.width;
        }
        expect(ende, `${breite} ${pfad}`).toBeLessThanOrEqual(rahmen.x + rahmen.width + 0.5);
        expect(ende).toBeLessThanOrEqual(breite);
        expect(await leiste.evaluate((el) => el.scrollWidth - el.clientWidth), `${breite} ${pfad}`).toBeLessThanOrEqual(0);
      }
      const menue = page.getByRole("dialog", { name: "Menü" });
      await expect(async () => {
        if (!(await menue.isVisible())) await page.getByRole("button", { name: "Menü öffnen" }).click();
        await expect(menue).toBeVisible({ timeout: 1000 });
      }).toPass();
      await ganz(menue.locator('a[href="/postfach"]'));
    }
  } finally {
    await inDatenbank([['DELETE FROM "EingangsDatei" WHERE id LIKE $1', [`${marke}-%`]]]);
  }
});

test("Alle Dokumente: über den Reiter der Post, filtern am Handy, bearbeiten, öffnen; vom Mietverhältnis aus mit gesetztem Ort", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/postfach");
  await page.getByRole("main").getByRole("link", { name: "Dokumente", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Alle Dokumente" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^Filter/ }).click();
  await feld(page, "Titel oder Dateiname").fill(dokumentTitel);
  await page.getByRole("button", { name: "Anwenden", exact: true }).click();
  await expect(page).toHaveURL(/[?&]q=/);
  const zeile = page.locator("tr[data-dokument]").filter({ has: page.getByRole("link", { name: dokumentTitel, exact: true }) });
  await expect(zeile).toHaveCount(1);
  await expect(zeile.getByRole("link", { name: new RegExp(`${wohnungName}.*${mieterName}`) })).toHaveAttribute("href", `${mietverhaeltnisPfad}?reiter=dokumente`);
  await expect(page.getByRole("list", { name: "Aktive Filter" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("link", { name: /im Text suchen$/ })).toHaveAttribute("href", /^\/suche\?q=/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

  // Textdateien zeigt der Browser nicht an: herunterladen statt öffnen
  await expect(zeile.getByRole("link", { name: `${dokumentTitel} herunterladen` })).toHaveAttribute("href", /\?download=1$/);

  // Vorhandener Dialog in der Zeile, die Filter bleiben
  await zeile.getByRole("button", { name: `Aktionen zu ${dokumentTitel}` }).click();
  await page.getByRole("menuitem", { name: /bearbeiten$/i }).click();
  const bearbeiten = formular(page, "Dokument bearbeiten");
  await feld(bearbeiten, "Notiz").fill(`gefunden ${lauf}`);
  await bearbeiten.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(bearbeiten).toBeHidden();
  await expect(page).toHaveURL(/[?&]q=/);

  await zeile.getByRole("link", { name: dokumentTitel, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: dokumentTitel })).toBeVisible();
  await expect(page.getByText(`gefunden ${lauf}`).first()).toBeVisible();

  // Kein Treffer ist etwas anderes als leer
  await page.goto(`/dokumente?q=gibt-es-nicht-${lauf}`);
  await expect(page.getByRole("heading", { name: "Kein Dokument passt zu diesen Filtern" })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
  await page.getByRole("link", { name: "Alle Dokumente", exact: true }).click();
  await expect(feld(page, "Ort")).toContainText(mieterName);
  await expect(page.locator("tr[data-dokument]").getByRole("link", { name: dokumentTitel, exact: true })).toBeVisible();

  // Ein PDF öffnet aus der Zeile in einem neuen Tab
  const pdfTitel = `Kellerplan ${lauf}`;
  await page.goto(`${mietverhaeltnisPfad}?reiter=dokumente`);
  await page.getByRole("region", { name: "Vertrag und Korrespondenz" }).getByRole("button", { name: "Hochladen", exact: true }).click();
  const hochladen = page.getByRole("dialog", { name: "Dokument hochladen" });
  await feld(hochladen, "Datei").setInputFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from(testPdf(pdfTitel)) });
  await feld(hochladen, "Titel").fill(pdfTitel);
  await ladeHoch(hochladen, pdfTitel);
  await page.goto(`/dokumente?q=${encodeURIComponent(pdfTitel)}&ohnedatum=1`);
  await page.waitForLoadState("networkidle");
  const oeffnen = page.getByRole("link", { name: `${pdfTitel} öffnen` });
  await expect(oeffnen).toHaveAttribute("target", "_blank");
  const antwort = await page.request.get((await oeffnen.getAttribute("href"))!);
  expect([antwort.status(), antwort.headers()["content-type"]]).toEqual([200, "application/pdf"]);
});

// Paket „klicks“: Zwischen „sichtbar“ und „bereit“ gingen Klicks auf Knöpfe verloren. Regeln: src/lib/klick-nachholen.ts.
test("Frühe Klicks: vor der Hydrierung gedrückt, danach genau einmal ausgeführt; Schreibendes nie", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await alsAdmin(page);
  const leiste = page.getByRole("navigation", { name: "Schnellzugriff" });
  const wartet = page.locator("[data-klick-wartet]");
  const offen = page.locator("dialog[open], [data-detailfeld]");
  const menue = page.getByRole("dialog", { name: "Menü" });

  await test.step("„Hinzufügen“ in der Leiste, dazu die Rückmeldung am Knopf", async () => {
    const weiter = await ladeUnfertig(page, "/");
    const knopf = leiste.getByRole("button", { name: "Hinzufügen" });
    const vorher = await knopf.boundingBox();
    await knopf.click();
    await expect(knopf).toHaveAttribute("aria-busy", "true");
    await expect(wartet).toHaveCount(1);
    expect(await knopf.boundingBox()).toEqual(vorher);
    await expect(offen).toHaveCount(0);
    await weiter();
    await expect(page.getByRole("dialog", { name: "Hinzufügen" })).toBeVisible();
    await expect(offen).toHaveCount(1);
    await expect(wartet).toHaveCount(0);
    await expect(page.locator("[data-nachholen][aria-busy]")).toHaveCount(0);
  });

  await test.step("Es zählt der letzte Klick, auch mehrfach getippt nur einmal", async () => {
    const weiter = await ladeUnfertig(page, "/");
    await leiste.getByRole("button", { name: "Hinzufügen" }).click();
    for (let i = 0; i < 4; i++) await leiste.getByRole("button", { name: "Menü" }).click();
    await expect(wartet).toHaveCount(1);
    await weiter();
    await expect(menue).toBeVisible();
    await page.waitForTimeout(600);
    await expect(menue).toBeVisible();
    await expect(offen).toHaveCount(0);
  });

  await test.step("Formular im Detailfeld öffnen", async () => {
    const weiter = await ladeUnfertig(page, "/finanzen");
    await page.getByRole("button", { name: "Buchung anlegen" }).first().click();
    await expect(wartet).toHaveCount(1);
    await weiter();
    await expect(page.getByRole("dialog", { name: "Buchung anlegen" })).toBeVisible();
    await expect(offen).toHaveCount(1);
    await expect(page).toHaveURL(/formular=buchung-neu$/);
  });

  await test.step("Filter aufklappen; danach wirkt jeder Klick genau einmal", async () => {
    const weiter = await ladeUnfertig(page, "/finanzen");
    const filter = page.locator("[data-filterleiste] > button");
    await filter.click();
    await weiter();
    await expect(filter).toHaveAttribute("aria-expanded", "true");
    // Länger als die Sperre gegen Nachtippen
    await page.waitForTimeout(600);
    await expect(filter).toHaveAttribute("aria-expanded", "true");
    await filter.click();
    await expect(filter).toHaveAttribute("aria-expanded", "false");
    await filter.click();
    await expect(filter).toHaveAttribute("aria-expanded", "true");
  });

  await test.step("Wechselt die Seite vorher, verfällt der Klick", async () => {
    const weiter = await ladeUnfertig(page, "/");
    await leiste.getByRole("button", { name: "Menü" }).click();
    await leiste.getByRole("link", { name: "Wohnungen" }).click();
    await page.waitForURL(/\/wohnungen$/, { waitUntil: "commit" });
    await weiter();
    await page.waitForTimeout(600);
    await expect(menue).toBeHidden();
  });

  await test.step("Gegenprobe: „Erledigt“ schreibt und wird nicht nachgeholt", async () => {
    const titel = `Früher Klick ${lauf}`;
    // Bei Gleichstand entscheidet die Id; andere dringende Aufgaben der Gruppe beginnen mit „c“. Eine zufällige stünde manchmal in „2 weitere“.
    await inDatenbank([['INSERT INTO "Aufgabe" (id, titel, "wohnungId", prioritaet, "geaendertAm") VALUES ($1, $2, $3, $4, now())', [`0-${randomUUID()}`, titel, wohnungPfad.split("/")[2], "DRINGEND"]]]);
    const erledigt = page.getByRole("button", { name: `Aufgabe „${titel}“ als erledigt markieren` });
    const weiter = await ladeUnfertig(page, "/");
    await erledigt.click();
    await expect(wartet).toHaveCount(0);
    await weiter();
    await page.waitForTimeout(1500);
    await expect(erledigt).toBeVisible();
    await expect(page.getByText("Aufgabe erledigt")).toHaveCount(0);
    // Nach der Hydrierung wirkt derselbe Knopf.
    await erledigt.click();
    await expect(page.getByText("Aufgabe erledigt")).toBeVisible();
  });
});
