// Gemeinsame Bausteine der Gruppen des Browser-Durchlaufs (e2e/*.spec.ts): Anmeldung, Formulare, Ortsauswahl, Testdateien.
// Beobachtung der Seiten (CSP, Konsole) und Dokumentauswahl stehen in fixtures.ts, die Grunddaten in grundlage.ts.

import { execFileSync } from "node:child_process";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import type { Locator, Page } from "@playwright/test";
import { Client } from "pg";
import sharp from "sharp";
import { erzeugeFoto } from "../src/lib/scan/test-hilfe";
import { testUnterschrift } from "../src/lib/unterschrift/test-hilfe";
import { lesePdf, testPng } from "../src/server/pdf/test-hilfe";
import { expect, warteAufHydrierung } from "./fixtures";
import { lauf } from "./grundlage";

/** Kleinstes gültiges PNG (1 × 1 Pixel) für den Foto-Upload. */
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");

/** Eingabe zur Beschriftung; Pflichtfelder tragen ein „*“ hinter der Beschriftung. */
export function feld(bereich: Page | Locator, beschriftung: string): Locator {
  const genau = beschriftung.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return bereich.getByLabel(new RegExp(`^${genau}\\*?$`));
}

/** Test-Anmeldung als Admin (nur gegen eine Datenbank mit Namen auf _dev). */
export async function alsAdmin(page: Page) {
  await page.goto("/anmelden");
  await page.getByRole("button", { name: "Als Test-Admin anmelden" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/");
}

/** Offenes Formular nach Titel: Popup und Detailfeld haben die Rolle „dialog“, eine Formularseite „form“ (Paket „detailfeld“). */
export function formular(page: Page, titel: string): Locator {
  return page.getByRole("dialog", { name: titel }).or(page.getByRole("form", { name: titel }));
}

const LEISTE = /^Bereiche de[sr] (Wohnobjekts|Einheit|Mietverhältnisses)$/;

/** Reiterleiste an Wohnobjekt, Einheit und Mietverhältnis (`src/lib/reiter.ts`) */
export const reiterLeiste = (page: Page, name: string | RegExp = LEISTE): Locator => page.getByRole("navigation", { name });

/** Reiter nach seinem Namen; dahinter kann eine Zahl stehen. */
export const reiterLink = (page: Page, name: string, leiste?: string): Locator => reiterLeiste(page, leiste).getByRole("link", { name: new RegExp(`^${name}( \\d+)?$`) });

/** Nur in der Leiste der genannten Seite: Die Namen sind überall gleich, und beim Seitenwechsel steht die alte Leiste noch einen Moment da. */
async function wechsle(page: Page, name: string, leiste: string) {
  const link = reiterLink(page, name, leiste);
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
}

/** Reiter am offenen Mietverhältnis wechseln (Paket „mietreiter“). */
export const mvReiter = (page: Page, name: "Übersicht" | "Vertrag" | "Geld" | "Dokumente & Post" | "Vorgänge") => wechsle(page, name, "Bereiche des Mietverhältnisses");

/** Reiter an der offenen Einheit wechseln (Paket „reiter“). */
export const einheitReiter = (page: Page, name: "Übersicht" | "Vermietung" | "Geld" | "Dokumente & Post" | "Vorgänge" | "Zähler" | "Exposé") => wechsle(page, name, "Bereiche der Einheit");

/** Schritt der Schrittleiste (Paket „gefuehrt“) nach seiner Id aus src/lib/neuvermietung/weg.ts */
export const wegSchritt = (page: Page, id: string): Locator => page.getByTestId("weg-leiste").locator(`[data-schritt="${id}"]`);

/** Rückfrage „Änderungen verwerfen?“ bestätigen. */
export async function verwerfen(page: Page) {
  await page.getByRole("dialog", { name: "Änderungen verwerfen?" }).getByRole("button", { name: "Änderungen verwerfen", exact: true }).click();
}

/**
 * Ortsauswahl (Paket „optik“): öffnet das Feld und wählt einen Eintrag – über seinen Wert oder über Wohnobjekt und Einheit;
 * ohne `einheit` das Wohnobjekt selbst, mit `mieter` ein Mietverhältnis (steht unter der Einheit), mit `eintrag` ein Eintrag ohne Gruppe. Gilt für Aufklappfeld und Blatt am Handy.
 */
export async function waehleOrt(bereich: Page | Locator, beschriftung: string, wahl: { wert: string } | { eintrag: string } | { objekt: string; einheit?: string; mieter?: string }) {
  const auswahl = feld(bereich, beschriftung);
  const liste = auswahl.locator("xpath=..").locator("[data-ortsliste]");
  // Fehlt das Feld (Dialog ging nicht auf), soll das hier stehen und nicht als Zeitüberschreitung der Schleife.
  await expect(auswahl, `Feld „${beschriftung}“ der Ortsauswahl`).toBeEnabled();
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
        : wahl.mieter
          ? gruppe!.getByRole("option").filter({ hasText: wahl.mieter }).filter({ hasText: /läuft seit|künftig: ab|früher:/ })
        : wahl.einheit
          ? gruppe!.getByRole("option", { name: wahl.einheit, exact: true })
          : gruppe!.locator('[data-wert^="wohnobjekt:"]');
  await eintrag.click();
  await expect(liste).toHaveCount(0);
}

/**
 * Vorgeschlagen ist das letzte abgeschlossene Jahr. Die Schritte rechnen mit festen Daten aus 2025; ohne die Angabe
 * schlügen sie ab dem 1. Januar 2027 fehl.
 */
export async function abrechnungsjahr2025(jahr: Locator) {
  await expect(jahr).toHaveValue(String(new Date().getFullYear() - 1));
  await jahr.fill("2025");
}

/** Schickt „Dateien in den Eingang legen“ ab. Das Formular lädt die Seite neu; danach sind ihre Knöpfe bereit. */
export async function legeInDenEingang(dialog: Locator) {
  await dialog.getByRole("button", { name: "In den Eingang legen" }).click();
  await expect(dialog).toBeHidden();
  await warteAufHydrierung(dialog.page());
}

/**
 * Wartet nach dem Speichern, bis ein Detailfeld zu und aus der Adresse ist. Ein geschlossenes Fenster genügt nicht: Die App geht danach einen
 * Schritt im Verlauf zurück, und Next holt die Seite neu (gemessen gut 0,1 s später). Ein `goto` dazwischen bricht in Firefox und WebKit ab oder
 * landet auf der alten Seite. Ist die Adresse zurück, läuft der Abruf schon, und `goto` wartet ihn ab (fixtures.ts).
 */
export async function warteAufGeschlossen(dialog: Locator) {
  await expect(dialog).toBeHidden();
  await expect(dialog.page()).not.toHaveURL(/[?&]formular=/);
}

/** Schickt „Dokument hochladen“ ab und wartet, bis das Dokument in der Liste steht. Ist es dort nicht zu sehen (eingeklappt), `titel` weglassen. */
export async function ladeHoch(dialog: Locator, titel?: string) {
  const page = dialog.page();
  await dialog.getByRole("button", { name: "Hochladen", exact: true }).click();
  await warteAufGeschlossen(dialog);
  if (titel !== undefined) await expect(page.getByRole("link", { name: titel, exact: true }).first()).toBeVisible();
}

/** Füllt das offene Formular (Popup, Detailfeld oder Formularseite) und schickt es ab. */
export async function dialogAbschicken(page: Page, titel: string, felder: Record<string, string>, knopf: string) {
  const dialog = formular(page, titel);
  await expect(dialog).toBeVisible();
  for (const [beschriftung, wert] of Object.entries(felder)) await feld(dialog, beschriftung).fill(wert);
  await dialog.getByRole("button", { name: knopf, exact: true }).click();
  return dialog;
}

/**
 * Hinweis unter „Was steht an“ zeigen: Steckt er in einer Sammelzeile (Paket „feinschliff“, ab drei gleichartigen), klappt sie auf. Vor jedem
 * Klick auf einen Hinweis aufrufen, denn wie viele gleichartige es gibt, hängt von anderen Schritten ab.
 */
export async function zeigeHinweis(hinweis: Locator) {
  await hinweis.waitFor({ state: "attached" });
  const zu = hinweis.locator("xpath=ancestor::li[@data-buendel]").locator('button[aria-expanded="false"]');
  await expect(async () => {
    if (await zu.count()) await zu.click({ timeout: 1000 });
    await expect(hinweis).toBeVisible({ timeout: 1000 });
  }).toPass();
}

// Paket „erinnerungen“: Abgleich wie der Job im Worker, ohne Mitteilungen (der Worker läuft im Durchlauf nicht).
export function erinnerungslauf() {
  execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/erinnerungen-lauf.ts"], { stdio: "pipe", timeout: 120_000 });
}

/** Nachgestellter Push-Dienst im Browser: Service Worker, PushManager und Erlaubnis (nichts geht an einen echten Dienst). */
export async function nachgestelltesAbonnement(page: Page) {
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

/** Paket „konto“: erfundene, je Lauf eindeutige IBAN mit gültiger Prüfziffer (BLZ 12030000). */
export function laufIban(): string {
  const konto = String(parseInt(lauf, 36) % 10_000_000_000).padStart(10, "0");
  const bban = `12030000${konto}`;
  const pruef = BigInt(98) - (BigInt(`${bban}131400`) % BigInt(97));
  return `DE${String(pruef).padStart(2, "0")}${bban}`;
}

/** Paket „einstieg2“: In der Rückfrage „Mietkonto führen ab“ (Beginn vor dem Vormonat) „ab Mietbeginn“ wählen. */
export async function abMietbeginn(dialog: Locator) {
  const frage = dialog.locator("[data-konto-ab-frage]");
  await expect(frage).toBeVisible();
  await frage.getByLabel(/ab Mietbeginn/).check();
}

/** Füllt die Pflichtangaben des Mietvertrags, die aus dem Bestand nicht vorbelegt sind (Paket „vertrag“). */
export async function fuelleMietvertrag(page: Page) {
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

/** Paket „vertragrest“: Nach „Vertrag erzeugen“ steht die Dateiansicht mit dem PDF offen; „Zurück“ führt zum erzeugten Vertrag. */
export async function vomPdfZumVertrag(page: Page, vertragPfad: string) {
  await expect(page).toHaveURL(/\/datei\/dokument\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name: /^Mietvertrag.*\.pdf$/ })).toBeVisible();
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${vertragPfad}$`));
  await expect(page.getByText("Vertrag erzeugt")).toBeVisible();
}

// Paket „fotos“: mehrere Fotos → ein PDF. Die drei Bilder unterscheiden sich im Format, damit die Reihenfolge der
// Seiten im PDF erkennbar ist (quer, hoch, klein und quer).
export const fotoDatei = (name: string, breite: number, hoehe: number) => ({ name, mimeType: "image/png", buffer: testPng(breite, hoehe) });

export const FOTO_QUER = fotoDatei("seite-quer.png", 900, 600);

export const FOTO_HOCH = fotoDatei("seite-hoch.png", 600, 900);

export const FOTO_KLEIN = fotoDatei("seite-klein.png", 300, 200);

/** Seiten des Dokuments auf der offenen Dokumentseite: Ausrichtung und Breite des Bilds im PDF. */
export async function pdfSeiten(page: Page): Promise<string[]> {
  const antwort = await page.request.get(`/api${new URL(page.url()).pathname}/datei`);
  expect(antwort.headers()["content-type"]).toBe("application/pdf");
  const pdf = await PDFDocument.load(await antwort.body());
  return pdf.getPages().map((s) => (s.getWidth() > s.getHeight() ? "quer" : "hoch"));
}

/** Text eines PDFs, das unter `href` liegt (mit der Anmeldung der Seite geladen). */
export async function pdfUnter(page: Page, href: string) {
  const antwort = await page.request.get(href);
  expect(antwort.ok()).toBe(true);
  const daten = await antwort.body();
  const pdf = await lesePdf(daten);
  return { seiten: pdf.seiten.map((x) => x.replace(/\s+/g, " ")), text: pdf.text.replace(/\s+/g, " ") };
}

// Paket „scan“. Das Testfoto ist gerechnet: ein A4-Blatt (700 × 990 Punkte), um 8° gedreht, auf dunklem Tisch.
export const A4_VERHAELTNIS = 990 / 700;

export async function blattFoto(name: string, mitBlatt = true) {
  const [b, h, w] = [900, 1200, (8 * Math.PI) / 180];
  const ecke = (x: number, y: number) => ({ x: (b / 2 + x * Math.cos(w) - y * Math.sin(w)) / b, y: (h / 2 + x * Math.sin(w) + y * Math.cos(w)) / h });
  const foto = erzeugeFoto({ breite: b, hoehe: h, untergrund: "dunkel", blaetter: mitBlatt ? [{ ecken: [ecke(-350, -495), ecke(350, -495), ecke(350, 495), ecke(-350, 495)] }] : [] });
  const jpeg = sharp(Buffer.from(foto.daten.buffer), { raw: { width: b, height: h, channels: 4 } }).removeAlpha().jpeg({ quality: 90 });
  return { name, mimeType: "image/jpeg", buffer: await jpeg.toBuffer() };
}

/** Zahl der Bilder im PDF unter `href`, ohne Angabe im Dokument der offenen Dokumentseite */
export async function bilderImPdf(page: Page, href = `/api${new URL(page.url()).pathname}/datei`): Promise<number> {
  const antwort = await page.request.get(href);
  const seiten = (await PDFDocument.load(await antwort.body())).getPages();
  return seiten.reduce((n, s) => n + (s.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)?.keys().length ?? 0), 0);
}

/** Paket „unterschrift“: gerechnetes Foto einer Unterschrift auf ungleichmäßig hellem Papier */
export async function unterschriftFoto(name: string) {
  const t = testUnterschrift();
  const jpeg = sharp(Buffer.from(t.daten.buffer), { raw: { width: t.breite, height: t.hoehe, channels: 4 } }).removeAlpha().jpeg({ quality: 90 });
  return { name, mimeType: "image/jpeg", buffer: await jpeg.toBuffer() };
}

/** Höhe ÷ Breite des abgelegten Bilds bzw. der Bilder im abgelegten PDF (auf der offenen Dokumentseite) */
export async function bildVerhaeltnisse(page: Page): Promise<number[]> {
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

/** Zeilen direkt in die Datenbank des Durchlaufs, für Daten, die sonst nur von außen kommen (abgerufene E-Mail). */
export async function inDatenbank(anweisungen: [string, unknown[]][]) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    for (const [sql, werte] of anweisungen) await client.query(sql, werte);
  } finally {
    await client.end();
  }
}

/**
 * Öffnet eine Adresse so, dass die Seite sichtbar, aber noch nicht bereit ist (Paket „klicks“): Alle Skript-Dateien der App bleiben hängen, bis
 * die zurückgegebene Funktion sie freigibt. Dazwischen liegt das tote Fenster vor der Hydrierung. `goto` würde auf die Hydrierung warten.
 */
export async function ladeUnfertig(page: Page, adresse: string): Promise<() => Promise<void>> {
  let frei = () => {};
  const warte = new Promise<void>((r) => (frei = r));
  const muster = /\/_next\/static\/.*\.js(\?|$)/;
  await page.route(muster, async (route) => {
    await warte;
    await route.continue().catch(() => {});
  });
  await page.evaluate((a) => {
    (window as unknown as { alteSeite: boolean }).alteSeite = true;
    window.location.assign(a);
  }, new URL(adresse, page.url()).href);
  await page.waitForFunction(() => !(window as unknown as { alteSeite?: boolean }).alteSeite && document.readyState !== "loading");
  return async () => {
    frei();
    await warteAufHydrierung(page);
    await page.unroute(muster);
  };
}
