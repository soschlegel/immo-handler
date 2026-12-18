// Schalter für die Test-Anmeldung ohne OAuth (AGENTS.md, Projektregeln).

const ERLAUBTE_ENDUNGEN = ["_dev", "_test", "_e2e"] as const;

/** Datenbankname aus einer Postgres-URL, oder null, wenn sie sich nicht lesen lässt. */
export function datenbankName(databaseUrl: string | undefined | null): string | null {
  if (!databaseUrl) return null;
  try {
    const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ""));
    return name || null;
  } catch {
    return null;
  }
}

/** Nur außerhalb von production und nur gegen eine Datenbank, deren Name auf _dev, _test oder _e2e endet. */
export function testAnmeldungErlaubt(
  nodeEnv: string | undefined,
  databaseUrl: string | undefined | null,
): boolean {
  if (nodeEnv === "production") return false;
  const name = datenbankName(databaseUrl);
  if (!name) return false;
  return ERLAUBTE_ENDUNGEN.some((endung) => name.endsWith(endung));
}
