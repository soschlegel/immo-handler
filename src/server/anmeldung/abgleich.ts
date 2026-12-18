import { db } from "@/server/db";
import { adminEmails } from "@/server/umgebung";
import { normalisiereEmail, pruefeFreischaltung, type Freischaltung } from "./freischaltung";

/** Prüft eine Adresse gegen ADMIN_EMAILS und die Tabelle `Einladung`. */
export async function freischaltungFuer(
  email: string | null | undefined,
  emailVerifiziert: boolean,
): Promise<Freischaltung> {
  const einladung = email
    ? await db.einladung.findUnique({ where: { email: normalisiereEmail(email) } })
    : null;
  return pruefeFreischaltung({
    email,
    emailVerifiziert,
    adminEmails: adminEmails(),
    einladungRolle: einladung?.rolle ?? null,
  });
}

/** Setzt die Rolle eines vorhandenen Nutzers auf den aktuellen Stand (bei jeder Anmeldung). */
export async function rolleAbgleichen(freischaltung: Extract<Freischaltung, { erlaubt: true }>): Promise<void> {
  await db.user.updateMany({
    where: { email: { equals: freischaltung.email, mode: "insensitive" } },
    data: { rolle: freischaltung.rolle },
  });
}
