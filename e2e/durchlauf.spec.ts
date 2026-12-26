// Browser-Durchlauf der wichtigsten Wege: Test-Anmeldung als Admin, Objekt → Wohnung → Mietverhältnis mit Mieter,
// Dokument hochladen und für Mieter freigeben, versehentlich doppelt Hochgeladenes unter Postfach › Bereinigen löschen,
// Übergabeprotokoll aufnehmen und mit Unterschriften auf Papier
// abschließen, Exposé (Foto, Angaben, Energieausweis, PDF), Listen „Einheiten“ und „Mieter“, selbstständiges Haus anlegen und als
// selbst genutzt kennzeichnen, zwei Eigentümer zu 50/50 am Objekt und Filter der Objektliste, § 35a-Buchung am selbst genutzten Haus im Steuer-Report, „Bitte prüfen“ gebündelt mit „bewusst ohne Abschreibung“, Steuer-Report nach Anlage V (Abschreibung, Rücklage, Verteilung), Belege nach Jahr (Mappe, Sicht, ZIP), lange
// Buchungsbeschreibung auf- und zuklappen (390 px), Kandidat aus Exposé mit Vorschlag und Vergleichsmiete, Einladungslink für den Mieter, Anmeldung als
// Mieter und Mieteransicht, Erinnerungen (Glocke, „Was steht an“, gelesen, Gerät mit nachgestelltem Abonnement, erledigte
// Aufgabe verschwindet nach dem nächsten Lauf, eingeschränkte Person sieht nur ihre Hinweise), Kontoabgleich (CSV hochladen,
// Vorschlag bestätigen und merken, Regel „nicht buchen“, zweiter Import ohne Doppelbuchung, Zurücknehmen, Kautions-Eingang).
// Aufgabe verschwindet nach dem nächsten Lauf, eingeschränkte Person sieht nur ihre Hinweise), Kaution in Raten mit
// Abrechnung beim Auszug, Zahlungserinnerung und Mahnung mit Verlauf, Zählerstand mit Foto (Paket „kaution“).
// Paket „steuer2“: bewegliches Wirtschaftsgut in eigener Rubrik, Anfahrt auf zwei Einheiten, PDF für den Steuerberater.
// Paket „schreiben2“: Anrede, Anschrift und Konto der Einheit, Schreiben mit Messdienst-Anlage, Zahlungsziel im Mietkonto.
// Paket „kuendigung“: Kündigung mit Schreiben und Aufgaben, Aufhebungsvertrag mit Unterschrift und Mietende.
// Paket „nacharbeit5“: Kündigungen beider Seiten, das frühere Ende gilt.
// Paket „dokumente2“: Dokumentauswahl am Handy, Dokumentenliste mit Abschnitten, Fassungen und Titelvorschlag.
// Paket „kontakte“: Adressbuch, allgemeiner Handwerker, Zuordnung zu zwei Objekten, Angebot im Schaden.
// Paket „nacharbeit7“: Mieter schaltet Mitteilungen aufs Gerät ein und aus; Kontakt für alle Objekte und zusätzlich an einem.
// Paket „scan“: Foto eines schräg liegenden Blatts wird als Vorschlag zugeschnitten; Ecken von Hand, Original behalten.
// Paket „interessenten“: Link ohne Konto ausfüllen, Vorschläge übernehmen, Link mit PIN, offene Links, als Mieter
// übernehmen mit Selbstauskunft und Nachweisen, Wohnungsgeberbestätigung, Vertragsentwurf.
// Paket „nacharbeit8“: Mietkonto am Handy gekürzt und aufgeklappt, Rechnung im eigenen Abschnitt, Foto aus dem Eingang zugeschnitten.
// Paket „ansicht“: Ansicht umschalten (Menü, Hinweis, Konto), Zeilenlink in der Einheitenliste, Fotos ohne vorausgewählten Zuschnitt.
// Paket „mailversand“: Versandwege am Eigentümer und Standard am Objekt (nachgestellter SMTP-Server auf 127.0.0.1 mit TLS), Schreiben, Auftrag und Antwort senden, Versandvermerk.
// Paket „wissen“: Artikel über das Menü öffnen, eigene Notiz mit überschrittenem Prüfdatum anlegen, über die Suche finden.
// Jede Seite wird auf CSP-Verstöße und Konsolenfehler beobachtet (fixtures.ts). Die Schritte bauen aufeinander auf.

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import type { Locator, Page } from "@playwright/test";
import { Client } from "pg";
import sharp from "sharp";
import { KM_SATZ_BIS_JAHR } from "../src/lib/fahrten/kilometersatz";
import { lesePdf, testPng } from "../src/server/pdf/test-hilfe";
import { testPdf } from "../src/server/dienste/test-pdf";
import { erzeugeFoto } from "../src/lib/scan/test-hilfe";
import { leseMime } from "../src/server/mail/test-mime";
import { starteTestSmtp } from "../src/server/mail/test-smtp";
import { leseZertifikat } from "./smtp-zertifikat";
import { beobachte, expect, oeffneDokumentauswahl, test, verlasseRuhig, waehleDokument } from "./fixtures";

test.describe.configure({ mode: "serial" });

// Eindeutige Namen: Der Durchlauf räumt nicht auf und darf mehrfach gegen dieselbe Datenbank laufen.
// Die Kennung besteht nur aus Ziffern und Mitlauten ohne „d“: So kann sie Kurznamen wie „EG“, „OG“, „DG“ oder „WE“ nie
// zufällig enthalten (Playwright sucht ohne `exact` nach Teiltexten, ohne Groß-/Kleinschreibung). Bleibt mit
// parseInt(lauf, 36) lesbar.
const ZEICHEN = "0123456789bcfghjklmnpqrstvwxz";
const lauf = Date.now().toString(ZEICHEN.length).replace(/./g, (z) => ZEICHEN[parseInt(z, ZEICHEN.length)]);
const objektName = `Haus Durchlauf ${lauf}`;
const wohnungName = `WE ${lauf}`;
const mieterName = `Mara Durchlauf${lauf}`;
const mieterEmail = `mara-${lauf}@example.com`;
const mieterPasswort = "Mara wohnt im Durchlauf";
const dokumentTitel = `Mietvertrag ${lauf}`;
const dokumentInhalt = Buffer.from(`Mietvertrag ${lauf}\nNur ein Test des Browser-Durchlaufs.\n`, "utf8");
const hausName = `Haus am Waldrand ${lauf}`;

let mietverhaeltnisPfad = "";
let wohnungPfad = "";
/** Kleinstes gültiges PNG (1 × 1 Pixel) für den Foto-Upload. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");
let einladungslink = "";

/** Eingabe zur Beschriftung; Pflichtfelder tragen ein „*“ hinter der Beschriftung. */
function feld(bereich: Page | Locator, beschriftung: string): Locator {
  const genau = beschriftung.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return bereich.getByLabel(new RegExp(`^${genau}\\*?$`));
}

/** Test-Anmeldung als Admin (nur gegen eine Datenbank mit Namen auf _dev). */
async function alsAdmin(page: Page) {
  await page.goto("/anmelden");
  await page.getByRole("button", { name: "Als Test-Admin anmelden" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/");
}

/** Offenes Formular nach Titel: Popup und Detailfeld haben die Rolle „dialog“, eine Formularseite „form“ (Paket „detailfeld“). */
function formular(page: Page, titel: string): Locator {
  return page.getByRole("dialog", { name: titel }).or(page.getByRole("form", { name: titel }));
}

/** Reiter am offenen Mietverhältnis wechseln (Paket „mietreiter“). */
async function mvReiter(page: Page, name: "Übersicht" | "Geld" | "Vertrag" | "Abrechnungen" | "Dokumente & Post" | "Vorgänge") {
  const link = page.getByRole("navigation", { name: "Bereiche des Mietverhältnisses" }).getByRole("link", { name: new RegExp(`^${name}`) });
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
}

/** Rückfrage „Änderungen verwerfen?“ bestätigen. */
async function verwerfen(page: Page) {
  await page.getByRole("dialog", { name: "Änderungen verwerfen?" }).getByRole("button", { name: "Änderungen verwerfen", exact: true }).click();
}

/**
 * Ortsauswahl (Paket „optik“): öffnet das Feld und wählt einen Eintrag – über seinen Wert oder über Wohnobjekt und Einheit;
 * ohne `einheit` das Wohnobjekt selbst, mit `eintrag` ein Eintrag ohne Gruppe. Gilt für Aufklappfeld und Blatt am Handy.
 */
async function waehleOrt(bereich: Page | Locator, beschriftung: string, wahl: { wert: string } | { eintrag: string } | { objekt: string; einheit?: string }) {
  const auswahl = feld(bereich, beschriftung);
  const liste = auswahl.locator("xpath=..").locator("[data-ortsliste]");
  // Direkt nach dem Laden wirkt der Klick erst, wenn das Feld bereit ist.
  await expect(async () => {
    if (!(await liste.isVisible())) await auswahl.click();
    await expect(liste).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  const gruppe = "objekt" in wahl ? liste.getByRole("group", { name: wahl.objekt, exact: true }) : null;
  const eintrag =
    "wert" in wahl
      ? liste.locator(`[data-wert="${wahl.wert}"]`)
      : "eintrag" in wahl
        ? liste.getByRole("option", { name: wahl.eintrag, exact: true })
        : wahl.einheit
          ? gruppe!.getByRole("option", { name: wahl.einheit, exact: true })
          : gruppe!.locator('[data-wert^="wohnobjekt:"]');
  await eintrag.click();
  await expect(liste).toHaveCount(0);
}

/** Füllt das offene Formular (Popup, Detailfeld oder Formularseite) und schickt es ab. */
async function dialogAbschicken(page: Page, titel: string, felder: Record<string, string>, knopf: string) {
  const dialog = formular(page, titel);
  await expect(dialog).toBeVisible();
  for (const [beschriftung, wert] of Object.entries(felder)) await feld(dialog, beschriftung).fill(wert);
  await dialog.getByRole("button", { name: knopf, exact: true }).click();
  return dialog;
}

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

  await page.getByRole("tab", { name: "Vermietung" }).click();
  // Der Reiter steht in der Adresse (Links und „Zurück“ landen dort).
  await expect(page).toHaveURL(/[?&]reiter=mietverhaeltnisse/);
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
  await page.goto(`${wohnungPfad}?reiter=finanzen`);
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
  await page.goto(`${mietverhaeltnisPfad}?reiter=abrechnungen`);
  // Paket „navigation“: am Mietverhältnis nur noch ein Knopf (geführt); von Hand an der Einheit im Reiter „Geld“
  await expect(page.getByRole("button", { name: "Nebenkostenabrechnung anlegen" })).toHaveCount(0);
  await page.getByRole("button", { name: "Nebenkostenabrechnung erstellen" }).first().click();
  // Vorschlag: das letzte abgeschlossene Jahr, in dem das Mietverhältnis lief (Beginn 01.03.2025)
  await expect(feld(page.getByRole("dialog", { name: "Nebenkostenabrechnung erstellen" }), "Abrechnungsjahr")).toHaveValue("2025");
  await page.goto(`${wohnungPfad}?reiter=finanzen`);
  await page.getByRole("link", { name: "Abrechnung anlegen" }).click();
  const nk = formular(page, "Abrechnung anlegen");
  await feld(nk, "Art").selectOption("NEBENKOSTEN");
  await expect(feld(nk, "Jahr")).toHaveValue("2025");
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

test("Admin sieht unter Einstellungen › Automatik den Stand der Texterkennung", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/einstellungen/automatik#texterkennung");
  await expect(page.getByRole("heading", { level: 2, name: "Texterkennung" })).toBeVisible();
  await expect(page.getByText("Dokumente ohne Text", { exact: true })).toBeVisible();
  // Lokal ohne tesseract: Hinweis statt Fehler, der Knopf bleibt gesperrt.
  await expect(page.getByRole("button", { name: /Texterkennung für|Nichts nachzuholen/ })).toBeVisible();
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

  await page.getByRole("tab", { name: "Vermietung" }).click();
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
  await page.getByRole("tab", { name: "Vermietung" }).click();
  await page.getByRole("link", { name: "Mietverhältnis anlegen" }).first().click();
  const mvDialog = formular(page, "Mietverhältnis anlegen");
  await feld(mvDialog, "Beginn").fill("2025-06-01");
  await feld(mvDialog, "Kaltmiete (€ im Monat)").fill("1500");
  await feld(mvDialog, "Name").fill("Niemand");
  await mvDialog.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(mvDialog.getByText(/überschneidet sich mit der Selbstnutzung ab 01\.01\.2025/)).toBeVisible();
});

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
  await page.getByRole("tab", { name: "Zähler & Dokumente" }).click();
  await page.getByRole("link", { name: "Exposé", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Exposé" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("img", { name: "wohnzimmer" })).toBeVisible();

  // Miete, Kaution und „frei ab“ sind hier nur zu sehen: Sie stehen am Angebot der Neuvermietung.
  await page.getByRole("link", { name: "Bearbeiten" }).first().click();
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

test("§ 35a-Buchung am selbst genutzten Haus erscheint im Steuer-Report", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/wohnungen?belegung=selbst&art=HAUS");
  await page.getByRole("row").filter({ hasText: hausName }).getByRole("link", { name: "Haus", exact: true }).click();
  await page.getByRole("tab", { name: "Geld" }).click();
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
  await page.getByRole("tab", { name: "Geld" }).click();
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

  // Status mit einem Klick; Kandidat zählt nicht im Bestand.
  await page.getByRole("button", { name: "Angebot abgegeben" }).click();
  await expect(page.getByRole("button", { name: "Angebot abgegeben" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/wohnobjekte");
  await expect(page.getByText(kandidat)).toHaveCount(0);
  await page.goto("/kaufkandidaten");
  await expect(page.getByRole("link", { name: kandidat }).first()).toBeVisible();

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
  await expect(page.getByRole("heading", { name: "Mietrückstände" })).toBeVisible();
  // Die Karte zeigt nur die größten Rückstände; die Test-Datenbank sammelt Mietverhältnisse aus früheren Läufen.
  // Vollständig ist die Mieterliste mit dem Filter „mit Rückstand“ (Ziel von „Alle“ auf der Karte).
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
  await expect(page.getByRole("heading", { name: "Mietrückstände" })).toBeVisible();
  await page.goto("/mieter?konto=rueckstand&status=alle");
  await expect(page.getByRole("heading", { name: "Mieter", exact: true })).toBeVisible();
  await expect(page.getByText(mieterName)).toHaveCount(0);
});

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
  await expect(feld(erstellen, "Abrechnungsjahr")).toHaveValue("2025");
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
  await page.getByRole("link", { name: "Abrechnung anlegen" }).click();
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
  await kontext.close();
});

// Paket „erinnerungen“: Abgleich wie der Job im Worker, ohne Mitteilungen (der Worker läuft im Durchlauf nicht).
function erinnerungslauf() {
  execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/erinnerungen-lauf.ts"], { stdio: "pipe", timeout: 120_000 });
}

/** Nachgestellter Push-Dienst im Browser: Service Worker, PushManager und Erlaubnis (nichts geht an einen echten Dienst). */
async function nachgestelltesAbonnement(page: Page) {
  await page.addInitScript(() => {
    const b64 = (n: number, erstes?: number) => {
      const z = new Uint8Array(n).map((_, i) => (i === 0 && erstes !== undefined ? erstes : (i * 7 + 3) % 256));
      return btoa(String.fromCharCode(...z)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };
    let abo: unknown = null;
    const neu = () => {
      const endpoint = "https://fcm.googleapis.com/fcm/send/e2e-nachgestellt";
      const a = {
        endpoint,
        options: { applicationServerKey: null },
        toJSON: () => ({ endpoint, keys: { p256dh: b64(65, 4), auth: b64(16) } }),
        unsubscribe: async () => {
          abo = null;
          return true;
        },
      };
      return a;
    };
    const registrierung = { pushManager: { getSubscription: async () => abo, subscribe: async () => (abo = neu()) } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => registrierung } });
    let erlaubnis = "default";
    class NachgestellteMitteilung {
      static get permission() {
        return erlaubnis;
      }
      static async requestPermission() {
        erlaubnis = "granted";
        return erlaubnis;
      }
    }
    Object.defineProperty(window, "Notification", { configurable: true, value: NachgestellteMitteilung });
    if (!("PushManager" in window)) Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
  });
}

test("Erinnerungen: Glocke mit Zähler, „Was steht an“, gelesen, Gerät anmelden; erledigte Aufgabe verschwindet; eingeschränkte Person sieht nur ihre Hinweise", async ({ page, browser, baseURL }) => {
  const titel = `Durchlauf-Erinnerung ${lauf}`;
  const gestern = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  await alsAdmin(page);
  await page.goto(`${wohnungPfad}?reiter=aufgaben`);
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
  await expect(eintrag.getByRole("link", { name: new RegExp(titel) })).toHaveAttribute("href", `${wohnungPfad}?reiter=ueberblick#aufgaben`);
  await eintrag.getByRole("button", { name: "Gelesen" }).click();
  await expect(eintrag.getByRole("button", { name: "Gelesen" })).toHaveCount(0);
  // Paket „einstieg“: „Rückgängig machen“ in der Rückmeldung setzt den Hinweis wieder auf ungelesen
  const rueckgaengig = page.getByRole("status").getByRole("button", { name: "Rückgängig machen" });
  await expect(rueckgaengig).toBeVisible();
  await rueckgaengig.click();
  await expect(eintrag.getByRole("button", { name: "Gelesen" })).toBeVisible();
  await expect(page.getByRole("status").getByText("Wieder ungelesen")).toBeVisible();
  await eintrag.getByRole("button", { name: "Gelesen" }).click();
  await expect(eintrag.getByRole("button", { name: "Gelesen" })).toHaveCount(0);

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
  await expect(person.getByText(titel)).toBeVisible();
  await expect(person.getByText(hausName)).toHaveCount(0);
  await expect(person.getByText(/Lindenhof|Musterstraße/)).toHaveCount(0);
  await kontext.close();

  // Aufgabe erledigen → nach dem nächsten Lauf ist der Hinweis weg.
  await page.goto(`${wohnungPfad}?reiter=aufgaben`);
  await page.getByLabel(`Status von „${titel}“`).selectOption("ERLEDIGT");
  await expect(page.getByLabel(`Status von „${titel}“`)).toHaveCount(0);
  erinnerungslauf();
  await page.goto("/was-steht-an");
  await expect(page.getByRole("heading", { level: 1, name: "Was steht an" })).toBeVisible();
  await expect(page.getByText(titel)).toHaveCount(0);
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
  await page.goto(`${wohnungPfad}?reiter=finanzen`);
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
  await page.goto(`${wohnungPfad}?reiter=finanzen`);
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
  await ablegen.getByRole("button", { name: "In den Eingang legen" }).click();
  // Das Formular lädt die Seite neu; erst danach ist der Ablage-Dialog weg
  await expect(ablegen).toBeHidden();
  const eintrag = page.getByRole("listitem").filter({ hasText: `quittung-${lauf}.txt` });
  dialog = page.getByRole("dialog", { name: "Als Beleg buchen" });
  // Die Seite wurde nach dem Ablegen neu geladen: Der Knopf wirkt erst, wenn sein Handler hydriert ist.
  await expect(async () => {
    await eintrag.getByRole("button", { name: "Als Beleg buchen" }).click();
    await expect(dialog).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await waehleOrt(dialog, "Ort", { wert: `wohnung:${wohnungId}` });
  await buchungAusgabe(dialog, `Baumarkt ${lauf}`, "23,90");
  await dialog.getByRole("button", { name: "Buchen", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`quittung-${lauf}.txt`)).toHaveCount(0);
  await page.goto(`/finanzen?reiter=buchungen&ort=${encodeURIComponent(`wohnung:${wohnungId}`)}`);
  await page.getByRole("link", { name: `Baumarkt ${lauf}`, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Baumarkt ${lauf}` })).toBeVisible();
});

/** Paket „konto“: erfundene, je Lauf eindeutige IBAN mit gültiger Prüfziffer (BLZ 12030000). */
function laufIban(): string {
  const konto = String(parseInt(lauf, 36) % 10_000_000_000).padStart(10, "0");
  const bban = `12030000${konto}`;
  const pruef = BigInt(98) - (BigInt(`${bban}131400`) % BigInt(97));
  return `DE${String(pruef).padStart(2, "0")}${bban}`;
}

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
  await page.getByRole("tab", { name: "Vermietung" }).click();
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
    await expect(page).toHaveURL(/\/kontoabgleich\/import\//);
    await expect(page.locator("[data-zusammenfassung]")).toHaveText(erwartet);
  };

  // 1. Import: unbekannte IBAN → Vorschlag über den Namen; Kontoführung ohne Bezug
  await einlesen(eins, "2 Zeilen: 0 gebucht, 0 schon bekannt, 2 zur Prüfung, 0 übergangen");
  await page.getByRole("link", { name: "Zur Prüfliste" }).click();
  const karte = page.locator("[data-umsatz]").filter({ hasText: mieter });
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
  await page.getByRole("link", { name: "Zur Prüfliste" }).click();
  const doppelt = page.locator("[data-umsatz]").filter({ hasText: `Miete Dauerauftrag ${lauf}` });
  await expect(doppelt.locator("[data-befund]")).toBeVisible();
  await expect(doppelt.getByRole("button", { name: "Trotzdem buchen" })).toBeVisible();
  await doppelt.getByRole("button", { name: "Mit vorhandener Buchung verknüpfen" }).click();
  dialog = page.getByRole("dialog", { name: "Mit vorhandener Buchung verknüpfen" });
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
  // Objekt über die Brotkrumen der Einheit aus dem ersten Schritt (die Objektliste zeigt nicht alle Läufe)
  await page.goto(wohnungPfad);
  await page.locator('a[href^="/wohnobjekte/"]').filter({ hasText: objektName }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: objektName, exact: true })).toBeVisible();
  await page.getByRole("link", { name: /^Einheiten \d/ }).click();
  await page.getByRole("link", { name: "Einheit anlegen" }).click();
  await dialogAbschicken(page, "Einheit anlegen", { Bezeichnung: einheit, "Wohnfläche (m²)": "48" }, "Anlegen");
  await page.getByRole("link", { name: einheit, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: einheit, exact: true })).toBeVisible();
  const einheitPfad = new URL(page.url()).pathname;
  await page.goto(`${einheitPfad}?reiter=mietverhaeltnisse`);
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
  await page.goto(`${new URL(page.url()).pathname}?reiter=mietverhaeltnisse`);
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
    await page.goto(`${einheiten[name]}?reiter=finanzen`);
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
    await expect(page).toHaveURL(/\/kontoabgleich\/import\//);
    await expect(page.locator("[data-zusammenfassung]")).toHaveText(erwartet);
  };

  // 1. Erste Rate: Kassenzeichen unbekannt → von Hand aufteilen (Vorschlag nach Jahres-Grundsteuer) und merken
  await einlesen(datei(`grund-${lauf}-1.csv`, rate("15.02", "36,47")), "1 Zeile: 0 gebucht, 0 schon bekannt, 1 zur Prüfung, 0 übergangen");
  await page.getByRole("link", { name: "Zur Prüfliste" }).click();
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
  await page.goto(`${einheiten[gb]}?reiter=finanzen`);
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
  await person.goto(`${einheitPfad}?reiter=mietverhaeltnisse`);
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

/** Paket „einstieg2“: In der Rückfrage „Mietkonto führen ab“ (Beginn vor dem Vormonat) „ab Mietbeginn“ wählen. */
async function abMietbeginn(dialog: Locator) {
  const frage = dialog.locator("[data-konto-ab-frage]");
  await expect(frage).toBeVisible();
  await frage.getByLabel(/ab Mietbeginn/).check();
}
// Paket „navigation“: zehn Menüpunkte (passen bei 1280×720 ohne Scrollen), Reiter über den Seiten wechseln zwischen
// den bisherigen Adressen, frühere Reiter der Einheit führen auf den neuen Reiter mit Abschnitt, Übergabe am Handy.
test("Navigation: zehn Menüpunkte, Reiter, frühere Reiter-Adressen der Einheit, Übergabe am Handy bleibt im Schritt", async ({ page }) => {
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
    ["Steuer", "/finanzen?reiter=report"],
    ["Aufgaben", "/aufgaben"],
    ["Post", "/postfach"],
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

  // Einheit: fünf Reiter; frühere Reiter-Adressen führen auf den neuen Reiter und springen zum Abschnitt
  await page.goto(`${wohnungPfad}?reiter=zaehler`);
  await expect(page).toHaveURL(/[?&]reiter=dokumente#zaehler$/);
  await expect(page.getByRole("tab", { name: "Zähler & Dokumente" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#zaehler")).toBeInViewport();
  await expect(page.getByRole("tablist").getByRole("tab")).toHaveCount(5);
  await page.goto(`${wohnungPfad}?reiter=emails`);
  await expect(page).toHaveURL(/[?&]reiter=dokumente#emails$/);
  await page.goto(`${wohnungPfad}?reiter=abrechnungen`);
  await expect(page).toHaveURL(/[?&]reiter=finanzen#abrechnungen$/);
  await expect(page.getByRole("tab", { name: "Geld" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Abrechnungen", exact: true })).toBeVisible();
  // Bestand ohne Kaufrechnung: kein Reiter „Kauf“, die Kaufdaten stehen im Überblick
  await page.goto(`${wohnungPfad}?reiter=kauf`);
  await expect(page).toHaveURL(/[?&]reiter=ueberblick#kauf$/);
  await expect(page.getByRole("tab", { name: "Kauf" })).toHaveCount(0);
  await expect(page.locator("#kauf").getByText("Kaufpreis")).toBeVisible();
  await page.getByRole("tab", { name: "Vermietung" }).click();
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
  await expect(page.getByText("Vertrag erzeugt")).toBeVisible();
  await expect(page.getByRole("link", { name: "PDF öffnen (Fassung ohne Unterschrift)" })).toBeVisible();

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

/** Füllt die Pflichtangaben des Mietvertrags, die aus dem Bestand nicht vorbelegt sind (Paket „vertrag“). */
async function fuelleMietvertrag(page: Page) {
  // Felder tragen die Id „<useId>-<pfad>“; nur leere füllen
  const leer = async (pfad: string, wert: string) => {
    const f = page.locator(`[id$="-${pfad}"]`);
    for (let i = 0; i < (await f.count()); i++) if (!(await f.nth(i).inputValue())) await f.nth(i).fill(wert);
  };
  await leer("vermieter.name", `Vera Eigen ${lauf}`);
  await leer("vermieter.anschrift", "Eigenweg 1, 10115 Berlin");
  for (let i = 0; i < 5; i++) await leer(`mietsache.schluessel.${i}.anzahl`, "1");
  await leer("zahlung.iban", "DE89 3704 0044 0532 0130 00");
  await leer("zahlung.inhaber", `Vera Eigen ${lauf}`);
  await page.getByRole("group", { name: "Zustand bei Übergabe" }).getByRole("radio", { name: "unrenoviert" }).check();
}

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
    await page.goto(`${einheiten[name]}?reiter=finanzen`);
    await page.getByRole("button", { name: "Grundsteuer anlegen" }).click();
    await expect(await dialogAbschicken(page, "Grundsteuer anlegen", { Jahr: String(jahr), Jahresbetrag: euro(cent) }, "Anlegen")).toBeHidden();
    await page.goto(`${objektPfad}?reiter=einheiten`);
  }
  // Handbuchung der Rate von KB im Februar (wird beim Aufteilen verknüpft)
  await page.goto(`${einheiten[wb]}?reiter=finanzen`);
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
  await expect(page).toHaveURL(/\/kontoabgleich\/import\//);
  const importSeite = new URL(page.url()).pathname;
  await expect(page.locator("[data-zusammenfassung]")).toHaveText("1 Zeile: 0 gebucht, 0 schon bekannt, 1 zur Prüfung, 0 übergangen");
  await page.getByRole("link", { name: "Zur Prüfliste" }).click();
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
  await page.goto(`${einheiten[wa]}?reiter=finanzen`);
  await expect(page.getByRole("main")).not.toContainText(new RegExp(`${euro(viertelA)}\\s€`));
  await page.goto(`${einheiten[wb]}?reiter=finanzen`);
  await expect(page.getByRole("main")).toContainText(new RegExp(`${euro(viertelB)}\\s€`));
  await page.goto("/kontoabgleich?reiter=zuordnungen");
  await expect(page.locator("[data-aufteilung]").filter({ hasText: wa })).toHaveCount(0);
});

// Paket „nachzug“: Ordnet ein Administrator einer Person ein Objekt zu, sieht sie den Hinweis dazu beim nächsten Aufruf
// von „Was steht an“ – ohne Lauf des Workers (`erinnerungslauf()` wird hier bewusst nicht aufgerufen).
test("Admin ordnet einer Person ein Objekt zu → sie sieht sofort ihren Hinweis unter „Was steht an“", async ({ page, browser, baseURL }) => {
  const titel = `Nachzug-Aufgabe ${lauf}`;
  const gestern = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const email = `nachzug-${lauf}@example.com`;
  await alsAdmin(page);
  await page.goto(`${wohnungPfad}?reiter=ueberblick`);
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
  await expect(person.locator("li[data-hinweis=aufgabe]").filter({ hasText: titel })).toBeVisible();
  await expect(person.locator('a[href="/was-steht-an"] [data-zaehler]').first()).toBeVisible();
  await kontext.close();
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
  await expect(feld(erstellen, "Abrechnungsjahr")).toHaveValue("2025");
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
  await page.goto(`${wohnungPfad}?reiter=mietverhaeltnisse`);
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
  await expect(page).toHaveURL(new RegExp(`${wohnungPfad}\\?reiter=mietverhaeltnisse$`));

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

// Paket „fotos“: mehrere Fotos → ein PDF. Die drei Bilder unterscheiden sich im Format, damit die Reihenfolge der
// Seiten im PDF erkennbar ist (quer, hoch, klein und quer).
const fotoDatei = (name: string, breite: number, hoehe: number) => ({ name, mimeType: "image/png", buffer: testPng(breite, hoehe) });
const FOTO_QUER = fotoDatei("seite-quer.png", 900, 600);
const FOTO_HOCH = fotoDatei("seite-hoch.png", 600, 900);
const FOTO_KLEIN = fotoDatei("seite-klein.png", 300, 200);
let fotosMvPfad = "";

/** Seiten des Dokuments auf der offenen Dokumentseite: Ausrichtung und Breite des Bilds im PDF. */
async function pdfSeiten(page: Page): Promise<string[]> {
  const antwort = await page.request.get(`/api${new URL(page.url()).pathname}/datei`);
  expect(antwort.headers()["content-type"]).toBe("application/pdf");
  const pdf = await PDFDocument.load(await antwort.body());
  return pdf.getPages().map((s) => (s.getWidth() > s.getHeight() ? "quer" : "hoch"));
}

test("Drei Fotos am Mietverhältnis als ein PDF ablegen: Reihenfolge ändern, gemischte Auswahl abgelehnt, drei Seiten", async ({ page }) => {
  await alsAdmin(page);
  await page.goto("/wohnobjekte");
  await page.getByRole("link", { name: "Haus anlegen" }).first().click();
  await dialogAbschicken(page, "Selbstständiges Haus anlegen", { Name: `Haus Fotos ${lauf}`, "Straße und Hausnummer": "Fotoweg 1", PLZ: "04109", Ort: "Leipzig" }, "Anlegen");
  await expect(page.getByRole("heading", { level: 1, name: "Haus", exact: true })).toBeVisible();
  await page.goto(`${new URL(page.url()).pathname}?reiter=mietverhaeltnisse`);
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
    await dialog.getByRole("button", { name: "In den Eingang legen" }).click();
    await expect(dialog).toBeHidden();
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
  await page.goto(`${wohnungPfad}?reiter=finanzen`);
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

  await page.goto(`${steuer2.pfadA}?reiter=finanzen`);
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
  await page.goto(`${new URL(page.url()).pathname}?reiter=finanzen`);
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

/** Text eines PDFs, das unter `href` liegt (mit der Anmeldung der Seite geladen). */
async function pdfUnter(page: Page, href: string) {
  const antwort = await page.request.get(href);
  expect(antwort.ok()).toBe(true);
  const daten = await antwort.body();
  const pdf = await lesePdf(daten);
  return { seiten: pdf.seiten.map((x) => x.replace(/\s+/g, " ")), text: pdf.text.replace(/\s+/g, " ") };
}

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
  await page.goto(`${einheit}?reiter=mietverhaeltnisse`);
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
  await mvReiter(page, "Abrechnungen");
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
  await hochladen.getByRole("button", { name: "Hochladen", exact: true }).click();
  await expect(hochladen).toBeHidden();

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
  await page.goto(`${weg}?schritt=ergebnis`);
  await page.getByRole("button", { name: "Als versendet markieren" }).click();
  await page.getByRole("dialog", { name: "Abrechnung versendet?" }).getByRole("button", { name: "Versendet", exact: true }).click();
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
  await page.getByRole("button", { name: "Vertrag erzeugen" }).click();
  await page.getByRole("dialog", { name: "Vertrag erzeugen?" }).getByRole("button", { name: "Vertrag erzeugen" }).click();
  await expect(page.getByText("Vertrag erzeugt")).toBeVisible();
  const pdf = await pdfUnter(page, (await page.getByRole("link", { name: "PDF öffnen (Fassung ohne Unterschrift)" }).getAttribute("href"))!);
  expect(pdf.text).toContain("Lindenallee 12, App. 3, 22041 Hamburg");
  expect(pdf.text).toContain("Mietkonto Lindenallee");
  expect(pdf.text).toContain("DE89 3704 0044 0532 0130 00");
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
  await page.goto(`${einheit}?reiter=mietverhaeltnisse`);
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
  await page.getByRole("tab", { name: "Vermietung" }).click();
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
  await page.getByRole("tab", { name: "Vermietung" }).click();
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
  await page.getByRole("tab", { name: "Vermietung" }).click();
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
    await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
    await expect(dialog).toBeHidden();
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
  await page.goto(`${wohnungPfad}?reiter=finanzen`);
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

// Paket „scan“. Das Testfoto ist gerechnet: ein A4-Blatt (700 × 990 Punkte), um 8° gedreht, auf dunklem Tisch.
const A4_VERHAELTNIS = 990 / 700;
async function blattFoto(name: string, mitBlatt = true) {
  const [b, h, w] = [900, 1200, (8 * Math.PI) / 180];
  const ecke = (x: number, y: number) => ({ x: (b / 2 + x * Math.cos(w) - y * Math.sin(w)) / b, y: (h / 2 + x * Math.sin(w) + y * Math.cos(w)) / h });
  const foto = erzeugeFoto({ breite: b, hoehe: h, untergrund: "dunkel", blaetter: mitBlatt ? [{ ecken: [ecke(-350, -495), ecke(350, -495), ecke(350, 495), ecke(-350, 495)] }] : [] });
  const jpeg = sharp(Buffer.from(foto.daten.buffer), { raw: { width: b, height: h, channels: 4 } }).removeAlpha().jpeg({ quality: 90 });
  return { name, mimeType: "image/jpeg", buffer: await jpeg.toBuffer() };
}
/** Höhe ÷ Breite des abgelegten Bilds bzw. der Bilder im abgelegten PDF (auf der offenen Dokumentseite) */
async function bildVerhaeltnisse(page: Page): Promise<number[]> {
  const antwort = await page.request.get(`/api${new URL(page.url()).pathname}/datei`);
  const inhalt = await antwort.body();
  const bilder: Uint8Array[] = [new Uint8Array(inhalt)];
  if (antwort.headers()["content-type"] === "application/pdf") {
    bilder.length = 0;
    for (const s of (await PDFDocument.load(inhalt)).getPages()) {
      const x = s.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
      bilder.push((x.lookup(x.keys()[0]) as PDFRawStream).contents);
    }
  }
  return Promise.all(bilder.map(async (d) => sharp(d).metadata().then((m) => m.height / m.width)));
}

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
    await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
    await expect(dialog).toBeHidden();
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
  await hochladen.getByRole("button", { name: "Hochladen", exact: true }).click();
  await expect(hochladen).toBeHidden();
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
  await ablegen.getByRole("button", { name: "In den Eingang legen" }).click();
  await expect(ablegen).toBeHidden();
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
  await page.getByRole("tab", { name: "Vermietung" }).click();
  await page.getByRole("button", { name: "Neuvermietung beginnen" }).click();
  await dialogAbschicken(page, "Neuvermietung beginnen", { "Kaltmiete im Monat": "700", "Kalte Nebenkosten im Monat": "120", "Heizkosten im Monat": "80", Kaution: "2100" }, "Beginnen");
  await expect(page).toHaveURL(/\/neuvermietungen\/[^/?]+$/);
  const neuvermietung = page.url();
  await page.getByTestId("angebot-karte").getByRole("button", { name: "Ändern" }).click();
  await expect(await dialogAbschicken(page, "Angebot ändern", { "Haushaltsstrom über die Nebenkosten": "30" }, "Speichern")).toBeHidden();
  await expect(page.getByTestId("angebot-karte")).toContainText(/820,00\s€/); // Bruttokaltmiete
  // Vertragsbedingungen: gelten für den Vertragsentwurf und später für den Mietvertrag
  await expect(page.getByTestId("fehlt-karte")).toContainText("Zustand bei Übergabe");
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
  const phase = page.locator('[data-phase="ANMIETUNG"]');
  await expect(page.locator('[data-phase="ENTSCHEIDUNG"]').getByRole("button")).toHaveCount(0);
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
  await page.getByRole("dialog", { name: "Vertragsentwurf erzeugen?" }).getByRole("button", { name: "PDF erzeugen", exact: true }).click();
  const entwurfHref = await page.getByTestId("schreiben-karte").getByRole("link", { name: /^Vertragsentwurf/ }).getAttribute("href");
  const entwurfPdf = (await lesePdf(await (await page.request.get(entwurfHref!)).body())).text.replace(/\s+/g, " ");
  for (const t of ["zu gleichen Teilen je Wohneinheit", "übergibt die Wohnung renoviert", "aus einer Anlage des Hauses (Blockheizkraftwerk im Keller)", "eine monatliche Vorauszahlung von 150,00 €", "Monatlich insgesamt 930,00 €"]) expect(entwurfPdf).toContain(t);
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
  await expect(page).toHaveURL(/\/mietverhaeltnisse\/[^/?]+\?uebernommen=1$/);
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

  // Die Neuvermietung ist damit abgeschlossen und nur noch lesbar
  await page.goto(neuvermietung);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("vermietet");
  await expect(page.getByRole("link", { name: "Interessent anlegen" })).toHaveCount(0);
  await page.goto(uebernommen);

  // Angebot im selben Schritt: Entwurf des Mietvertrags mit den Vertragsdaten
  await page.getByRole("button", { name: "Mietvertrag als Entwurf anlegen" }).click();
  await expect(page).toHaveURL(/\/mietvertraege\/[^/?]+/);
  await expect(page.getByLabel("Geburtsdatum").first()).toHaveValue("1990-05-06");
  await expect(page.getByLabel("Bisherige Anschrift").first()).toHaveValue(`Altweg ${lauf}`);
  await expect(page.getByTestId("abweichungen")).toContainText("stimmt mit ihnen überein");
  await expect(page.getByLabel("Vorauszahlung monatlich")).toHaveValue("150,00");
  await page.getByRole("radio", { name: "unrenoviert", exact: true }).check();
  await expect(page.getByTestId("abweichungen")).toContainText("Anders als dort: Zustand bei Übergabe");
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
    await expect(page.getByRole("tab", { name: "Nutzung" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Exposé" })).toHaveCount(0);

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

/** Zeilen direkt in die Datenbank des Durchlaufs, für Daten, die sonst nur von außen kommen (abgerufene E-Mail). */
async function inDatenbank(anweisungen: [string, unknown[]][]) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    for (const [sql, werte] of anweisungen) await client.query(sql, werte);
  } finally {
    await client.end();
  }
}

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
    await page.goto(`${einheitPfad}?reiter=mietverhaeltnisse`);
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
