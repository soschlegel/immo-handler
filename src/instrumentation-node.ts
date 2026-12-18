// Startprüfung (nur Node-Laufzeit): ohne ADMIN_EMAILS, AUTH_SECRET oder DATABASE_URL startet die App nicht.
import { pruefeUmgebungBeimStart } from "@/server/umgebung";

try {
  pruefeUmgebungBeimStart();
} catch (fehler) {
  console.error(`\nStart abgebrochen: ${(fehler as Error).message}\n`);
  process.exit(1);
}
