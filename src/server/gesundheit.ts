import { db } from "@/server/db";

/** Prüft, ob die Datenbank antwortet. */
export async function datenbankErreichbar(): Promise<boolean> {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
