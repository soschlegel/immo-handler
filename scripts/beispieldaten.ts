// Legt Beispieldaten in die Entwicklungs-Datenbank aus der .env (Name auf _dev). Mehrfach aufrufbar.
// Aufruf: npm run beispieldaten [-- --json]   (--json: nur den Stand als JSON ausgeben, für scripts/funktionsdoku)

export {};

process.loadEnvFile();
// Erst nach dem Laden der Umgebung importieren (DATABASE_URL, DATA_DIR).
const { legeBeispieldatenAn } = await import("@/server/beispieldaten");
const { db } = await import("@/server/db");

try {
  const stand = await legeBeispieldatenAn();
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(stand));
  } else {
    console.log(stand.neu ? "Beispieldaten angelegt." : "Beispieldaten sind schon vorhanden – fehlende Teile ergänzt, sonst nichts geändert.");
    console.log(`Wohnobjekt: /wohnobjekte/${stand.wohnobjekt}`);
    console.log(`Mieter-Anmeldung: ${stand.mieterin.email} / ${stand.mieterin.passwort}`);
  }
} catch (fehler) {
  console.error(`Beispieldaten: ${fehler instanceof Error ? fehler.message : String(fehler)}`);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
