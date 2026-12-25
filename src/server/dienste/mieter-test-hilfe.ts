// Hilfen für Datenbank-Tests des Mieterzugangs. Nur in *.test.ts verwenden.

import { beforeEach } from "vitest";
import type { Akteur } from "@/server/access/regeln";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { loeseMieterEinladungEin } from "@/server/anmeldung/mieter-einladung";
import { erstelleSitzung } from "@/server/anmeldung/sitzung";
import { MIETER_SITZUNG_MS } from "@/server/anmeldung/sitzungs-stand";
import { base32Dekodieren, hotp, zeitschritt } from "@/server/anmeldung/totp";
import { TOTP_ZWECK } from "@/server/anmeldung/zweiter-faktor";
import { db } from "@/server/db";
import { entschluesseln } from "@/server/secret-box";
import { bestaetigeTotpEinrichtung, starteTotpEinrichtung } from "./konto";
import { Begrenzung } from "@/server/schnittstellen/begrenzung";
import { erzeugeMieterEinladung } from "./mieter-zugang";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

export const PASSWORT_A = "Anna wohnt gern im Haus";
export const EMAIL_A = "anna@mieter.test";
export const EMAIL_B = "bernd@mieter.test";

/** Setzt die Begrenzungen im Speicher vor jedem Test zurück. */
export function mitFrischenBegrenzungen(): void {
  beforeEach(() => {
    const f = 15 * 60 * 1000;
    anmeldeBegrenzung.anmeldungJeAdresse = new Begrenzung(10, f);
    anmeldeBegrenzung.anmeldungJeAbsender = new Begrenzung(30, f);
    anmeldeBegrenzung.einladungJeAbsender = new Begrenzung(30, f);
    anmeldeBegrenzung.zweiterFaktorJeSitzung = new Begrenzung(5, f);
    anmeldeBegrenzung.zweiterFaktorJeNutzer = new Begrenzung(10, f);
    anmeldeBegrenzung.passwortAendernJeNutzer = new Begrenzung(5, f);
    anmeldeBegrenzung.interessentenJeAbsender = new Begrenzung(60, f);
  });
}

/** Ein Wohnobjekt mit zwei Wohnungen A und B, je ein Mietverhältnis mit einem Mieter (mit E-Mail). */
export async function zweiMietverhaeltnisse(admin: Akteur) {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
  const wohnungA = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE A", kaufpreis: "200000" });
  const wohnungB = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE B" });
  const mvA = await legeMietverhaeltnisAn(admin, wohnungA.id, {
    beginn: "2024-01-01",
    kaltmiete: "800",
    nebenkostenVorauszahlung: "150",
    kaution: "2400",
    notiz: "GEHEIME NOTIZ A",
    mieter: [{ name: "Anna Mieterin", email: EMAIL_A }],
  });
  const mvB = await legeMietverhaeltnisAn(admin, wohnungB.id, {
    beginn: "2024-01-01",
    kaltmiete: "900",
    notiz: "GEHEIME NOTIZ B",
    mieter: [{ name: "Bernd Nachbar", email: EMAIL_B }],
  });
  const mieterA = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mvA.id } });
  const mieterB = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mvB.id } });
  return { objekt, wohnungA, wohnungB, mvA, mvB, mieterA, mieterB };
}

export function tokenAus(pfad: string): string {
  return pfad.split("/").pop() as string;
}

/** Aktueller TOTP-Code für einen Nutzer mit gespeichertem Geheimnis. */
export async function totpCodeFuer(userId: string, versatz = 0, jetzt = Date.now()): Promise<string> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const geheimnis = entschluesseln(u.totpGeheimnisVerschluesselt as string, TOTP_ZWECK);
  return hotp(base32Dekodieren(geheimnis), zeitschritt(jetzt) + versatz);
}

/**
 * Richtet für ein Konto den zweiten Faktor ein (wie auf /konto) und liefert die Wiederherstellungscodes und eine
 * bestätigte Sitzung.
 */
export async function richteZweitenFaktorEin(akteur: Akteur) {
  const sitzung = await erstelleSitzung(db, akteur.nutzer.id, MIETER_SITZUNG_MS);
  await starteTotpEinrichtung(akteur);
  const codes = await bestaetigeTotpEinrichtung(akteur, await totpCodeFuer(akteur.nutzer.id), sitzung.sessionToken);
  return { codes, sessionToken: sitzung.sessionToken };
}

/** Erzeugt einen Link für den Mieter und löst ihn ein; liefert den Nutzer und den Akteur. */
export async function zugangFuer(admin: Akteur, mieterId: string, passwort = PASSWORT_A) {
  const { pfad } = await erzeugeMieterEinladung(admin, mieterId);
  const r = await loeseMieterEinladungEin(tokenAus(pfad), passwort, passwort);
  if (r.status !== "ok") throw new Error(`Einlösen fehlgeschlagen: ${r.status}`);
  const zugang = await db.mieterZugang.findUniqueOrThrow({ where: { mieterId }, include: { user: true } });
  const u = zugang.user;
  const akteur: Akteur = { art: "sitzung", nutzer: { id: u.id, email: u.email, name: u.name, rolle: "MIETER", eingeschraenkt: false } };
  return { nutzer: u, akteur };
}
