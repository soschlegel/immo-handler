// Test-Mieter für die Entwicklung (Skill „ansehen --als mieter“): legt einen Mieter mit Zugang und bekanntem Passwort
// an oder setzt das Passwort eines vorhandenen zurück. Dieselbe Schranke wie die Test-Anmeldung (test-schalter.ts):
// nur außerhalb von production und nur gegen eine Datenbank, deren Name auf _dev, _test oder _e2e endet.
// Läuft über die normalen Dienste (Einladungslink erzeugen und einlösen), also mit AuditLog und allen Regeln.

import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { loeseMieterEinladungEin } from "@/server/anmeldung/mieter-einladung";
import { db } from "@/server/db";
import { erzeugeMieterEinladung } from "@/server/dienste/mieter-zugang";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { adminEmails, istTestAnmeldungAktiv } from "@/server/umgebung";

export const TEST_MIETER_NAME = "Test-Mieter";

/** Admin wie bei der Test-Anmeldung (erste Adresse aus ADMIN_EMAILS), als Akteur für die Dienste. */
async function testAdmin(): Promise<Akteur> {
  const email = adminEmails()[0];
  const u = await db.user.upsert({
    where: { email },
    create: { email, name: "Test-Admin", emailVerified: new Date(), rolle: "ADMIN" },
    update: { rolle: "ADMIN" },
  });
  return { art: "sitzung", nutzer: { id: u.id, email, name: u.name, rolle: "ADMIN", eingeschraenkt: false } };
}

/**
 * Sorgt dafür, dass sich ein Mieter mit `email` und `passwort` anmelden kann: Gibt es noch keinen Mieter mit dieser
 * Adresse, entstehen ein Wohnobjekt „Testhaus (Entwicklung)“ mit Wohnung und Mietverhältnis. Danach wird ein Link
 * erzeugt und sofort mit dem Passwort eingelöst (bei vorhandenem Zugang: Passwort zurücksetzen, Fehlversuche weg).
 */
export async function richteTestMieterEin(eingabe: { email: string; passwort: string }): Promise<{ mieterId: string; neu: boolean }> {
  if (!istTestAnmeldungAktiv()) throw new VerbotenFehler("Der Test-Mieter ist hier nicht verfügbar.");
  const email = normalisiereEmail(eingabe.email);
  const admin = await testAdmin();

  let mieter = await db.mieter.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    orderBy: { erstelltAm: "asc" },
    select: { id: true, zugang: { select: { user: { select: { totpAktivSeit: true } } } } },
  });
  const neu = !mieter;
  if (!mieter) {
    const objekt = await legeWohnobjektAn(admin, { name: "Testhaus (Entwicklung)", strasse: "Testweg 1", plz: "12345", ort: "Teststadt" });
    const wohnung = await legeWohnungAn(admin, objekt.id, { bezeichnung: "Test-WE 1", lage: "EG links" });
    const mv = await legeMietverhaeltnisAn(admin, wohnung.id, {
      beginn: "2024-01-01",
      kaltmiete: "750",
      nebenkostenVorauszahlung: "180",
      mieter: [{ name: TEST_MIETER_NAME, email }],
    });
    mieter = await db.mieter.findFirstOrThrow({
      where: { mietverhaeltnisId: mv.id },
      select: { id: true, zugang: { select: { user: { select: { totpAktivSeit: true } } } } },
    });
  }
  if (mieter.zugang?.user.totpAktivSeit) {
    throw new VerbotenFehler("Der Test-Mieter hat einen zweiten Faktor eingerichtet; bitte auf /mein/konto abschalten.");
  }

  const { pfad } = await erzeugeMieterEinladung(admin, mieter.id);
  const token = pfad.split("/").pop() as string;
  const r = await loeseMieterEinladungEin(token, eingabe.passwort, eingabe.passwort);
  if (r.status === "passwort") throw new Error(`Passwort abgelehnt: ${Object.values(r.feldFehler).join(" ")}`);
  if (r.status !== "ok") throw new Error("Der Link ließ sich nicht einlösen (Adresse gehört zu einem Verwalter-Konto?).");
  return { mieterId: mieter.id, neu };
}
