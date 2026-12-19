import { parseAdminEmails } from "@/server/anmeldung/freischaltung";
import { testAnmeldungErlaubt } from "@/server/anmeldung/test-schalter";

/** Freigeschaltete Admin-Adressen aus `ADMIN_EMAILS`. Wirft, wenn keine gesetzt ist. */
export function adminEmails(): string[] {
  const liste = parseAdminEmails(process.env.ADMIN_EMAILS);
  if (liste.length === 0) {
    throw new Error(
      "ADMIN_EMAILS ist nicht gesetzt. Mindestens eine Adresse eintragen (kommagetrennt), sonst kann sich niemand anmelden.",
    );
  }
  return liste;
}

/** Prüft die Umgebung beim Start. Wirft mit verständlicher Meldung, wenn etwas Wesentliches fehlt. */
export function pruefeUmgebungBeimStart(): void {
  adminEmails();
  if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET ist nicht gesetzt (z. B. `openssl rand -base64 32`).");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL ist nicht gesetzt.");
  // Optional: eigene Schlüsselbasis für gespeicherte Geheimnisse (src/server/secret-box.ts), sonst AUTH_SECRET.
  const geheimnisSchluessel = process.env.GEHEIMNIS_SCHLUESSEL;
  if (geheimnisSchluessel && geheimnisSchluessel.length < 32) {
    throw new Error("GEHEIMNIS_SCHLUESSEL ist zu kurz (mindestens 32 Zeichen, z. B. `openssl rand -base64 32`).");
  }
}

export function istTestAnmeldungAktiv(): boolean {
  return testAnmeldungErlaubt(process.env.NODE_ENV, process.env.DATABASE_URL);
}

export function anbieterKonfiguriert(id: "GITHUB" | "GOOGLE"): boolean {
  return Boolean(process.env[`AUTH_${id}_ID`] && process.env[`AUTH_${id}_SECRET`]);
}
