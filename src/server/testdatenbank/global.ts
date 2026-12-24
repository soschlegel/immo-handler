// Global-Setup des Vitest-Projekts „datenbank“: legt vor dem Lauf je Arbeiter eine Kopie der migrierten Test-Datenbank an
// (CREATE DATABASE … TEMPLATE) und löscht sie danach. Reste eines abgebrochenen Laufs verschwinden beim nächsten Start.
// Die Test-Datenbank selbst wird nur gelesen. Der Datenbank-Benutzer braucht das Recht CREATEDB.

import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { arbeiterName, gehoertZu, mitDatenbank, vorlagenName } from "./name";

/** So lange wartet ein zweiter Lauf auf dieselbe Test-Datenbank. */
const WARTEN = "10min";

async function verbinde(url: string): Promise<Client> {
  const client = new Client({ connectionString: mitDatenbank(url, "postgres") });
  await client.connect();
  return client;
}

/**
 * Löscht alle Arbeiter-Datenbanken dieser Test-Datenbank, bewusst gleichzeitig: Jedes DROP DATABASE schreibt zuerst alle
 * offenen Dateien auf die Festplatte, nur die der eigenen Datenbank nicht. Das TRUNCATE vor jedem Test hinterlässt
 * davon Zehntausende; nacheinander dauert das Löschen Minuten, gleichzeitig Sekunden.
 */
async function raeumeWeg(client: Client, url: string, vorlage: string): Promise<void> {
  const { rows } = await client.query<{ datname: string }>("SELECT datname FROM pg_database");
  const namen = rows.map((z) => z.datname).filter((n) => gehoertZu(vorlage, n));
  const verbindungen = await Promise.all(namen.map(() => verbinde(url)));
  try {
    await Promise.all(namen.map((n, i) => verbindungen[i].query(`DROP DATABASE IF EXISTS "${n}" WITH (FORCE)`)));
  } finally {
    await Promise.all(verbindungen.map((v) => v.end()));
  }
}

export default async function setup(projekt: TestProject): Promise<(() => Promise<void>) | undefined> {
  const url = projekt.config.env.DATABASE_URL_TEST;
  const vorlage = vorlagenName(url);
  if (!url || !vorlage) return undefined; // ohne Test-Datenbank werden die Tests übersprungen

  const client = await verbinde(url);
  try {
    // Zwei Läufe gegen dieselbe Test-Datenbank nacheinander. Die Sperre gehört zur Verbindung: Bricht ein Lauf ab, ist sie frei.
    const { rows } = await client.query<{ frei: boolean }>("SELECT pg_try_advisory_lock(hashtext($1)) AS frei", [`vitest:${vorlage}`]);
    if (!rows[0].frei) {
      console.log(`Ein anderer Testlauf nutzt ${vorlage}; warte auf sein Ende (höchstens ${WARTEN}) …`);
      await client.query(`SET lock_timeout = '${WARTEN}'`);
      await client.query("SELECT pg_advisory_lock(hashtext($1))", [`vitest:${vorlage}`]);
      await client.query("SET lock_timeout = 0");
    }
    await raeumeWeg(client, url, vorlage);
    for (let n = 1; n <= projekt.config.maxWorkers; n++) {
      const name = arbeiterName(vorlage, n);
      await client.query(`CREATE DATABASE "${name}" TEMPLATE "${vorlage}"`);
      // Wegwerf-Datenbank: nicht bei jedem Commit auf die Festplatte warten
      await client.query(`ALTER DATABASE "${name}" SET synchronous_commit = off`);
    }
  } catch (fehler) {
    await client.end();
    const code = (fehler as { code?: string }).code;
    if (code === "42501") throw new Error("Der Benutzer aus DATABASE_URL_TEST darf keine Datenbanken anlegen (ALTER ROLE … CREATEDB).", { cause: fehler });
    if (code === "55006") throw new Error(`Die Test-Datenbank ${vorlage} lässt sich nicht kopieren, solange andere Verbindungen offen sind (z. B. psql, Prisma Studio).`, { cause: fehler });
    throw fehler;
  }

  return async () => {
    await raeumeWeg(client, url, vorlage);
    await client.end();
  };
}
