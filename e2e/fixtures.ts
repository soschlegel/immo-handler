// Gemeinsame Bausteine des Browser-Durchlaufs (npm run test:browser): `test` beobachtet jede Seite auf CSP-Verstöße
// (Ereignis securitypolicyviolation) und Konsolenfehler und lässt den Test am Ende scheitern, wenn welche auftraten.
// Vor `goto`, `reload` und dem Ende des Tests wartet es auf laufende Antworten: Next überträgt Seiten als Strom, auch nach
// dem Speichern im Hintergrund. Verlässt der Test die Seite mitten darin, meldet der Server „The destination stream
// errored while writing data“. Nach `goto` und `reload` wartet es, bis die Bedienelemente bereit sind.

import { test as basis, expect, type Browser, type BrowserContext, type Locator, type Page, type Request } from "@playwright/test";

export { expect };

const offen = new WeakMap<Page, Set<Request>>();

/** Wartet, bis keine Anfrage der Seite mehr läuft und kurz keine neue kommt; nach 5 s geht es in jedem Fall weiter. */
async function warteAufAntworten(page: Page): Promise<void> {
  const ende = Date.now() + 5_000;
  let ruhigSeit = Date.now();
  while (!page.isClosed() && Date.now() < ende) {
    if (offen.get(page)?.size) ruhigSeit = Date.now();
    else if (Date.now() - ruhigSeit >= 50) return;
    await new Promise((r) => setTimeout(r, 10));
  }
}

/**
 * Wartet nach dem Laden einer Adresse, bis React alle Bedienelemente übernommen hat (Hydrierung): Vorher gehen Eingaben
 * verloren und Knöpfe wirken nicht – auf einem ausgelasteten Rechner dauert das Sekunden. React merkt sich die
 * Eigenschaften am Element; daran ist die Übernahme erkennbar. Solange die Seite noch ankommt, zählt sie nicht als bereit: Gleich nach dem Wechsel
 * (Formular, das die Seite neu lädt) gibt es noch gar keine Knöpfe, und „alle Knöpfe übernommen“ stimmte sofort (Paket „luecken3“). Nach 15 s geht es in jedem Fall weiter.
 */
export async function warteAufHydrierung(page: Page): Promise<void> {
  const fertig = () => {
    if (document.readyState === "loading") return false;
    const teile = [...document.querySelectorAll("button, input:not([type=hidden]), select, textarea, summary")];
    return teile.every((t) => Object.keys(t).some((k) => k.startsWith("__reactProps$")));
  };
  // Leitet die Seite im Browser weiter, verschwindet der Kontext der Abfrage; dann zählt die neue Seite.
  await page.waitForFunction(fertig, undefined, { timeout: 15_000, polling: 50 }).catch(() => console.log(`(nicht vollständig hydriert: ${page.url()})`));
}

function zaehleAnfragen(page: Page, bisBereit = warteAufHydrierung): void {
  const laufend = new Set<Request>();
  offen.set(page, laufend);
  page.on("request", (r) => laufend.add(r));
  page.on("requestfinished", (r) => laufend.delete(r));
  page.on("requestfailed", (r) => laufend.delete(r));
  const { goto, reload } = page;
  page.goto = async (...a) => {
    await warteAufAntworten(page);
    const antwort = await goto.apply(page, a);
    await bisBereit(page);
    return antwort;
  };
  page.reload = async (...a) => {
    await warteAufAntworten(page);
    const antwort = await reload.apply(page, a);
    await bisBereit(page);
    return antwort;
  };
}

/** Lässt alle Seiten eines Browser-Kontexts auf laufende Antworten warten, auch vor `close` (Aufruf vor `newPage`). */
export function verlasseRuhig(ctx: BrowserContext, bisBereit = warteAufHydrierung): void {
  ctx.pages().forEach((p) => zaehleAnfragen(p, bisBereit));
  ctx.on("page", (p) => zaehleAnfragen(p, bisBereit));
  const { close } = ctx;
  ctx.close = async (...a) => {
    await Promise.all(ctx.pages().map(warteAufAntworten));
    return close.apply(ctx, a);
  };
}

/**
 * Eigener Kontext, in dem die Skript-Dateien der Seiten hängen bleiben, bis `gibFrei` sie durchlässt (Paket „formpost“): Die Seite ist zu
 * sehen, React hat sie noch nicht übernommen – wie auf einem langsamen Gerät. `anfragen` schreibt jede Anfrage mit („POST /pfad?…“).
 */
export async function vorDerHydrierung(browser: Browser, baseURL: string | undefined) {
  const ctx = await browser.newContext({ baseURL, locale: "de-DE", timezoneId: "Europe/Berlin", serviceWorkers: "block" });
  verlasseRuhig(ctx, async () => undefined);
  let gibFrei = () => {};
  const frei = new Promise<void>((r) => (gibFrei = r));
  await ctx.route(/\/_next\/static\/.*\.js/, async (route) => {
    await frei;
    await route.continue().catch(() => undefined); // die Seite kann schon weg sein
  });
  const page = await ctx.newPage();
  const anfragen: string[] = [];
  page.on("request", (r) => anfragen.push(`${r.method()} ${r.url()}`));
  return { ctx, page, anfragen, gibFrei };
}

/** Sendet ein Formular ab, wie es der Browser ohne React täte, auch wenn sein Knopf noch gesperrt ist. */
export async function sendeOhneReact(formular: Locator): Promise<void> {
  const page = formular.page();
  await Promise.all([page.waitForEvent("domcontentloaded"), formular.evaluate((f) => HTMLFormElement.prototype.submit.call(f as HTMLFormElement))]);
}

/** Sammelt CSP-Verstöße und Konsolenfehler aller Seiten eines Browser-Kontexts und lässt sie ruhig verlassen. */
export async function beobachte(ctx: BrowserContext, meldungen: string[]): Promise<void> {
  await ctx.exposeFunction("__browsertestCsp", (text: string) => meldungen.push(`CSP: ${text}`));
  await ctx.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      const melde = (window as unknown as { __browsertestCsp?: (t: string) => void }).__browsertestCsp;
      melde?.(`${e.effectiveDirective} blockiert ${e.blockedURI || "(inline)"} (${e.sourceFile || "?"}:${e.lineNumber})`);
    });
  });
  verlasseRuhig(ctx);
  const seite = (page: Page) => {
    page.on("console", (m) => {
      if (m.type() === "error") meldungen.push(`Konsole (${page.url()}): ${m.text().slice(0, 500)}`);
    });
    page.on("pageerror", (e) => meldungen.push(`Seitenfehler (${page.url()}): ${e.message.slice(0, 500)}`));
  };
  ctx.pages().forEach(seite);
  ctx.on("page", seite);
}

export const test = basis.extend<{ meldungen: string[] }>({
  meldungen: [
    async ({ context }, use) => {
      const meldungen: string[] = [];
      await beobachte(context, meldungen);
      await use(meldungen);
      await Promise.all(context.pages().map(warteAufAntworten));
      expect(meldungen, "CSP-Verstöße oder Konsolenfehler").toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Dokumentauswahl (Paket „dokumente2“, `src/components/ui/dokumentauswahl.tsx`): öffnet das Feld, sucht nach dem Titel und
 * wählt den Eintrag. `feld` ist das geschlossene Feld (über seine Beschriftung). Gilt für Aufklappfeld und Blatt am Handy.
 */
export async function waehleDokument(feld: Locator, titel: string): Promise<void> {
  const liste = await oeffneDokumentauswahl(feld);
  const suche = liste.getByRole("combobox", { name: "Dokument suchen" });
  if (await suche.isVisible()) await suche.fill(titel);
  const weitere = liste.locator('[data-zeile="weitere"]');
  if (await weitere.isVisible()) await weitere.click();
  await liste.locator('[data-zeile="dokument"]').filter({ has: feld.page().getByText(titel, { exact: true }) }).first().click();
  await expect(liste).toHaveCount(0);
  await expect(feld).toContainText(titel);
}

/** Öffnet eine Dokumentauswahl und liefert ihre Liste. */
export async function oeffneDokumentauswahl(feld: Locator): Promise<Locator> {
  const liste = feld.locator("xpath=..").locator("[data-dokumentliste]");
  // Direkt nach dem Laden wirkt der Klick erst, wenn das Feld bereit ist.
  await expect(async () => {
    if (!(await liste.isVisible())) await feld.click();
    await expect(liste).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  return liste;
}
