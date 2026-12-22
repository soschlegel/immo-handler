// Stößt einen Abgleich der Erinnerungen an (wie der Job im Worker), ohne Mitteilungen zu senden – für den
// Browser-Durchlauf und zum Ausprobieren. Nur gegen die Entwicklungs-Datenbank aus der .env (Name auf _dev).
// Aufruf: node node_modules/tsx/dist/cli.mjs scripts/erinnerungen-lauf.ts [<E-Mail>]

import { existsSync } from "node:fs";

// Im Workflow gibt es keine .env; dort kommen die Einstellungen aus Umgebungsvariablen.
if (existsSync(".env")) process.loadEnvFile();
const { beispieldatenErlaubt } = await import("@/server/beispieldaten/schranke");
const { db } = await import("@/server/db");
const { fuehreErinnerungslaufAus } = await import("@/server/erinnerungen/lauf");

try {
  if (!beispieldatenErlaubt(process.env.NODE_ENV, process.env.DATABASE_URL)) {
    throw new Error("Nur gegen eine Entwicklungs-Datenbank (Name auf _dev) und nicht mit NODE_ENV=production.");
  }
  const email = process.argv[2];
  const nutzer = email ? await db.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } }) : null;
  if (email && !nutzer) throw new Error(`Keine Person mit ${email}.`);
  const e = await fuehreErinnerungslaufAus({ ohneVersand: true, nurNutzerId: nutzer?.id });
  console.log(`Erinnerungen: ${e.personen} Personen, ${e.neu} neu, ${e.zurueckgezogen} zurückgezogen.`);
} catch (fehler) {
  console.error(`Erinnerungen: ${fehler instanceof Error ? fehler.message : String(fehler)}`);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
