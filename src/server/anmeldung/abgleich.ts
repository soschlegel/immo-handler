import { db } from "@/server/db";
import { adminEmails } from "@/server/umgebung";
import { normalisiereEmail, pruefeFreischaltung, type Freischaltung } from "./freischaltung";

/** true, wenn zu der Adresse ein Mieter-Konto (Rolle MIETER) gehört. */
export async function istMieterKonto(email: string): Promise<boolean> {
  const n = await db.user.count({
    where: { email: { equals: normalisiereEmail(email), mode: "insensitive" }, rolle: "MIETER" },
  });
  return n > 0;
}

/**
 * Prüft eine Adresse gegen ADMIN_EMAILS und die Tabelle `Einladung`. Mieter-Konten sind hier nie freigeschaltet:
 * Sie melden sich nur mit Passwort an (nicht über GitHub/Google) und bekommen keine Verwalter-Rolle.
 */
export async function freischaltungFuer(
  email: string | null | undefined,
  emailVerifiziert: boolean,
): Promise<Freischaltung> {
  if (email && (await istMieterKonto(email))) return { erlaubt: false, grund: "mieter-konto" };
  const einladung = email
    ? await db.einladung.findUnique({ where: { email: normalisiereEmail(email) } })
    : null;
  return pruefeFreischaltung({
    email,
    emailVerifiziert,
    adminEmails: adminEmails(),
    // Eine Einladung mit Rolle MIETER gibt es über die Dienste nicht; falls doch, schaltet sie nichts frei.
    einladungRolle: einladung && einladung.rolle !== "MIETER" ? einladung.rolle : null,
    einladungEingeschraenkt: einladung?.eingeschraenkt ?? false,
  });
}

/** Setzt die Rolle eines vorhandenen Nutzers auf den aktuellen Stand (bei jeder Anmeldung). */
export async function rolleAbgleichen(freischaltung: Extract<Freischaltung, { erlaubt: true }>): Promise<void> {
  await db.user.updateMany({
    where: { email: { equals: freischaltung.email, mode: "insensitive" }, rolle: { not: "MIETER" } },
    data: { rolle: freischaltung.rolle },
  });
}
