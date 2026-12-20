// Gemeinsame Bausteine des Browser-Durchlaufs (npm run test:browser): `test` beobachtet jede Seite auf CSP-Verstöße
// (Ereignis securitypolicyviolation) und Konsolenfehler und lässt den Test am Ende scheitern, wenn welche auftraten.

import { test as basis, expect, type BrowserContext, type Page } from "@playwright/test";

export { expect };

/** Sammelt CSP-Verstöße und Konsolenfehler aller Seiten eines Browser-Kontexts. */
export async function beobachte(ctx: BrowserContext, meldungen: string[]): Promise<void> {
  await ctx.exposeFunction("__browsertestCsp", (text: string) => meldungen.push(`CSP: ${text}`));
  await ctx.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      const melde = (window as unknown as { __browsertestCsp?: (t: string) => void }).__browsertestCsp;
      melde?.(`${e.effectiveDirective} blockiert ${e.blockedURI || "(inline)"} (${e.sourceFile || "?"}:${e.lineNumber})`);
    });
  });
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
      expect(meldungen, "CSP-Verstöße oder Konsolenfehler").toEqual([]);
    },
    { auto: true },
  ],
});
