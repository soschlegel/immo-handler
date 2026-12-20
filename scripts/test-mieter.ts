// Legt den Test-Mieter für die Entwicklung an bzw. setzt sein Passwort zurück (src/server/anmeldung/test-mieter.ts).
// Aufruf: node node_modules/tsx/dist/cli.mjs scripts/test-mieter.ts <email> <passwort>
// Braucht DATABASE_URL und ADMIN_EMAILS (aus der Umgebung oder .env; die Umgebung gewinnt). Vorbereitungsschritt des
// Skills „ansehen“ (.claude/skills/projekt.json, ansehen.anmeldungen.mieter.vorbereitung).

import { config as ladeEnv } from "dotenv";

ladeEnv({ quiet: true });
// Erst nach dem Laden der .env: der Prisma-Client liest DATABASE_URL beim Import.
const { richteTestMieterEin } = await import("@/server/anmeldung/test-mieter");
const { db } = await import("@/server/db");

const [email, passwort] = process.argv.slice(2);
if (!email || !passwort) {
  console.error("Aufruf: test-mieter.ts <email> <passwort>");
  process.exit(2);
}

try {
  const { neu } = await richteTestMieterEin({ email, passwort });
  console.log(neu ? `Test-Mieter ${email} angelegt.` : `Passwort des Test-Mieters ${email} neu gesetzt.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
