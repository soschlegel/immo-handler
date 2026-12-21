import { randomBytes } from "node:crypto";
import { VerbotenFehler } from "@/server/access/fehler";
import { merkeAnmeldung } from "@/server/anmeldung/sitzung";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { adminEmails, istTestAnmeldungAktiv } from "@/server/umgebung";

const DAUER_MS = 30 * 24 * 60 * 60 * 1000;

/** Name des Sitzungs-Cookies, wie Auth.js ihn verwendet. */
export function sitzungsCookieName(): string {
  const sicher = (process.env.AUTH_URL ?? "").startsWith("https://");
  return `${sicher ? "__Secure-" : ""}authjs.session-token`;
}

/**
 * Nutzer der Test-Anmeldung (erste Adresse aus ADMIN_EMAILS, Rolle ADMIN); legt ihn an, falls nötig. Prüft den
 * Schalter nicht – das tun die Aufrufer (Test-Anmeldung, Beispieldaten).
 */
export async function holeTestAdmin(tx: Tx) {
  const email = adminEmails()[0];
  return tx.user.upsert({
    where: { email },
    create: { email, name: "Test-Admin", emailVerified: new Date(), rolle: "ADMIN" },
    update: { rolle: "ADMIN" },
  });
}

/**
 * Test-Anmeldung ohne OAuth: legt für die erste Adresse aus ADMIN_EMAILS eine Datenbank-Sitzung an,
 * genau wie Auth.js es nach einer OAuth-Anmeldung täte. Nur wenn der Schalter es erlaubt.
 */
export async function erstelleTestSitzung(): Promise<{ sessionToken: string; expires: Date }> {
  if (!istTestAnmeldungAktiv()) throw new VerbotenFehler("Die Test-Anmeldung ist hier nicht verfügbar.");
  const email = adminEmails()[0];
  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + DAUER_MS);

  await db.$transaction(async (tx) => {
    const nutzer = await holeTestAdmin(tx);
    await merkeAnmeldung(tx, nutzer.id);
    await tx.session.create({ data: { sessionToken, userId: nutzer.id, expires } });
    await auditEintrag(
      tx,
      { art: "sitzung", nutzer: { id: nutzer.id, email, name: nutzer.name, rolle: "ADMIN", eingeschraenkt: false } },
      "test-anmeldung",
      "User",
      nutzer.id,
    );
  });

  return { sessionToken, expires };
}
