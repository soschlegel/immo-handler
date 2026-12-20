// Schranke für Beispieldaten: nur außerhalb von production und nur in eine Entwicklungs-Datenbank (Name auf _dev),
// dieselbe Namensprüfung wie die Test-Anmeldung (src/server/anmeldung/test-schalter.ts), aber ohne _test und _e2e.

import { datenbankName } from "@/server/anmeldung/test-schalter";

export function beispieldatenErlaubt(nodeEnv: string | undefined, databaseUrl: string | undefined | null): boolean {
  if (nodeEnv === "production") return false;
  return datenbankName(databaseUrl)?.endsWith("_dev") ?? false;
}
