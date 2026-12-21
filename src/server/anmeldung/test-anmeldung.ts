import { randomBytes } from "node:crypto";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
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

/** Vorgabe der Test-Anmeldung als Person (Beispieldaten: eingeschränkte Person für „Bernd Beispiel“). */
export const TEST_PERSON_EMAIL = "eingeschraenkt@example.com";

/**
 * Test-Anmeldung als freigeschaltete Person (Paket „zugang“): nur mit demselben Schalter wie die Test-Anmeldung als
 * Admin und nur für eine Adresse mit Einladung (Rolle Betrachter oder Bearbeiter). Rolle und Einschränkung kommen wie
 * bei jeder Anmeldung je Anfrage aus der Einladung.
 */
export async function erstelleTestSitzungFuer(emailRoh: string): Promise<{ sessionToken: string; expires: Date }> {
  if (!istTestAnmeldungAktiv()) throw new VerbotenFehler("Die Test-Anmeldung ist hier nicht verfügbar.");
  const email = normalisiereEmail(emailRoh);
  const einladung = await db.einladung.findUnique({ where: { email }, select: { rolle: true, eingeschraenkt: true } });
  if (!einladung || einladung.rolle === "ADMIN" || einladung.rolle === "MIETER" || adminEmails().includes(email)) {
    throw new NichtGefundenFehler("Für diese Adresse gibt es keine Einladung als Betrachter oder Bearbeiter.");
  }
  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + DAUER_MS);
  await db.$transaction(async (tx) => {
    const nutzer = await tx.user.upsert({
      where: { email },
      create: { email, name: "Testperson", emailVerified: new Date(), rolle: einladung.rolle },
      update: { rolle: einladung.rolle },
    });
    await merkeAnmeldung(tx, nutzer.id);
    await tx.session.create({ data: { sessionToken, userId: nutzer.id, expires } });
    const akteur = { art: "sitzung" as const, nutzer: { id: nutzer.id, email, name: nutzer.name, rolle: einladung.rolle, eingeschraenkt: einladung.eingeschraenkt } };
    await auditEintrag(tx, akteur, "test-anmeldung", "User", nutzer.id);
  });
  return { sessionToken, expires };
}
