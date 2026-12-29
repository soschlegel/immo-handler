// Legt die Datenbank-Rolle des Eingangs der Mieter an und setzt ihre Rechte genau auf rechte.ts (Paket „mieteradresse“). Läuft bei jedem Start
// des Workers, also nach den Migrationen jedes neuen Stands: Neue Tabellen und Spalten bekommt die Rolle nur, wenn rechte.ts sie nennt.
//
// - Nur, wenn MIETER_DB_PASSWORT gesetzt ist (Rolle: MIETER_DB_NUTZER, sonst „immo_mieter“). Der Datenbank-Benutzer der Verwaltung muss
//   Rollen anlegen dürfen und Eigentümer der Tabellen sein; im Stack ist er das.
// - Alles in einer Transaktion: erst alle Rechte entziehen, dann vergeben. Scheitert etwas, bleibt der vorherige Stand.
// - Zeilenregeln (Row Level Security) gelten nie für den Eigentümer der Tabellen, also nicht für Verwaltung, Worker und Sicherung. Sie stehen
//   auf PUBLIC statt auf der Rolle, damit sich ein Dump auch dort einspielen lässt, wo es die Rolle nicht gibt.
// - Über `pg` direkt statt über Prisma: Dessen Fehlermeldungen enthalten den Befehl und damit das Passwort.

import { Client } from "pg";
import { rechteBefehle } from "./rechte";

const NAME = /^[a-z_][a-z0-9_]{0,62}$/;
export const MIETER_ROLLE = "immo_mieter";

export async function richteMieterRolleEin(verbindung: string, rolle: string, passwort: string): Promise<void> {
  if (!NAME.test(rolle)) throw new Error("MIETER_DB_NUTZER: nur Kleinbuchstaben, Ziffern und _ (höchstens 63 Zeichen).");
  if (passwort.length < 16) throw new Error("MIETER_DB_PASSWORT ist zu kurz (mindestens 16 Zeichen, z. B. `openssl rand -hex 32`).");
  const c = new Client({ connectionString: verbindung });
  await c.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(hashtext('mieter-rolle'))");
    const { rows } = await c.query<{ selbst: boolean; vorhanden: boolean; maechtig: boolean }>(
      `SELECT current_user = $1 AS selbst, EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS vorhanden,
        EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = $1 AND (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb
          OR EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid) OR EXISTS (SELECT 1 FROM pg_class t WHERE t.relowner = r.oid))) AS maechtig`,
      [rolle],
    );
    // Nie eine Rolle beschneiden, die etwas anderes ist als dieser Eingang.
    if (rows[0].selbst || rows[0].maechtig) throw new Error(`Die Rolle „${rolle}“ gehört nicht dem Eingang (eigene Tabellen, Mitgliedschaften oder Sonderrechte). Bitte einen anderen Namen wählen.`);
    const { rows: name } = await c.query<{ rolle: string; passwort: string }>("SELECT quote_ident($1) AS rolle, quote_literal($2) AS passwort", [rolle, passwort]);
    await c.query(`${rows[0].vorhanden ? "ALTER" : "CREATE"} ROLE ${name[0].rolle} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${name[0].passwort}`);
    for (const befehl of rechteBefehle(name[0].rolle)) await c.query(befehl);
    await c.query("COMMIT");
  } catch (fehler) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw fehler;
  } finally {
    await c.end();
  }
}

/** Beim Start des Workers. Ein Fehler hält ihn nicht auf: Der Eingang behält dann seine bisherigen Rechte bzw. kommt nicht an die Datenbank. */
export async function richteMieterRolleBeimStartEin(): Promise<void> {
  const passwort = process.env.MIETER_DB_PASSWORT;
  if (!passwort) return;
  const rolle = process.env.MIETER_DB_NUTZER || MIETER_ROLLE;
  try {
    await richteMieterRolleEin(process.env.DATABASE_URL ?? "", rolle, passwort);
    console.log(`Datenbank-Rolle „${rolle}“ für den Eingang der Mieter eingerichtet.`);
  } catch (fehler) {
    console.error(`Datenbank-Rolle „${rolle}“ für den Eingang der Mieter nicht eingerichtet:`, fehler instanceof Error ? fehler.message : fehler);
  }
}
