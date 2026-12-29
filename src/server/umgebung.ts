import { istEingangFuerMieter, mieterUrlFehler } from "@/lib/mieter-eingang";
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

/** Mindestlänge für AUTH_SECRET und GEHEIMNIS_SCHLUESSEL (Zeichen). */
export const GEHEIMNIS_MINDESTLAENGE = 32;

/**
 * Prüft die Umgebung beim Start. Wirft mit verständlicher Meldung, wenn etwas Wesentliches fehlt. Ein zu kurzes
 * AUTH_SECRET (Paket „sicher“) bricht den Start in `production` ab; in Entwicklung und Tests nur eine Warnung. Der Eingang der Mieter
 * braucht ADMIN_EMAILS nicht: Er nimmt keine Konten der Verwaltung an.
 */
export function pruefeUmgebungBeimStart(warne: (text: string) => void = (t) => console.warn(t)): void {
  if (!istEingangFuerMieter()) {
    adminEmails();
    const fehler = mieterUrlFehler(process.env, process.env.NODE_ENV === "production");
    if (fehler) throw new Error(fehler);
  }
  const authSecret = process.env.AUTH_SECRET;
  if (!authSecret) throw new Error("AUTH_SECRET ist nicht gesetzt (z. B. `openssl rand -base64 32`).");
  if (authSecret.length < GEHEIMNIS_MINDESTLAENGE) {
    const text = `AUTH_SECRET ist zu kurz (mindestens ${GEHEIMNIS_MINDESTLAENGE} Zeichen, z. B. \`openssl rand -base64 32\`). Achtung: Ein neuer Wert beendet alle Sitzungen und macht mit dem alten Wert verschlüsselte Geheimnisse (Gmail-Verbindung, zweiter Faktor, KI-Keys) unlesbar; vorher docs/betrieb/sicherung.md lesen.`;
    if (process.env.NODE_ENV === "production") throw new Error(text);
    warne(text);
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL ist nicht gesetzt.");
  // Optional: eigene Schlüsselbasis für gespeicherte Geheimnisse (src/server/secret-box.ts), sonst AUTH_SECRET.
  const geheimnisSchluessel = process.env.GEHEIMNIS_SCHLUESSEL;
  if (geheimnisSchluessel && geheimnisSchluessel.length < GEHEIMNIS_MINDESTLAENGE) {
    throw new Error("GEHEIMNIS_SCHLUESSEL ist zu kurz (mindestens 32 Zeichen, z. B. `openssl rand -base64 32`).");
  }
}

export function istTestAnmeldungAktiv(): boolean {
  // Die Test-Anmeldung legt Konten der Verwaltung an; der Eingang für Mieter nimmt keine.
  return !istEingangFuerMieter() && testAnmeldungErlaubt(process.env.NODE_ENV, process.env.DATABASE_URL);
}

export function anbieterKonfiguriert(id: "GITHUB" | "GOOGLE"): boolean {
  return Boolean(process.env[`AUTH_${id}_ID`] && process.env[`AUTH_${id}_SECRET`]);
}
